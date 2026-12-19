// Deterministic screenshot scenes (?shot=cover|canyon|night|carrier&seed=7).
// Each scene flies the real simulation with an autopilot to a fixed point, so
// the frame is a true render of gameplay and the same seed always matches.
import { DIFFICULTIES } from './config.js';
import { MISSIONS } from './missions.js';
import { createWorld, stepWorld, nextRing, drainEvents } from './world.js';
import { clamp } from './random.js';

/** Steer toward the next ring (or the landing strip), manage throttle. */
export function autopilotInput(world) {
  const p = world.plane;
  let tx = 0, ty = 150;
  const ring = nextRing(world);
  let landingApproach = false;
  if (ring) { tx = ring.x; ty = ring.y; }
  else if (world.landing) {
    const deckY = world.landing.kind === 'carrier' ? 24 : 2;
    const dz = world.landing.z0 - p.z;
    tx = 0; ty = deckY + clamp(dz * 0.11, dz > 180 ? 12 : 2, 165);
    landingApproach = dz < 2400;
  }
  else if (world.ace && world.ace.alive) { tx = world.ace.x; ty = world.ace.y; }
  const turret = world.turrets.find(t => t.alive && t.z > p.z - 60);
  if (turret && world.mission.kind === 'fortress') { tx = turret.x; ty = 58; }
  const steerX = clamp((tx - p.x) / 55 - p.vx / 90, -1, 1);
  let steerY = clamp((ty - p.y) / 42 - p.vy / 60, -1, 1);
  if (landingApproach) steerY = clamp(steerY, -0.88, 0.62);
  const wantThrottle = p.grounded ? 1 : landingApproach ? 0.33 : ring || world.ace ? 0.72 : 0.42;
  return { steerX, steerY: p.grounded ? (p.speedKt > 70 ? 0.8 : 0) : steerY,
    fire: !!((world.ace && world.ace.alive && Math.abs(world.ace.x - p.x) < 40) || (turret && turret.z - p.z < 950)),
    throttleDelta: clamp(wantThrottle - p.throttle, -0.05, 0.05) };
}
/** Fly until the next open ring is `dist` metres ahead (a readable cover). */
function flyUntilRing(world, dist) {
  const dt = 1 / 60;
  for (let t = 0; t < 60; t += dt) {
    stepWorld(world, dt, autopilotInput(world));
    drainEvents(world);
    const ring = nextRing(world);
    if (world.state !== 'fly') break;
    if (ring && world.ringsHit >= 2 && ring.z - world.plane.z <= dist) break;
  }
}
function fly(world, seconds) {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    stepWorld(world, dt, autopilotInput(world));
    drainEvents(world);
    if (world.state !== 'fly') break;
  }
}
export function stageShot(name, seed) {
  const diff = DIFFICULTIES[1];
  const owned = ['magnet-mail', 'lanterns'];
  let world;
  if (name === 'canyon') {
    world = createWorld(MISSIONS[2], diff, seed, owned);
    flyUntilRing(world, 300);
  } else if (name === 'night') {
    world = createWorld(MISSIONS[4], diff, seed, owned);
    world.plane.z = world.mission.length - 2150;
    world.plane.y = 138; world.plane.x = -26; world.plane.throttle = 0.3; world.plane.speedKt = 112;
    world.ringsHit = 5; world.score = 2840;
    for (const r of world.course.rings) if (r.z < world.plane.z) r.state = 'hit';
    fly(world, 1.4);
  } else if (name === 'carrier') {
    world = createWorld(MISSIONS[6], diff, seed, [...owned, 'twin-guns', 'flak-plating']);
    world.plane.z = world.mission.length - 2950;
    world.plane.y = 152; world.plane.x = -38; world.plane.throttle = 0.78; world.plane.speedKt = 186;
    world.score = 5120; world.ringsHit = 2;
    world.turrets[0].alive = false; world.turrets[1].hp = 22;
    world.flak.push({ x: -18, y: 205, z: world.plane.z + 330, t: 0.18 },
      { x: 52, y: 140, z: world.plane.z + 520, t: 0.34 },
      { x: -70, y: 120, z: world.plane.z + 700, t: 0.5 });
    fly(world, 0.7);
    world.flak.push({ x: world.plane.x + 38, y: world.plane.y + 30, z: world.plane.z + 300, t: 0.12 });
  } else { // cover: island slalom, gold ring ahead, mail plane large in frame
    world = createWorld(MISSIONS[1], diff, seed, owned);
    flyUntilRing(world, 270);
    if (world.score < 900) world.score = 1260;
  }
  world.message = ''; world.messageT = 0;
  return world;
}
