// Instruments and screens: heading ribbon, speed/altitude tapes, lit gauges,
// objective banner, title / draft / result panels. The HUD always shows
// altitude, speed and heading — the three numbers a pilot flies by.
import { DIFFICULTIES, CONTROLS_TEXT } from './config.js';
import { MISSIONS, ENDLESS } from './missions.js';
import { UPGRADES } from './upgrades.js';
import { headingDeg, objective, nextRing } from './world.js';
import { clamp } from './random.js';

export const buttons = [];
function button(id, x, y, w, h) { buttons.push({ id, x, y, w, h }); }
export function hitButton(x, y) {
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
  }
  return null;
}
function panel(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r || 14);
  ctx.fillStyle = 'rgba(7,15,28,0.78)'; ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,240,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();
}
function text(ctx, str, x, y, size, colour, align, weight) {
  ctx.font = `${weight || 700} ${size}px system-ui, 'Segoe UI', sans-serif`;
  ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = colour || '#eaf4ff';
  ctx.fillText(str, x, y);
}

function headingRibbon(ctx, W, world) {
  const hdg = headingDeg(world);
  const w = Math.min(520, W * 0.46), x0 = W / 2 - w / 2, y = 14;
  panel(ctx, x0, y, w, 40, 12);
  const pxPerDeg = w / 110;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x0 + 4, y + 3, w - 8, 34, 9); ctx.clip();
  const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = W / 2 + (deg - hdg + (deg - hdg > 180 ? -360 : deg - hdg < -180 ? 360 : 0)) * pxPerDeg;
    if (x < x0 + 6 || x > x0 + w - 6) continue;
    const major = deg % 45 === 0, mid = deg % 15 === 0;
    ctx.strokeStyle = major ? '#ffd95e' : 'rgba(200,228,250,0.7)';
    ctx.lineWidth = major ? 2.4 : 1.3;
    ctx.beginPath(); ctx.moveTo(x, y + 30); ctx.lineTo(x, y + (major ? 17 : mid ? 22 : 26)); ctx.stroke();
    if (major) text(ctx, cardinals[deg], x, y + 11, 13, '#ffd95e', 'center', 800);
    else if (deg % 30 === 0) text(ctx, String(deg / 10).padStart(2, '0'), x, y + 11, 10.5, '#bcd9f2', 'center', 700);
  }
  ctx.restore();
  ctx.fillStyle = '#ff5a4e';
  ctx.beginPath(); ctx.moveTo(W / 2 - 7, y + 40); ctx.lineTo(W / 2 + 7, y + 40); ctx.lineTo(W / 2, y + 50); ctx.closePath(); ctx.fill();
  panel(ctx, W / 2 - 44, y + 48, 88, 26, 8);
  text(ctx, `HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, W / 2, y + 62, 14.5, '#ffe9a8', 'center', 800);
}

function tape(ctx, x, cy, value, step, unit, label, colour, dangerBelow) {
  const h = Math.min(216, cy * 1.55), w = 74;
  panel(ctx, x - w / 2, cy - h / 2, w, h, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x - w / 2 + 3, cy - h / 2 + 3, w - 6, h - 6, 9); ctx.clip();
  const pxPerUnit = h / (step * 8);
  const base = Math.round(value / step) * step;
  for (let v = base - step * 5; v <= base + step * 5; v += step) {
    if (v < 0) continue;
    const y = cy - (v - value) * pxPerUnit;
    const danger = dangerBelow !== undefined && v < dangerBelow;
    ctx.strokeStyle = danger ? '#ff5a4e' : 'rgba(200,228,250,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x - 26, y); ctx.lineTo(x - 12, y); ctx.stroke();
    text(ctx, String(v), x + 14, y, 12.5, danger ? '#ffb3ab' : '#cfe6fa', 'center', 700);
  }
  ctx.restore();
  // current value bug
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.roundRect(x - 34, cy - 16, 68, 32, 8); ctx.fill();
  text(ctx, String(Math.round(value)), x, cy - 1, 19, '#0a1626', 'center', 900);
  text(ctx, label, x, cy - h / 2 - 15, 12.5, '#ffe9a8', 'center', 800);
  text(ctx, unit, x, cy + h / 2 + 15, 11.5, '#9fc3e2', 'center', 700);
}

function gauge(ctx, cx, cy, r, frac, label, colour, warn) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.fillStyle = 'rgba(7,15,28,0.82)'; ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,240,0.4)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, Math.PI * 0.75, Math.PI * 2.25);
  ctx.strokeStyle = 'rgba(160,195,225,0.35)'; ctx.lineWidth = 5; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * clamp(frac, 0, 1));
  ctx.strokeStyle = warn ? '#ff5a4e' : colour; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke();
  const a = Math.PI * 0.75 + Math.PI * 1.5 * clamp(frac, 0, 1);
  ctx.strokeStyle = '#f4f8fc'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (r - 11), cy + Math.sin(a) * (r - 11)); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, 7); ctx.fillStyle = '#ffd95e'; ctx.fill();
  text(ctx, label, cx, cy + r * 0.52, 10.5, warn ? '#ffb3ab' : '#cfe6fa', 'center', 800);
}

function artificialHorizon(ctx, cx, cy, r, world) {
  const p = world.plane;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-p.bank * 0.62);
  const pitchPx = p.pitch * r * 0.5;
  ctx.fillStyle = '#2a6fb8'; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-r * 1.6, pitchPx - 1.2, r * 3.2, 2.4);
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.strokeStyle = 'rgba(140,200,240,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#ffd95e'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx, cy + 5);
  ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.62, cy); ctx.stroke();
  text(ctx, 'ATT', cx, cy + r + 11, 10, '#9fc3e2', 'center', 800);
}

export function drawHud(ctx, W, H, world, time) {
  buttons.length = 0; // no stale UI buttons while flying: left click is fire
  const p = world.plane;
  headingRibbon(ctx, W, world);
  const tapeY = H * 0.46;
  tape(ctx, 62, tapeY, p.speedKt, 20, 'knots', 'SPEED', '#7fe0c3', world.stats.stallKt);
  tape(ctx, W - 62, tapeY, p.y, 50, 'metres', 'ALTITUDE', '#ffd95e', undefined);
  // objective + score
  const obj = objective(world);
  panel(ctx, 16, 14, Math.min(348, W * 0.34), 64, 12);
  text(ctx, world.mission.name.toUpperCase(), 30, 32, 12.5, '#9fc3e2', 'left', 800);
  text(ctx, obj.text, 30, 54, 16.5, '#ffffff', 'left', 800);
  if (obj.need > 0) {
    for (let i = 0; i < obj.need; i++) {
      ctx.beginPath(); ctx.arc(36 + i * 17, 70, 5.2, 0, 7);
      ctx.fillStyle = i < obj.done ? '#57d977' : 'rgba(160,195,225,0.4)'; ctx.fill();
    }
  }
  panel(ctx, W - 196, 14, 180, 64, 12);
  text(ctx, 'SCORE', W - 182, 32, 12.5, '#9fc3e2', 'left', 800);
  text(ctx, world.score.toLocaleString('en-US'), W - 182, 55, 23, '#ffe9a8', 'left', 900);
  text(ctx, `✉ ${world.ringsHit}`, W - 36, 55, 16, '#7fe0c3', 'right', 800);
  // boss bar
  const boss = world.ace && world.ace.alive ? { name: '🪁 THE KITE ACE', frac: world.ace.hp / world.ace.hpCap }
    : world.mission.kind === 'fortress' && world.turrets.some(t => t.alive)
      ? { name: '🏰 FORTRESS AA', frac: world.turrets.filter(t => t.alive).length / 6 } : null;
  if (boss) {
    const bw = Math.min(430, W * 0.4);
    panel(ctx, W / 2 - bw / 2, 92, bw, 34, 10);
    text(ctx, boss.name, W / 2 - bw / 2 + 14, 109, 13.5, '#ffb3ab', 'left', 800);
    ctx.fillStyle = 'rgba(160,195,225,0.25)';
    ctx.beginPath(); ctx.roundRect(W / 2 - bw / 2 + 150, 102, bw - 166, 13, 6); ctx.fill();
    ctx.fillStyle = '#ff5a4e';
    ctx.beginPath(); ctx.roundRect(W / 2 - bw / 2 + 150, 102, (bw - 166) * clamp(boss.frac, 0, 1), 13, 6); ctx.fill();
  }
  // gauges: fuel / hull / throttle + attitude
  const gy = H - 62;
  gauge(ctx, 58, gy, 42, p.fuel / world.stats.fuelCap, 'FUEL', '#ffb36b', p.fuel < 22);
  gauge(ctx, 152, gy, 42, p.hull / world.stats.hullCap, 'HULL', '#57d977', p.hull < 32);
  gauge(ctx, W - 58, gy, 42, p.throttle, 'THROTTLE', '#7fb6e8', false);
  artificialHorizon(ctx, W - 152, gy - 4, 38, world);
  // crosshair + next-ring guide
  const cx = W / 2, cy = H * 0.44;
  ctx.strokeStyle = 'rgba(255,233,168,0.9)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 17, cy); ctx.lineTo(cx - 6, cy); ctx.moveTo(cx + 6, cy); ctx.lineTo(cx + 17, cy);
  ctx.moveTo(cx, cy - 17); ctx.lineTo(cx, cy - 6); ctx.moveTo(cx, cy + 6); ctx.lineTo(cx, cy + 17);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 2.4, 0, 7); ctx.fillStyle = '#ffe9a8'; ctx.fill();
  const ring = nextRing(world);
  if (ring) {
    const dx = ring.x - p.x, dy = ring.y - p.y;
    if (Math.hypot(dx, dy) > 30) {
      const a = Math.atan2(-dy, dx);
      const ax = cx + Math.cos(a) * 52, ay = cy + Math.sin(a) * 52;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
      ctx.fillStyle = '#ffd95e';
      ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, -7); ctx.lineTo(-3, 0); ctx.lineTo(-7, 7); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  // warnings + message banner
  const warnings = [];
  if (!p.grounded && p.speedKt < world.stats.stallKt) warnings.push('⚠ STALL — nose down, add throttle');
  if (p.fuel < 22 && p.fuel > 0) warnings.push('⚠ LOW FUEL');
  if (p.fuel <= 0) warnings.push('⚠ ENGINE OUT — glide to a landing');
  if (p.hull < 32) warnings.push('⚠ HULL CRITICAL');
  if (world.mission.kind === 'storm' && Math.abs(world.windNow) > 15) warnings.push('⚠ GUST FRONT');
  warnings.slice(0, 2).forEach((wmsg, i) => {
    if (Math.sin(time * 7) > -0.35) {
      const w = ctx.measureText(wmsg).width;
      panel(ctx, W / 2 - 190, 138 + i * 36, 380, 30, 9);
      text(ctx, wmsg, W / 2, 154 + i * 36, 15, '#ffb3ab', 'center', 800);
    }
  });
  if (world.messageT > 0 && world.message) {
    ctx.globalAlpha = clamp(world.messageT, 0, 1);
    panel(ctx, W / 2 - 250, H - 148, 500, 36, 11);
    text(ctx, world.message, W / 2, H - 129, 16.5, '#ffe9a8', 'center', 800);
    ctx.globalAlpha = 1;
  }
  if (p.grounded && world.mission.startOnRunway && world.time < 14) {
    panel(ctx, W / 2 - 290, H * 0.30, 580, 40, 11);
    text(ctx, 'Wheel up = throttle · past 84 kt, mouse up to lift off', W / 2, H * 0.30 + 21, 16.5, '#ffffff', 'center', 800);
  }
}

export function drawTitle(ctx, W, H, ui, time) {
  buttons.length = 0;
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, 'rgba(6,18,38,0.30)'); grad.addColorStop(1, 'rgba(6,18,38,0.62)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  text(ctx, '✉ SKYPOST', W / 2, H * 0.115, Math.min(64, W * 0.055), '#ffffff', 'center', 900);
  text(ctx, 'A R C H I P E L A G O', W / 2, H * 0.115 + 44, 19, '#ffd95e', 'center', 800);
  text(ctx, '7 missions · 14 upgrades · 2 bosses — thread rings, outrun storms, duel an ace, land on a carrier.',
    W / 2, H * 0.115 + 76, 16.5, '#d9ecfc', 'center', 700);
  // mission cards
  const cards = [...MISSIONS, ENDLESS];
  const cols = 4, cw = Math.min(288, (W - 90) / cols), ch = 92, gap = 12;
  const x0 = W / 2 - (cols * cw + (cols - 1) * gap) / 2, y0 = H * 0.30;
  cards.forEach((m, i) => {
    const x = x0 + (i % cols) * (cw + gap), y = y0 + Math.floor(i / cols) * (ch + gap);
    const done = ui.completed.includes(m.id);
    const locked = m.id !== 'endless' && i > 0 && !ui.completed.includes(MISSIONS[i - 1].id) && !done;
    ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 14);
    ctx.fillStyle = locked ? 'rgba(10,20,36,0.55)' : 'rgba(10,26,48,0.86)'; ctx.fill();
    ctx.strokeStyle = done ? '#57d977' : m.boss ? '#ff8a5e' : 'rgba(140,200,240,0.5)';
    ctx.lineWidth = 2; ctx.stroke();
    text(ctx, (done ? '✓ ' : locked ? '🔒 ' : '') + m.name, x + 14, y + 22, 15.5, locked ? '#8aa6c2' : '#ffffff', 'left', 800);
    wrapText(ctx, m.goal, x + 14, y + 46, cw - 28, 13, locked ? '#728aa5' : '#bcd9f2', 16);
    if (!locked) button('mission:' + m.id, x, y, cw, ch);
  });
  // difficulty + owned upgrades + controls
  const dy = y0 + 2 * (ch + gap) + 16;
  text(ctx, 'DIFFICULTY', W / 2 - 330, dy + 20, 13, '#9fc3e2', 'left', 800);
  DIFFICULTIES.forEach((d, i) => {
    const x = W / 2 - 330 + i * 172, y = dy + 34;
    ctx.beginPath(); ctx.roundRect(x, y, 160, 40, 11);
    ctx.fillStyle = ui.difficultyIdx === i ? '#ffd95e' : 'rgba(10,26,48,0.85)'; ctx.fill();
    text(ctx, d.name, x + 80, y + 21, 15.5, ui.difficultyIdx === i ? '#0a1626' : '#eaf4ff', 'center', 800);
    button('difficulty:' + i, x, y, 160, 40);
  });
  text(ctx, DIFFICULTIES[ui.difficultyIdx].blurb, W / 2 - 330, dy + 92, 13.5, '#bcd9f2', 'left', 600);
  const ownedText = ui.owned.length
    ? 'Upgrades fitted: ' + ui.owned.map(id => (UPGRADES.find(u => u.id === id) || {}).icon || '•').join(' ')
    : 'No upgrades yet — finish a mission to draft 1 of 3.';
  text(ctx, ownedText, W / 2 + 210, dy + 20, 13.5, '#ffe9a8', 'left', 700);
  CONTROLS_TEXT.forEach((line, i) => text(ctx, line, W / 2 + 210, dy + 48 + i * 21, 13.5, '#d9ecfc', 'left', 600));
  if (ui.totalScore > 0) text(ctx, `Run score ${ui.totalScore.toLocaleString('en-US')}`, W / 2, H - 26, 15, '#ffe9a8', 'center', 800);
}
function wrapText(ctx, str, x, y, maxW, size, colour, lineH) {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = colour;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) { ctx.fillText(line, x, yy); yy += lineH; line = ''; }
    line += word + ' ';
  }
  if (line) ctx.fillText(line, x, yy);
}

export function drawDraft(ctx, W, H, ui) {
  buttons.length = 0;
  ctx.fillStyle = 'rgba(5,12,24,0.55)'; ctx.fillRect(0, 0, W, H);
  text(ctx, '✉ MISSION COMPLETE — DRAFT AN UPGRADE', W / 2, H * 0.20, 30, '#ffffff', 'center', 900);
  text(ctx, 'Pick 1 of 3. Synergies are named on the cards; the build is yours.', W / 2, H * 0.20 + 38, 16, '#bcd9f2', 'center', 600);
  const cw = Math.min(300, W * 0.27), ch = 210, gap = 22;
  const x0 = W / 2 - (3 * cw + 2 * gap) / 2, y = H * 0.34;
  ui.draft.forEach((up, i) => {
    const x = x0 + i * (cw + gap);
    ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 18);
    const g = ctx.createLinearGradient(x, y, x, y + ch);
    g.addColorStop(0, 'rgba(16,42,74,0.96)'); g.addColorStop(1, 'rgba(8,22,42,0.96)');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#ffd95e'; ctx.lineWidth = 2.2; ctx.stroke();
    text(ctx, up.icon, x + cw / 2, y + 52, 46, '#ffffff', 'center', 400);
    text(ctx, up.name, x + cw / 2, y + 102, 21, '#ffe9a8', 'center', 900);
    wrapText(ctx, up.desc, x + 22, y + 136, cw - 44, 15, '#d9ecfc', 21);
    text(ctx, `Press ${i + 1} or click`, x + cw / 2, y + ch - 22, 13, '#9fc3e2', 'center', 700);
    button('draft:' + up.id, x, y, cw, ch);
  });
}

export function drawResult(ctx, W, H, ui) {
  buttons.length = 0;
  ctx.fillStyle = 'rgba(5,12,24,0.52)'; ctx.fillRect(0, 0, W, H);
  const w = Math.min(620, W * 0.72), h = 330, x = W / 2 - w / 2, y = H / 2 - h / 2;
  panel(ctx, x, y, w, h, 20);
  text(ctx, ui.title, W / 2, y + 52, 34, ui.colour || '#ffffff', 'center', 900);
  ui.lines.forEach((line, i) => text(ctx, line, W / 2, y + 104 + i * 30, 17.5, '#d9ecfc', 'center', 600));
  ui.actions.forEach((action, i) => {
    const bw = 196, bx = W / 2 + (i - (ui.actions.length - 1) / 2) * (bw + 18) - bw / 2, by = y + h - 72;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, 48, 12);
    ctx.fillStyle = i === 0 ? '#ffd95e' : 'rgba(16,42,74,0.95)'; ctx.fill();
    text(ctx, action.label, bx + bw / 2, by + 25, 16.5, i === 0 ? '#0a1626' : '#eaf4ff', 'center', 800);
    button(action.id, bx, by, bw, 48);
  });
}
