// Flight simulation: throttle/turn discipline, stall, fuel and hull as
// decisions, rings, pickups, the Kite Ace, AA turrets, landings and crashes.
// Pure logic (no DOM) so headless tests and screenshot scenes fly the same sky.
import { WORLD } from './config.js';
import { buildCourse, terrainHeight } from './missions.js';
import { statsWithUpgrades } from './upgrades.js';
import { makeRng, rngRange, clamp, lerp } from './random.js';

export const EV = { RING: 'ring', MISS: 'miss', FIRE: 'fire', HIT: 'hit', HURT: 'hurt',
  PICKUP: 'pickup', BOOM: 'boom', TOUCHDOWN: 'touchdown', CRASH: 'crash',
  COMPLETE: 'complete', STALL: 'stall', THUNDER: 'thunder', PHOENIX: 'phoenix' };

export function createWorld(mission, difficulty, seed, ownedUpgrades) {
  const stats = statsWithUpgrades(ownedUpgrades || []);
  const course = buildCourse(mission, seed);
  const rng = makeRng(seed * 31 + 7);
  const onRunway = !!mission.startOnRunway;
  const world = {
    mission, difficulty, seed, stats, course, rng,
    time: 0, state: 'fly', // fly | complete | crashed | down
    plane: { x: 0, y: onRunway ? 2 : 150, z: onRunway ? -420 : 0, vx: 0, vy: 0,
      bank: 0, pitch: 0, speedKt: onRunway ? 0 : 148, throttle: onRunway ? 0 : 0.62,
      fuel: stats.fuelCap, hull: stats.hullCap, grounded: onRunway, gear: true },
    score: 0, ringsHit: 0, ringsMissed: 0, shotsFired: 0, shotsHit: 0,
    bullets: [], enemyBullets: [], flak: [], events: [],
    fireCooldown: 0, hurtFlash: 0, stallWarned: false, message: '', messageT: 0,
    touchdownGrade: '', endlessChunk: 0, distance: 0, kills: 0,
    ace: null, turrets: [], drones: [],
    landing: null, windNow: 0, gustPhase: rngRange(rng, 0, 9),
  };
  if (mission.landAtEnd === 'runway') {
    world.landing = { kind: 'runway', z0: mission.length - 1500, z1: mission.length - 250, half: 26, name: 'destination runway' };
  } else if (mission.landAtEnd === 'carrier') {
    world.landing = { kind: 'carrier', z0: mission.length - 1250, z1: mission.length - 350, half: 30, name: 'carrier deck' };
  }
  if (mission.boss === 'ace') {
    world.ace = { x: 40, y: 175, z: 900, hp: 260, hpCap: 260, phase: 0, fireT: 2.2, alive: true, bank: 0 };
  }
  if (mission.boss === 'fortress') {
    for (let i = 0; i < 6; i++) {
      world.turrets.push({ x: (i % 2 === 0 ? -1 : 1) * (34 + (i % 3) * 16), y: 26,
        z: mission.length - 2400 + i * 260, hp: 55, hpCap: 55, fireT: 1 + i * 0.7, alive: true });
    }
  }
  if (mission.kind === 'endless') extendEndless(world, 0);
  return world;
}

function extendEndless(world, fromZ) {
  const rng = world.rng;
  for (let i = 0; i < 8; i++) {
    const z = fromZ + 900 + i * 780;
    world.course.rings.push({ x: rngRange(rng, -85, 85), y: rngRange(rng, 70, 230), z,
      r: 26, state: 'open', index: world.course.rings.length });
    if (i % 3 === 1) world.course.pickups.push({ x: rngRange(rng, -70, 70), y: rngRange(rng, 80, 200),
      z: z + 380, kind: i % 2 ? 'fuel' : 'repair', taken: false });
    if (i % 4 === 2) world.drones.push({ x: rngRange(rng, -60, 60), y: rngRange(rng, 90, 210),
      z: z + 520, hp: 30, hpCap: 30, phase: rngRange(rng, 0, 9), alive: true, fireT: 3 });
  }
  for (let z = fromZ; z < fromZ + 6400; z += 620) {
    world.course.islands.push({ x: rngRange(rng, -340, 340), z, r: rngRange(rng, 130, 290), h: rngRange(rng, 14, 48) });
    world.course.decor.push({ x: rngRange(rng, -300, 300), z: z + 200, kind: 'palm', s: 1.1 });
    world.course.clouds.push({ x: rngRange(rng, -520, 520), y: rngRange(rng, 240, 400), z: z + 300, s: rngRange(rng, 70, 160) });
  }
}

export function headingDeg(world) {
  const p = world.plane;
  let h = world.mission.baseHeading + p.bank * 42 + p.vx * 0.35;
  h = ((h % 360) + 360) % 360;
  return h;
}
export function nextRing(world) {
  return world.course.rings.find(r => r.state === 'open' && r.z > world.plane.z - 60) || null;
}
export function objective(world) {
  const m = world.mission;
  if (m.kind === 'ace') return world.ace && world.ace.alive
    ? { text: 'Bring down the Kite Ace', done: 0, need: 1 } : { text: 'Ace down!', done: 1, need: 1 };
  if (m.kind === 'fortress') {
    const left = world.turrets.filter(t => t.alive).length;
    return left > 0 ? { text: `Silence AA turrets (${6 - left}/6) — dive to their height`, done: 6 - left, need: 6 }
      : { text: 'Deck clear — land on the carrier', done: 6, need: 6 };
  }
  if (m.kind === 'endless') return { text: `Mail run ${Math.floor(world.distance / 100) / 10} km · rings ${world.ringsHit}`, done: world.ringsHit, need: 0 };
  const ringPart = { text: `Mail rings ${world.ringsHit}/${m.ringNeed} needed`, done: world.ringsHit, need: m.ringNeed };
  if (world.ringsHit >= m.ringNeed) return { text: 'Rings done — land at the destination', done: m.ringNeed, need: m.ringNeed };
  return ringPart;
}
function objectivesMet(world) {
  const m = world.mission;
  if (m.kind === 'ace') return !world.ace.alive;
  if (m.kind === 'fortress') return world.turrets.every(t => !t.alive);
  if (m.kind === 'endless') return false;
  return world.ringsHit >= m.ringNeed;
}
function say(world, text) { world.message = text; world.messageT = 3.2; }
function hurt(world, amount, why) {
  const p = world.plane;
  p.hull -= amount * world.difficulty.damage * world.stats.damageMul;
  world.hurtFlash = 0.35;
  world.events.push({ type: EV.HURT, why });
  if (p.hull <= 0) {
    if (world.stats.phoenix > 0) {
      world.stats.phoenix -= 1; p.hull = 45; p.y = Math.max(p.y, 140);
      world.events.push({ type: EV.PHOENIX }); say(world, 'Phoenix Feather! You stagger back into the sky.');
    } else { p.hull = 0; world.state = 'down'; world.events.push({ type: EV.CRASH, why }); }
  }
}

/** Advance the world. input: {steerX -1..1 (left is -1), steerY -1..1 climb, fire, throttleDelta}. */
export function stepWorld(world, dt, input) {
  if (world.state !== 'fly') return;
  const p = world.plane, m = world.mission, st = world.stats;
  world.time += dt;
  if (world.messageT > 0) world.messageT -= dt;
  if (world.hurtFlash > 0) world.hurtFlash -= dt;

  // --- throttle & speed: discipline is rewarded, full bore drinks fuel ---
  p.throttle = clamp(p.throttle + (input.throttleDelta || 0), 0, 1);
  const overdriveOn = st.overdrive && p.throttle > 0.97 && p.fuel > 0;
  const targetKt = p.grounded && p.throttle < 0.08 ? 0
    : p.fuel > 0 ? 52 + p.throttle * (st.topSpeed - 52) + (overdriveOn ? 34 : 0) : 74;
  const accel = st.accel * (targetKt > p.speedKt ? 1 : 1.7);
  p.speedKt += clamp(targetKt - p.speedKt, -accel * dt, accel * dt);
  p.speedKt -= input.steerY * 7 * dt;               // climbing bleeds speed
  p.speedKt = clamp(p.speedKt, 0, st.topSpeed + 40);
  const burn = (0.34 + p.throttle * 1.05) * (overdriveOn ? 2.1 : 1)
    * world.difficulty.fuelBurn * st.fuelBurnMul;
  if (!p.grounded || p.throttle > 0.05) p.fuel = Math.max(0, p.fuel - burn * dt);
  if (st.regen > 0) p.hull = Math.min(st.hullCap, p.hull + st.regen * dt);

  // --- steering: mouse left banks left, heading falls; mouse right, opposite ---
  const speedFactor = clamp(p.speedKt / 150, 0.25, 1.35);
  const wind = (m.wind + (m.kind === 'storm' ? Math.sin(world.time * 0.7 + world.gustPhase) * 13 : Math.sin(world.time * 0.23 + world.gustPhase) * 3))
    * world.difficulty.wind * (1 - st.windResist);
  const cappedWind = clamp(wind, -26, 26);
  world.windNow = cappedWind;
  const groundRoll = p.grounded ? clamp(p.speedKt / 95, 0, 1) : 1;
  const targetVx = (input.steerX * 44 * st.turn * speedFactor + cappedWind) * groundRoll;
  p.vx = lerp(p.vx, targetVx, 1 - Math.exp(-2.6 * dt));
  p.bank = lerp(p.bank, clamp(input.steerX, -1, 1), 1 - Math.exp(-4.2 * dt));

  const stalling = !p.grounded && p.speedKt < st.stallKt;
  if (stalling && !world.stallWarned) { world.events.push({ type: EV.STALL }); world.stallWarned = true; }
  if (!stalling) world.stallWarned = false;
  let targetVy = input.steerY * 21 * st.climb * speedFactor;
  if (stalling) targetVy = -17 - (st.stallKt - p.speedKt) * 0.35;
  if (p.grounded) targetVy = (p.speedKt > 82 && input.steerY > 0.25) ? 9 : 0;
  p.vy = lerp(p.vy, targetVy, 1 - Math.exp(-3.1 * dt));
  p.pitch = lerp(p.pitch, clamp(input.steerY, -1, 1) * (stalling ? -0.7 : 1), 1 - Math.exp(-3.4 * dt));

  const prevZ = p.z;
  p.x = clamp(p.x + p.vx * dt, -WORLD.courseHalfWidth, WORLD.courseHalfWidth);
  p.y += p.vy * dt;
  if (p.y > WORLD.ceiling) { p.y = WORLD.ceiling; p.vy = Math.min(p.vy, 0); }
  const dz = p.speedKt * 0.514 * WORLD.forwardScale * dt;
  p.z += dz; world.distance += dz;
  p.gear = p.y < 60 || p.speedKt < 105;

  // --- rings & pickups crossed this step ---
  for (const ring of world.course.rings) {
    if (ring.state !== 'open' || prevZ >= ring.z || p.z < ring.z) continue;
    const d = Math.hypot(p.x - ring.x, p.y - ring.y);
    if (d <= ring.r * st.ringRadiusMul) {
      ring.state = 'hit'; world.ringsHit += 1;
      const centreBonus = Math.round((1 - d / (ring.r * st.ringRadiusMul)) * 60);
      const gain = Math.round((120 + centreBonus) * st.ringScoreMul * st.scoreMul * world.difficulty.scoreMul);
      world.score += gain;
      if (st.ringFuel) p.fuel = Math.min(st.fuelCap, p.fuel + st.ringFuel);
      world.events.push({ type: EV.RING, x: ring.x, y: ring.y, z: ring.z, gain });
      say(world, centreBonus > 42 ? `Dead centre! +${gain}` : `Mail delivered +${gain}`);
    } else {
      ring.state = 'missed'; world.ringsMissed += 1;
      world.events.push({ type: EV.MISS, x: ring.x, y: ring.y, z: ring.z });
      say(world, 'Ring missed — the mail waits.');
    }
  }
  for (const pk of world.course.pickups) {
    if (pk.taken || prevZ >= pk.z || p.z < pk.z) continue;
    if (Math.hypot(p.x - pk.x, p.y - pk.y) < 34) {
      pk.taken = true;
      if (pk.kind === 'fuel') p.fuel = Math.min(st.fuelCap, p.fuel + 34);
      else p.hull = Math.min(st.hullCap, p.hull + 30);
      world.events.push({ type: EV.PICKUP, kind: pk.kind, x: pk.x, y: pk.y, z: pk.z });
      say(world, pk.kind === 'fuel' ? 'Fuel canister +34' : 'Repair kit +30 hull');
    }
  }

  // --- guns ---
  world.fireCooldown -= dt;
  if (input.fire && world.fireCooldown <= 0 && !p.grounded) {
    world.fireCooldown = 1 / st.fireRate;
    world.shotsFired += 1;
    world.bullets.push({ x: p.x, y: p.y - 1, z: p.z + 14, life: 1.6 });
    world.events.push({ type: EV.FIRE });
  }
  const targets = [];
  if (world.ace && world.ace.alive) targets.push(world.ace);
  for (const t of world.turrets) if (t.alive) targets.push(t);
  for (const d of world.drones) if (d.alive) targets.push(d);
  for (const b of world.bullets) {
    b.z += 620 * dt; b.life -= dt;
    for (const t of targets) {
      if (!t.alive || b.life <= 0) continue;
      if (Math.abs(b.z - t.z) < 30 && Math.hypot(b.x - t.x, b.y - t.y) < 47) {
        b.life = 0; world.shotsHit += 1;
        t.hp -= st.gunDamage;
        world.events.push({ type: EV.HIT, x: t.x, y: t.y, z: t.z });
        if (t.hp <= 0) {
          t.alive = false; world.kills += 1;
          world.score += Math.round(400 * st.scoreMul * world.difficulty.scoreMul);
          world.events.push({ type: EV.BOOM, x: t.x, y: t.y, z: t.z });
          say(world, t === world.ace ? 'The Kite Ace spirals down!' : 'Target destroyed +400');
          if (m.kind === 'ace' && t === world.ace) finishMission(world);
        }
      }
    }
  }
  world.bullets = world.bullets.filter(b => b.life > 0);

  // --- ace AI: weaves ahead, swings back and fires tracer bursts ---
  const ace = world.ace;
  if (ace && ace.alive) {
    ace.phase += dt;
    const ahead = ace.z - p.z;
    const wantZ = p.z + 520 + Math.sin(ace.phase * 0.35) * 260;
    ace.z = lerp(ace.z, wantZ, 1 - Math.exp(-0.55 * dt));
    ace.x = clamp(p.x + Math.sin(ace.phase * 0.9) * 95, -150, 150);
    ace.y = clamp(p.y + Math.sin(ace.phase * 1.3) * 46 + 18, 60, 330);
    ace.bank = Math.cos(ace.phase * 0.9);
    ace.fireT -= dt;
    if (ace.fireT <= 0 && ahead > 120 && ahead < 900) {
      ace.fireT = 2.6;
      for (let i = 0; i < 4; i++) world.enemyBullets.push({ x: ace.x, y: ace.y, z: ace.z,
        tx: p.x + rngRange(world.rng, -26, 26), ty: p.y + rngRange(world.rng, -18, 18), t: -i * 0.09, dur: 0.85 });
    }
  }
  for (const d of world.drones) {
    if (!d.alive) continue;
    d.phase += dt;
    d.x += Math.sin(d.phase * 1.4) * 22 * dt;
    d.fireT -= dt;
    if (d.fireT <= 0 && d.z - p.z > 80 && d.z - p.z < 700) {
      d.fireT = 3.4;
      world.enemyBullets.push({ x: d.x, y: d.y, z: d.z, tx: p.x + rngRange(world.rng, -34, 34),
        ty: p.y + rngRange(world.rng, -22, 22), t: 0, dur: 0.9 });
    }
  }
  for (const eb of world.enemyBullets) {
    eb.t += dt;
    if (eb.t >= eb.dur && !eb.done) {
      eb.done = true;
      if (Math.hypot(eb.tx - p.x, eb.ty - p.y) < 17) { hurt(world, 7, 'tracer'); say(world, 'Tracer hits! Hull ' + Math.round(p.hull)); }
    }
  }
  world.enemyBullets = world.enemyBullets.filter(eb => !eb.done && eb.t < eb.dur + 0.2);

  // --- AA turrets: flak bursts near the plane ---
  for (const t of world.turrets) {
    if (!t.alive) continue;
    t.fireT -= dt;
    const dzT = t.z - p.z;
    if (t.fireT <= 0 && dzT > -120 && dzT < 1050) {
      t.fireT = rngRange(world.rng, 1.5, 2.6);
      const fx = p.x + rngRange(world.rng, -46, 46), fy = p.y + rngRange(world.rng, -34, 34);
      world.flak.push({ x: fx, y: fy, z: p.z + rngRange(world.rng, 60, 220), t: 0 });
      if (Math.hypot(fx - p.x, fy - p.y) < 30) { hurt(world, 9, 'flak'); say(world, 'Flak burst! Hull ' + Math.round(p.hull)); }
    }
  }
  for (const f of world.flak) f.t += dt;
  world.flak = world.flak.filter(f => f.t < 0.9);

  // --- storm lightning flavour + endless extension ---
  if (m.kind === 'storm' && world.rng() < dt * 0.24) world.events.push({ type: EV.THUNDER });
  if (m.kind === 'endless' && p.z + 5200 > world.endlessChunk * 6400) {
    world.endlessChunk += 1;
    extendEndless(world, world.endlessChunk * 6400);
    world.course.rings = world.course.rings.filter(r => r.z > p.z - 400);
    world.course.islands = world.course.islands.filter(i => i.z > p.z - 900);
    world.drones = world.drones.filter(d => d.alive && d.z > p.z - 300);
  }

  // --- ground, runway and carrier: landing reads as landing, crash as crash ---
  const ground = terrainHeight(m, world.course, p.x, p.z);
  const L = world.landing;
  const overDeck = L && p.z >= L.z0 && p.z <= L.z1 && Math.abs(p.x) <= L.half;
  const deckY = L && L.kind === 'carrier' ? 24 : 2;
  if (p.grounded) {
    p.y = overDeck ? deckY : Math.max(2, ground + 2);
    p.vy = 0;
    if (p.speedKt > 84 && input.steerY > 0.25) {
      p.grounded = false; p.y += 5; p.vy = 6;
      say(world, world.ringsHit === 0 && m.startOnRunway ? 'Airborne! Thread the gold rings.' : 'Airborne again!');
    }
  } else if (overDeck && p.y <= deckY + 4.5) {
    const vyBefore = p.vy;
    const gentle = vyBefore > -11 && vyBefore <= 2, slow = p.speedKt < 158, centred = Math.abs(p.x) < L.half * 0.62;
    if (gentle && slow) {
      p.y = deckY; p.grounded = true; p.vy = 0;
      world.touchdownGrade = centred && vyBefore > -5 ? 'Silk landing ★★★' : centred ? 'Firm landing ★★' : 'Off-centre landing ★';
      world.events.push({ type: EV.TOUCHDOWN, grade: world.touchdownGrade });
      if (objectivesMet(world)) finishMission(world);
      else say(world, `${world.touchdownGrade} — but objectives remain. Throttle up and go again!`);
    } else {
      hurt(world, 26, 'hard landing');
      p.y = deckY + 16; p.vy = 7;
      say(world, slow ? 'Too steep! You bounce off the deck.' : 'Too fast to land — slow below 158 kt.');
    }
  } else if (p.y <= ground + 2.5) {
    if (ground < 3 && p.vy > -8 && p.speedKt < 130 && Math.abs(p.x) < 40 && m.kind !== 'canyon') {
      // ditching / field landing: survivable, mission not complete
      p.y = ground + 2.5; p.grounded = true; p.speedKt *= 0.4;
      say(world, 'Rough field landing. Throttle up to take off again.');
      hurt(world, 8, 'rough landing');
    } else {
      world.events.push({ type: EV.CRASH, why: 'terrain' });
      if (world.stats.phoenix > 0) {
        world.stats.phoenix -= 1; p.hull = Math.max(p.hull, 45); p.y = ground + 120; p.vy = 8;
        world.events.push({ type: EV.PHOENIX }); say(world, 'Phoenix Feather saves the mail plane!');
      } else { p.hull = 0; world.state = 'crashed'; }
    }
  }
  // overshoot the destination: loop the course marker back is unfair; fail soft
  if (L && p.z > L.z1 + 900 && world.state === 'fly' && !p.grounded) {
    world.state = 'down';
    world.events.push({ type: EV.CRASH, why: 'overshot' });
    say(world, 'Overshot the destination — sortie lost.');
  }
}
function finishMission(world) {
  if (world.state !== 'fly') return;
  world.state = 'complete';
  const p = world.plane;
  world.score += Math.round((Math.max(0, p.hull) * 4 + Math.max(0, p.fuel) * 3)
    * world.stats.scoreMul * world.difficulty.scoreMul);
  world.events.push({ type: EV.COMPLETE });
}
export function drainEvents(world) {
  const ev = world.events; world.events = []; return ev;
}
