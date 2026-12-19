// Chase-view renderer: sky, sea, islands, canyon, rings, runway, carrier,
// enemy aircraft and the mail plane itself, all projected from the sim.
// Canvas 2D only, no library, no network — every pixel is drawn here.
import { PALETTES } from './config.js';
import { terrainHeight } from './missions.js';
import { nextRing } from './world.js';
import { clamp, lerp } from './random.js';

function rgb(colour) {
  if (colour.startsWith('rgb')) return colour.match(/\d+/g).slice(0, 3).map(Number);
  const n = parseInt(colour.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return `rgb(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))})`;
}
function hash(n) { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }

export function makeProjector(W, H, world) {
  const p = world.plane;
  const focal = H * 1.12;
  const horizon = H * 0.455 - p.pitch * H * 0.055 + clamp((p.y - 150) * 0.04, -14, 22);
  const camX = p.x * 0.74, camY = p.y + 17;
  return {
    horizon, focal, planeZ: p.z,
    project(x, y, z) {
      const dz = z - p.z;
      if (dz < 4) return null;
      const s = focal / dz;
      return { x: W / 2 + (x - camX) * s, y: horizon - (y - camY) * s, s, dz };
    },
  };
}

function drawSky(ctx, W, H, pal, world, time, fx) {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  g.addColorStop(0, pal.skyTop); g.addColorStop(0.55, pal.skyMid); g.addColorStop(1, pal.skyLow);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (pal.night > 0.4) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 150; i++) {
      const x = hash(i * 3 + 1) * W, y = hash(i * 7 + 2) * H * 0.5;
      ctx.globalAlpha = 0.35 + hash(i) * 0.65 * (0.7 + 0.3 * Math.sin(time * 2 + i));
      ctx.fillRect(x, y, 1.8, 1.8);
    }
    ctx.globalAlpha = 1;
  }
  // sun or moon with a soft halo, drifting against the bank
  const sx = W * 0.76 - world.plane.bank * 46, sy = H * (pal.night > 0.4 ? 0.16 : 0.24);
  const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, H * 0.42);
  halo.addColorStop(0, pal.night > 0.4 ? 'rgba(220,232,255,0.5)' : 'rgba(255,240,190,0.75)');
  halo.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H * 0.75);
  ctx.beginPath(); ctx.arc(sx, sy, pal.night > 0.4 ? 21 : 30, 0, 7);
  ctx.fillStyle = pal.sun; ctx.fill();
  if (pal.night > 0.4) { ctx.beginPath(); ctx.arc(sx - 9, sy - 5, 17, 0, 7); ctx.fillStyle = pal.skyTop; ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1; }
  if (fx.flash > 0) { ctx.fillStyle = `rgba(230,238,255,${fx.flash * 0.55})`; ctx.fillRect(0, 0, W, H); }
}

function drawMountains(ctx, W, H, pal, world, horizon) {
  for (let layer = 0; layer < 2; layer++) {
    const base = horizon + 4 + layer * 16;
    const amp = H * (0.13 - layer * 0.045);
    ctx.beginPath(); ctx.moveTo(0, base);
    for (let x = 0; x <= W; x += 26) {
      const t = x / W * 9 + layer * 3.7 - world.plane.bank * 0.7 - world.plane.x * 0.0016;
      const y = base - Math.abs(Math.sin(t * 1.7) * 0.65 + Math.sin(t * 4.3) * 0.35) * amp;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, base + 30); ctx.lineTo(0, base + 30); ctx.closePath();
    ctx.fillStyle = mix(pal.skyMid, pal.land, 0.32 + layer * 0.3);
    ctx.globalAlpha = 0.55 + layer * 0.3; ctx.fill(); ctx.globalAlpha = 1;
  }
}

function groundColor(pal, mission, h, ix, band, z) {
  if (mission.terrain === 'canyon') {
    if (h < 3) return mix(pal.sand, pal.landHi, 0.25);
    const strata = Math.floor(h / 22) % 4;
    return [mix(pal.land, pal.sand, 0.3), pal.landHi, pal.land, mix(pal.land, '#5c3420', 0.4)][strata];
  }
  if (h < 1.15) {
    const glitter = hash(ix * 31 + Math.floor(z / 90)) > 0.86;
    return glitter ? pal.seaHi : mix(pal.sea, pal.seaHi, 0.10);
  }
  if (h < 2.6) return pal.sand;
  if (mission.terrain === 'fields') {
    const plots = ['#5da854', '#74b95a', '#b5c964', '#4c9a50', '#93c46e'];
    return plots[Math.abs(ix * 3 + band * 7) % plots.length];
  }
  return mix(pal.land, pal.landHi, clamp(h / 55, 0, 1) * 0.8);
}

function drawGround(ctx, W, H, pal, world, proj) {
  const p = world.plane, m = world.mission;
  const bands = [];
  let d = 26;
  while (d < 5600) { bands.push(d); d = d * 1.24 + 14; }
  for (let bi = bands.length - 2; bi >= 0; bi--) {
    const z0 = p.z + bands[bi], z1 = p.z + bands[bi + 1];
    const fogT = clamp(bands[bi] / 5200, 0, 0.82);
    for (let ix = -8; ix < 8; ix++) {
      const x0 = ix * 62, x1 = x0 + 62;
      const h00 = terrainHeight(m, world.course, x0, z0), h10 = terrainHeight(m, world.course, x1, z0);
      const h01 = terrainHeight(m, world.course, x0, z1), h11 = terrainHeight(m, world.course, x1, z1);
      const a = proj.project(x0, h00, z0), b = proj.project(x1, h10, z0);
      const c = proj.project(x1, h11, z1), e = proj.project(x0, h01, z1);
      if (!a || !b || !c || !e) continue;
      const hAvg = (h00 + h10 + h01 + h11) / 4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(e.x, e.y); ctx.closePath();
      ctx.fillStyle = mix(groundColor(pal, m, hAvg, ix, bi, z0), pal.skyLow, fogT * 0.75);
      ctx.fill();
    }
  }
}

function quad(ctx, proj, pts, fill) {
  // near-plane clamp: a runway/deck corner behind the camera must not
  // delete the whole strip at the moment of landing
  const ps = pts.map(q => proj.project(q[0], q[1], Math.max(q[2], proj.planeZ + 9)));
  if (ps.some(q => !q)) return null;
  ctx.beginPath();
  ps.forEach((q, i) => i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y));
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  return ps;
}

function drawRunway(ctx, pal, world, proj, time) {
  const L = world.landing;
  // home strip behind mission 1 start, destination strip ahead
  const strips = [];
  if (world.mission.startOnRunway) strips.push({ z0: -560, z1: 520, half: 24, y: 2 });
  if (L && L.kind === 'runway') strips.push({ z0: L.z0 - 160, z1: L.z1 + 320, half: L.half, y: 2 });
  for (const s of strips) {
    if (s.z1 < world.plane.z - 40) continue;
    quad(ctx, proj, [[-s.half - 9, s.y - 0.4, s.z0], [s.half + 9, s.y - 0.4, s.z0], [s.half + 9, s.y - 0.4, s.z1], [-s.half - 9, s.y - 0.4, s.z1]], mix(pal.land, '#2c4a34', 0.4));
    quad(ctx, proj, [[-s.half, s.y, s.z0], [s.half, s.y, s.z0], [s.half, s.y, s.z1], [-s.half, s.y, s.z1]], pal.night > 0.4 ? '#232936' : '#39404d');
    for (let z = s.z0 + 30; z < s.z1 - 20; z += 95) {
      quad(ctx, proj, [[-1.6, s.y + 0.2, z], [1.6, s.y + 0.2, z], [1.6, s.y + 0.2, z + 42], [-1.6, s.y + 0.2, z + 42]], '#f5f7fa');
    }
    for (let i = 0; i < 6; i++) {
      const x = -s.half + 4 + i * ((s.half * 2 - 8) / 5);
      quad(ctx, proj, [[x - 2.4, s.y + 0.2, s.z0 + 8], [x + 2.4, s.y + 0.2, s.z0 + 8], [x + 2.4, s.y + 0.2, s.z0 + 58], [x - 2.4, s.y + 0.2, s.z0 + 58]], '#ffffff');
    }
    for (let z = s.z0; z <= s.z1; z += 120) {
      for (const side of [-1, 1]) {
        const q = proj.project(side * (s.half + 4), s.y + 1.5, z);
        if (!q) continue;
        const r = clamp(q.s * 1.7, 1.2, 6);
        ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, 7);
        ctx.fillStyle = pal.night > 0.4 ? '#ffe9a8' : '#fff6cf';
        ctx.shadowColor = '#ffdf8a'; ctx.shadowBlur = pal.night > 0.4 ? 13 : 5; ctx.fill(); ctx.shadowBlur = 0;
      }
    }
  }
}

function drawCarrier(ctx, pal, world, proj, time) {
  const L = world.landing;
  if (!L || L.kind !== 'carrier') return;
  const z0 = L.z0 - 260, z1 = L.z1 + 420, half = 44, deckY = 24;
  if (z1 < world.plane.z - 40) return;
  // wake
  quad(ctx, proj, [[-half - 26, 0.4, z0 - 700], [half + 26, 0.4, z0 - 700], [half + 8, 0.4, z0], [-half - 8, 0.4, z0]], 'rgba(235,248,255,0.5)');
  // hull sides + deck
  quad(ctx, proj, [[-half, 0, z0], [-half, deckY, z0], [-half, deckY, z1], [-half, 0, z1]], '#4a5566');
  quad(ctx, proj, [[half, 0, z0], [half, deckY, z1], [half, deckY, z0]], '#3d4757');
  quad(ctx, proj, [[-half, deckY, z0], [half, deckY, z0], [half, deckY, z1], [-half, deckY, z1]], '#5b6675');
  quad(ctx, proj, [[-L.half, deckY + 0.3, L.z0], [L.half, deckY + 0.3, L.z0], [L.half, deckY + 0.3, L.z1], [-L.half, deckY + 0.3, L.z1]], '#454f5e');
  for (let z = L.z0 + 40; z < L.z1; z += 130) {
    quad(ctx, proj, [[-2, deckY + 0.6, z], [2, deckY + 0.6, z], [2, deckY + 0.6, z + 56], [-2, deckY + 0.6, z + 56]], '#ffd95e');
  }
  for (let i = 0; i < 4; i++) {
    const z = L.z0 + 300 + i * 150;
    quad(ctx, proj, [[-L.half, deckY + 0.6, z], [L.half, deckY + 0.6, z], [L.half, deckY + 0.6, z + 7], [-L.half, deckY + 0.6, z + 7]], '#e8edf4');
  }
  // island tower
  const tx = half - 12, tz = (z0 + z1) / 2;
  quad(ctx, proj, [[tx - 9, deckY, tz - 46], [tx + 9, deckY, tz - 46], [tx + 9, deckY + 52, tz - 46], [tx - 9, deckY + 52, tz - 46]], '#6b7686');
  quad(ctx, proj, [[tx - 9, deckY + 52, tz - 46], [tx + 9, deckY + 52, tz - 46], [tx + 9, deckY + 52, tz + 46], [tx - 9, deckY + 52, tz + 46]], '#7d8898');
  const beacon = proj.project(tx, deckY + 60, tz);
  if (beacon) {
    ctx.beginPath(); ctx.arc(beacon.x, beacon.y, clamp(beacon.s * 2.4, 2, 7), 0, 7);
    ctx.fillStyle = Math.sin(time * 5) > 0 ? '#ff5a4e' : '#8a2a24';
    ctx.shadowColor = '#ff5a4e'; ctx.shadowBlur = 14; ctx.fill(); ctx.shadowBlur = 0;
  }
  // fortress platform + turrets
  for (const t of world.turrets) {
    const q = proj.project(t.x, 8, t.z);
    if (!q) continue;
    quad(ctx, proj, [[t.x - 20, 6, t.z - 34], [t.x + 20, 6, t.z - 34], [t.x + 20, 6, t.z + 34], [t.x - 20, 6, t.z + 34]], '#55606e');
    const s = q.s;
    ctx.save(); ctx.translate(q.x, q.y);
    ctx.fillStyle = t.alive ? '#39434f' : '#22262c';
    ctx.beginPath(); ctx.arc(0, 0, clamp(15 * s, 3, 60), Math.PI, 0); ctx.fill();
    if (t.alive) {
      ctx.strokeStyle = '#20262e'; ctx.lineWidth = clamp(4.4 * s, 1.5, 12); ctx.lineCap = 'round';
      const aim = Math.atan2(world.plane.y - t.y, 260);
      ctx.beginPath(); ctx.moveTo(0, -6 * s);
      ctx.lineTo(Math.sin(world.plane.x * 0.002) * 26 * s, -6 * s - Math.cos(aim) * 30 * s); ctx.stroke();
      ctx.fillStyle = '#ffcf5e';
      ctx.beginPath(); ctx.arc(0, -13 * s, clamp(3 * s, 1, 8), 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(60,60,66,0.8)';
      ctx.beginPath(); ctx.arc(0, -16 * s, clamp(11 * s, 3, 34), 0, 7); ctx.fill();
    }
    ctx.restore();
    if (t.alive && t.hp < t.hpCap) drawHpBar(ctx, q.x, q.y - clamp(34 * s, 8, 90), clamp(52 * s, 16, 110), t.hp / t.hpCap);
  }
}
export function drawHpBar(ctx, cx, y, w, frac) {
  ctx.fillStyle = 'rgba(8,12,20,0.72)';
  ctx.fillRect(cx - w / 2 - 1, y - 1, w + 2, 8);
  ctx.fillStyle = frac > 0.4 ? '#57d977' : '#ff5a4e';
  ctx.fillRect(cx - w / 2, y, w * clamp(frac, 0, 1), 6);
}

function drawDecor(ctx, pal, world, proj, time) {
  const items = world.course.decor
    .filter(d => d.z > world.plane.z - 30 && d.z < world.plane.z + 2800)
    .sort((a, b) => b.z - a.z);
  for (const d of items) {
    const gy = terrainHeight(world.mission, world.course, d.x, d.z);
    if (d.kind !== 'ship' && gy < 2 && world.mission.terrain !== 'canyon') continue;
    const q = proj.project(d.x, gy, d.z);
    if (!q) continue;
    const s = q.s * d.s;
    if (s < 0.06) continue;
    ctx.save(); ctx.translate(q.x, q.y);
    if (d.kind === 'palm') {
      ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = clamp(2.6 * s, 1, 7); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(4 * s, -16 * s, 9 * s, -30 * s); ctx.stroke();
      ctx.strokeStyle = mix(pal.land, '#1e6b34', 0.5); ctx.lineWidth = clamp(2.2 * s, 1, 6);
      for (let i = 0; i < 6; i++) {
        const a = -0.4 - i * 0.52;
        ctx.beginPath(); ctx.moveTo(9 * s, -30 * s);
        ctx.quadraticCurveTo(9 * s + Math.cos(a) * 17 * s, -30 * s + Math.sin(a) * 12 * s - 5 * s,
          9 * s + Math.cos(a) * 26 * s, -30 * s + Math.sin(a) * 17 * s + 6 * s); ctx.stroke();
      }
    } else if (d.kind === 'house') {
      ctx.fillStyle = pal.night > 0.4 ? '#3a3f52' : '#f2e4c8';
      ctx.fillRect(-13 * s, -13 * s, 26 * s, 13 * s);
      ctx.fillStyle = '#b84a3a';
      ctx.beginPath(); ctx.moveTo(-16 * s, -13 * s); ctx.lineTo(0, -24 * s); ctx.lineTo(16 * s, -13 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = pal.night > 0.4 ? '#ffd95e' : '#7fb6e8';
      ctx.fillRect(-8 * s, -10 * s, 5 * s, 5 * s); ctx.fillRect(4 * s, -10 * s, 5 * s, 5 * s);
    } else if (d.kind === 'lighthouse') {
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? '#e8edf4' : '#d64541';
        const w0 = (9 - i * 1.1) * s;
        ctx.fillRect(-w0 / 2, -(i + 1) * 13 * s, w0, 13 * s);
      }
      ctx.fillStyle = '#ffd95e'; ctx.shadowColor = '#ffd95e'; ctx.shadowBlur = pal.night > 0.4 ? 18 : 6;
      ctx.beginPath(); ctx.arc(0, -56 * s, clamp(4 * s, 1.5, 9), 0, 7); ctx.fill(); ctx.shadowBlur = 0;
      if (pal.night > 0.4) {
        ctx.fillStyle = 'rgba(255,233,168,0.16)';
        ctx.beginPath(); ctx.moveTo(0, -56 * s);
        const sweep = Math.sin(time * 0.7 + d.z) * 130 * s;
        ctx.lineTo(sweep, -30 * s); ctx.lineTo(sweep, -6 * s); ctx.closePath(); ctx.fill();
      }
    } else if (d.kind === 'windmill') {
      ctx.fillStyle = '#e8dcc2';
      ctx.beginPath(); ctx.moveTo(-7 * s, 0); ctx.lineTo(-4 * s, -34 * s); ctx.lineTo(4 * s, -34 * s); ctx.lineTo(7 * s, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = clamp(2.4 * s, 1, 6);
      for (let i = 0; i < 4; i++) {
        const a = time * 1.4 + i * Math.PI / 2 + d.z;
        ctx.beginPath(); ctx.moveTo(0, -36 * s);
        ctx.lineTo(Math.cos(a) * 21 * s, -36 * s + Math.sin(a) * 21 * s); ctx.stroke();
      }
    } else if (d.kind === 'pine' || d.kind === 'rock') {
      if (d.kind === 'pine') {
        ctx.fillStyle = '#1e5c38';
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(-(13 - i * 3.4) * s, -i * 11 * s); ctx.lineTo(0, -(24 + i * 9) * s);
          ctx.lineTo((13 - i * 3.4) * s, -i * 11 * s); ctx.closePath(); ctx.fill();
        }
      } else {
        ctx.fillStyle = mix(pal.land, '#5c4632', 0.55);
        ctx.beginPath(); ctx.moveTo(-16 * s, 0); ctx.lineTo(-7 * s, -19 * s); ctx.lineTo(5 * s, -25 * s);
        ctx.lineTo(16 * s, -8 * s); ctx.lineTo(13 * s, 0); ctx.closePath(); ctx.fill();
      }
    } else if (d.kind === 'ship') {
      ctx.fillStyle = '#7a3b34';
      ctx.beginPath(); ctx.moveTo(-30 * s, -4 * s); ctx.lineTo(30 * s, -4 * s); ctx.lineTo(21 * s, 3 * s); ctx.lineTo(-21 * s, 3 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8edf4'; ctx.fillRect(-9 * s, -15 * s, 18 * s, 11 * s);
      ctx.strokeStyle = '#39434f'; ctx.lineWidth = clamp(2 * s, 1, 5);
      ctx.beginPath(); ctx.moveTo(12 * s, -4 * s); ctx.lineTo(12 * s, -30 * s); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawClouds(ctx, pal, world, proj) {
  const clouds = world.course.clouds
    .filter(c => c.z > world.plane.z - 60 && c.z < world.plane.z + 4200)
    .sort((a, b) => b.z - a.z);
  for (const c of clouds) {
    const q = proj.project(c.x, c.y, c.z);
    if (!q) continue;
    const w = c.s * q.s;
    if (w < 8) continue;
    ctx.fillStyle = pal.night > 0.4 ? 'rgba(40,56,92,0.45)' : world.mission.kind === 'storm' ? 'rgba(70,84,104,0.7)' : 'rgba(255,255,255,0.62)';
    for (const [ox, oy, r] of [[0, 0, 0.5], [-0.42, 0.1, 0.36], [0.44, 0.08, 0.4], [0.1, -0.18, 0.38]]) {
      ctx.beginPath(); ctx.ellipse(q.x + ox * w, q.y + oy * w * 0.4, r * w, r * w * 0.42, 0, 0, 7); ctx.fill();
    }
  }
}

function drawRingsAndPickups(ctx, pal, world, proj, time) {
  const next = nextRing(world);
  const rings = world.course.rings
    .filter(r => r.z > world.plane.z - 120 && r.z < world.plane.z + 3800)
    .sort((a, b) => b.z - a.z);
  for (const ring of rings) {
    const q = proj.project(ring.x, ring.y, ring.z);
    if (!q) continue;
    const rPx = Math.max(3, ring.r * q.s);
    const isNext = ring === next;
    const pulse = isNext ? 1 + Math.sin(time * 5) * 0.045 : 1;
    const colour = ring.state === 'hit' ? '#57d977' : ring.state === 'missed' ? '#ff5a4e' : isNext ? '#ffd95e' : '#3fe0d0';
    ctx.save();
    ctx.globalAlpha = ring.state === 'open' ? 1 : 0.4;
    ctx.shadowColor = colour; ctx.shadowBlur = isNext || world.stats.glow ? 22 : 9;
    ctx.strokeStyle = colour; ctx.lineWidth = clamp(rPx * 0.11, 2, 15);
    ctx.beginPath(); ctx.arc(q.x, q.y, rPx * pulse, 0, 7); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = clamp(rPx * 0.035, 1, 5);
    ctx.beginPath(); ctx.arc(q.x, q.y, rPx * pulse * 0.9, 0, 7); ctx.stroke();
    // rotating chevrons on the live ring
    if (isNext) {
      ctx.fillStyle = '#fff3c4';
      for (let i = 0; i < 4; i++) {
        const a = time * 1.8 + i * Math.PI / 2;
        const cx = q.x + Math.cos(a) * rPx * pulse, cy = q.y + Math.sin(a) * rPx * pulse;
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(a + Math.PI / 2);
        const cs = clamp(rPx * 0.16, 3, 20);
        ctx.beginPath(); ctx.moveTo(0, -cs); ctx.lineTo(cs * 0.7, cs * 0.6); ctx.lineTo(-cs * 0.7, cs * 0.6); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      // mail sack icon at centre + distance
      ctx.font = `700 ${clamp(rPx * 0.42, 11, 34)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('✉', q.x, q.y);
      const dist = Math.round(ring.z - world.plane.z);
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(8,14,24,0.66)';
      const label = `${dist} m`;
      const tw = ctx.measureText(label).width + 14;
      ctx.beginPath(); ctx.roundRect(q.x - tw / 2, q.y - rPx * pulse - 30, tw, 20, 9); ctx.fill();
      ctx.fillStyle = '#ffe9a8'; ctx.fillText(label, q.x, q.y - rPx * pulse - 19);
    }
    ctx.restore();
  }
  for (const pk of world.course.pickups) {
    if (pk.taken || pk.z < world.plane.z - 40 || pk.z > world.plane.z + 3000) continue;
    const bob = Math.sin(time * 2.4 + pk.z) * 4;
    const q = proj.project(pk.x, pk.y + bob, pk.z);
    if (!q) continue;
    const r = clamp(15 * q.s, 5, 26);
    ctx.save();
    ctx.shadowColor = pk.kind === 'fuel' ? '#ffb36b' : '#57d977'; ctx.shadowBlur = 16;
    ctx.fillStyle = 'rgba(10,18,30,0.78)';
    ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = pk.kind === 'fuel' ? '#ffb36b' : '#57d977'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.font = `${r * 1.05}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(pk.kind === 'fuel' ? '⛽' : '🧰', q.x, q.y + 1);
    ctx.restore();
  }
}

export function drawPlaneShape(ctx, cx, cy, size, bank, opts) {
  // Rear three-quarter mail plane: wings, roundels, canopy, tail, prop blur.
  const o = Object.assign({ body: '#e8eef4', accent: '#d64541', wing: '#2a6fb8', enemy: false, gear: false, smoke: 0, time: 0, throttle: 0.6 }, opts || {});
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank * 0.46);
  const u = size / 100;
  // soft shadow blob under the plane reads as altitude
  ctx.fillStyle = 'rgba(6,16,28,0.20)';
  ctx.beginPath(); ctx.ellipse(0, 30 * u, 52 * u, 9 * u, 0, 0, 7); ctx.fill();
  // main wing (behind fuselage), ailerons deflect with bank
  const wingGrad = ctx.createLinearGradient(-58 * u, 0, 58 * u, 0);
  wingGrad.addColorStop(0, mix(o.wing, '#0c2c4c', 0.35)); wingGrad.addColorStop(0.5, o.wing); wingGrad.addColorStop(1, mix(o.wing, '#0c2c4c', 0.35));
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-58 * u, -3 * u + bank * 7 * u); ctx.lineTo(-14 * u, -12 * u); ctx.lineTo(14 * u, -12 * u);
  ctx.lineTo(58 * u, -3 * u - bank * 7 * u); ctx.lineTo(54 * u, 6 * u - bank * 7 * u);
  ctx.lineTo(13 * u, 1 * u); ctx.lineTo(-13 * u, 1 * u); ctx.lineTo(-54 * u, 6 * u + bank * 7 * u);
  ctx.closePath(); ctx.fill();
  // wing stripes + roundels
  ctx.fillStyle = o.accent;
  ctx.fillRect(-56 * u, -1.5 * u + bank * 6.4 * u, 12 * u, 5.5 * u);
  ctx.fillRect(44 * u, -1.5 * u - bank * 6.4 * u, 12 * u, 5.5 * u);
  for (const side of [-1, 1]) {
    const rx = side * 34 * u, ry = -3.5 * u - side * bank * 4.4 * u;
    ctx.beginPath(); ctx.arc(rx, ry, 6.4 * u, 0, 7); ctx.fillStyle = '#f4f7fa'; ctx.fill();
    ctx.beginPath(); ctx.arc(rx, ry, 4.4 * u, 0, 7); ctx.fillStyle = o.accent; ctx.fill();
    ctx.beginPath(); ctx.arc(rx, ry, 2.1 * u, 0, 7); ctx.fillStyle = '#ffd95e'; ctx.fill();
  }
  // nav lights: red on the left wing, green on the right — always
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#ff4a42'; ctx.shadowColor = '#ff4a42';
  ctx.beginPath(); ctx.arc(-57 * u, 0 * u + bank * 7 * u, 2.6 * u, 0, 7); ctx.fill();
  ctx.fillStyle = '#3fe07a'; ctx.shadowColor = '#3fe07a';
  ctx.beginPath(); ctx.arc(57 * u, 0 * u - bank * 7 * u, 2.6 * u, 0, 7); ctx.fill();
  ctx.shadowBlur = 0;
  // tailplane + fin with mail emblem
  ctx.fillStyle = mix(o.wing, '#0c2c4c', 0.15);
  ctx.beginPath();
  ctx.moveTo(-24 * u, 27 * u); ctx.lineTo(-6 * u, 21 * u); ctx.lineTo(6 * u, 21 * u); ctx.lineTo(24 * u, 27 * u);
  ctx.lineTo(21 * u, 33 * u); ctx.lineTo(-21 * u, 33 * u); ctx.closePath(); ctx.fill();
  ctx.fillStyle = o.accent;
  ctx.beginPath();
  ctx.moveTo(-3.4 * u, 30 * u); ctx.lineTo(-2.6 * u, 8 * u); ctx.quadraticCurveTo(0, 3 * u, 3.4 * u, 7 * u);
  ctx.lineTo(4.4 * u, 30 * u); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${8.5 * u}px system-ui, sans-serif`; ctx.textAlign = 'center';
  ctx.fillText(o.enemy ? '✕' : '✉', 0.4 * u, 20 * u);
  // fuselage: short and wide, seen from behind-above
  const bodyGrad = ctx.createLinearGradient(-15 * u, 0, 15 * u, 0);
  bodyGrad.addColorStop(0, mix(o.body, '#5c6a7a', 0.45)); bodyGrad.addColorStop(0.42, o.body);
  bodyGrad.addColorStop(0.62, '#ffffff'); bodyGrad.addColorStop(1, mix(o.body, '#5c6a7a', 0.5));
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -27 * u);
  ctx.quadraticCurveTo(12.5 * u, -21 * u, 14.5 * u, -4 * u);
  ctx.quadraticCurveTo(15 * u, 13 * u, 7.5 * u, 25 * u);
  ctx.quadraticCurveTo(0, 29.5 * u, -7.5 * u, 25 * u);
  ctx.quadraticCurveTo(-15 * u, 13 * u, -14.5 * u, -4 * u);
  ctx.quadraticCurveTo(-12.5 * u, -21 * u, 0, -27 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = o.accent;
  ctx.fillRect(-14.2 * u, 10 * u, 28.4 * u, 4.6 * u);
  // canopy glass with a lit instrument glow inside
  const glass = ctx.createLinearGradient(-9 * u, -20 * u, 9 * u, 0);
  glass.addColorStop(0, '#bfe6ff'); glass.addColorStop(0.5, '#2a5a86'); glass.addColorStop(1, '#123a5e');
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -10.5 * u, 9 * u, 10.5 * u, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,217,94,0.95)';
  ctx.beginPath(); ctx.arc(-3.6 * u, -4.4 * u, 1.7 * u, 0, 7); ctx.arc(0, -2.8 * u, 1.7 * u, 0, 7); ctx.arc(3.6 * u, -4.4 * u, 1.7 * u, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-4 * u, -15 * u, 2.8 * u, 5.6 * u, 0.35, 0, 7); ctx.fill();
  // engine cowling + spinning prop disc
  ctx.fillStyle = mix(o.accent, '#5c1a16', 0.25);
  ctx.beginPath(); ctx.ellipse(0, -24.5 * u, 10 * u, 5.6 * u, 0, 0, 7); ctx.fill();
  ctx.save();
  ctx.globalAlpha = 0.10 + o.throttle * 0.10;
  ctx.fillStyle = '#dfe9f2';
  ctx.beginPath(); ctx.ellipse(0, -27 * u, 27 * u, 6 * u, 0, 0, 7); ctx.fill();
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = '#39434f'; ctx.lineWidth = 2.4 * u;
  const pa = o.time * (14 + o.throttle * 30);
  ctx.beginPath();
  ctx.moveTo(Math.cos(pa) * 26 * u, -27 * u + Math.sin(pa) * 5.4 * u);
  ctx.lineTo(-Math.cos(pa) * 26 * u, -27 * u - Math.sin(pa) * 5.4 * u); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ffd95e';
  ctx.beginPath(); ctx.arc(0, -27 * u, 3.4 * u, 0, 7); ctx.fill();
  if (o.gear) {
    ctx.strokeStyle = '#39434f'; ctx.lineWidth = 2.6 * u; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 9 * u, 10 * u); ctx.lineTo(side * 14 * u, 24 * u); ctx.stroke();
      ctx.fillStyle = '#1c222c';
      ctx.beginPath(); ctx.ellipse(side * 14.5 * u, 26.5 * u, 3.4 * u, 5 * u, 0, 0, 7); ctx.fill();
    }
  }
  if (o.smoke > 0) {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = `rgba(40,42,48,${0.32 * o.smoke})`;
      ctx.beginPath();
      ctx.arc(Math.sin(o.time * 3 + i * 2.1) * 7 * u, (14 + i * 9) * u, (6 + i * 3.4) * u, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
}

function drawEnemies(ctx, world, proj, time) {
  const foes = [];
  if (world.ace && world.ace.alive) foes.push({ ...world.ace, ace: true });
  for (const d of world.drones) if (d.alive) foes.push(d);
  foes.sort((a, b) => b.z - a.z);
  for (const f of foes) {
    const q = proj.project(f.x, f.y, f.z);
    if (!q) continue;
    const size = clamp((f.ace ? 150 : 105) * q.s, 14, 330);
    drawPlaneShape(ctx, q.x, q.y, size, (f.bank || 0) * 0.8, {
      body: '#f2d8d2', accent: '#8c1f28', wing: '#c23a30', enemy: true, time, throttle: 0.8,
      smoke: f.hp < f.hpCap * 0.45 ? 0.8 : 0,
    });
    if (f.ace) {
      ctx.font = '800 14px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#ffb3ab';
      ctx.fillText('🪁 THE KITE ACE', q.x, q.y - size * 0.52);
      drawHpBar(ctx, q.x, q.y - size * 0.52 + 8, Math.max(90, size * 0.8), f.hp / f.hpCap);
    } else if (f.hp < f.hpCap) {
      drawHpBar(ctx, q.x, q.y - size * 0.5, Math.max(44, size * 0.7), f.hp / f.hpCap);
    }
  }
}

function drawFx(ctx, W, H, world, proj, fx, time) {
  // tracers out, tracers in, flak puffs, particles
  ctx.lineCap = 'round';
  for (const b of world.bullets) {
    const a = proj.project(b.x, b.y, b.z), c = proj.project(b.x, b.y, b.z + 60);
    if (!a || !c) continue;
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = clamp(2.6 * a.s, 1.2, 5);
    ctx.shadowColor = '#ffd95e'; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke(); ctx.shadowBlur = 0;
  }
  for (const eb of world.enemyBullets) {
    if (eb.t < 0) continue;
    const t = clamp(eb.t / eb.dur, 0, 1);
    const x = lerp(eb.x, eb.tx, t), y = lerp(eb.y, eb.ty, t);
    const z = lerp(eb.z, world.plane.z + 10, t);
    const q = proj.project(x, y, z);
    if (!q) continue;
    ctx.fillStyle = '#ff8a5e'; ctx.shadowColor = '#ff5a4e'; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(q.x, q.y, clamp(3 + t * 5, 2, 9), 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  }
  for (const f of world.flak) {
    const q = proj.project(f.x, f.y, f.z);
    if (!q) continue;
    const r = clamp((10 + f.t * 46) * q.s, 4, 44);
    ctx.fillStyle = `rgba(52,52,58,${0.75 - f.t * 0.7})`;
    ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, 7); ctx.fill();
    ctx.fillStyle = `rgba(255,150,70,${Math.max(0, 0.85 - f.t * 2.4)})`;
    ctx.beginPath(); ctx.arc(q.x, q.y, r * 0.45, 0, 7); ctx.fill();
  }
  for (const pt of fx.particles) {
    const q = proj.project(pt.x, pt.y, pt.z);
    if (!q) continue;
    ctx.globalAlpha = clamp(pt.life / pt.life0, 0, 1);
    ctx.fillStyle = pt.colour;
    ctx.beginPath(); ctx.arc(q.x, q.y, clamp(pt.r * q.s, 1, 26), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (world.mission.kind === 'storm') {
    ctx.strokeStyle = 'rgba(205,226,245,0.5)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = hash(i * 13 + Math.floor(time * 9)) * W;
      const y = hash(i * 29 + Math.floor(time * 9)) * H;
      ctx.moveTo(x, y); ctx.lineTo(x - 7 - world.windNow * 0.4, y + 26);
    }
    ctx.stroke();
  }
}

export function renderScene(ctx, W, H, world, fx, time) {
  const pal = PALETTES[world.mission.palette];
  const p = world.plane;
  const shake = fx.shake > 0 ? fx.shake : 0;
  ctx.save();
  if (shake) ctx.translate((hash(Math.floor(time * 60)) - 0.5) * shake * 14, (hash(Math.floor(time * 60) + 9) - 0.5) * shake * 10);
  // gentle camera roll against the bank: the horizon tilts, the plane leads
  ctx.translate(W / 2, H / 2); ctx.rotate(-p.bank * 0.045); ctx.translate(-W / 2, -H / 2);
  const proj = makeProjector(W, H, world);
  drawSky(ctx, W, H, pal, world, time, fx);
  drawMountains(ctx, W, H, pal, world, proj.horizon);
  drawGround(ctx, W, H, pal, world, proj);
  drawRunway(ctx, pal, world, proj, time);
  drawCarrier(ctx, pal, world, proj, time);
  drawDecor(ctx, pal, world, proj, time);
  drawRingsAndPickups(ctx, pal, world, proj, time);
  drawEnemies(ctx, world, proj, time);
  drawClouds(ctx, pal, world, proj);
  drawFx(ctx, W, H, world, proj, fx, time);
  // the mail plane, large in frame, instruments lit in the canopy
  const planeSize = clamp(Math.min(W * 0.30, 400), 210, 400);
  const px = W / 2 + p.bank * 26, py = H * 0.80 + Math.sin(time * 2.1) * 3 - p.pitch * 12;
  drawPlaneShape(ctx, px, py, planeSize, p.bank, {
    gear: p.gear, time, throttle: p.throttle,
    smoke: p.hull < 38 ? clamp((38 - p.hull) / 38, 0, 1) : 0,
  });
  ctx.restore();
  // speed lines + vignette + hurt flash
  if (p.speedKt > 185) {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = hash(i * 7 + Math.floor(time * 14)) * Math.PI * 2;
      const r0 = Math.min(W, H) * (0.42 + hash(i) * 0.2);
      ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0 * 0.7);
      ctx.lineTo(W / 2 + Math.cos(a) * (r0 + 46), H / 2 + Math.sin(a) * (r0 + 46) * 0.7);
    }
    ctx.stroke();
  }
  const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
  vig.addColorStop(0, 'rgba(4,10,20,0)'); vig.addColorStop(1, 'rgba(4,10,20,0.34)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
  if (world.hurtFlash > 0) {
    ctx.fillStyle = `rgba(214,48,38,${world.hurtFlash * 0.5})`;
    ctx.fillRect(0, 0, W, 10); ctx.fillRect(0, H - 10, W, 10);
    ctx.fillRect(0, 0, 10, H); ctx.fillRect(W - 10, 0, 10, H);
  }
  return { planeScreen: { x: px, y: py } };
}
