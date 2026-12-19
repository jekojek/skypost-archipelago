// Headless validation: rule/orientation asserts + an autopilot bot flying
// ring missions per difficulty. Run: node test-sim.mjs
import { DIFFICULTIES } from './game/src/config.js';
import { MISSIONS, ENDLESS } from './game/src/missions.js';
import { UPGRADES, statsWithUpgrades } from './game/src/upgrades.js';
import { createWorld, stepWorld, headingDeg, drainEvents } from './game/src/world.js';
import { autopilotInput, stageShot } from './game/src/shots.js';

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log(`  ok  ${name}${detail ? ' — ' + detail : ''}`); }
  else { fail++; console.log(`FAIL  ${name}${detail ? ' — ' + detail : ''}`); }
}
const DT = 1 / 60;
function fly(world, seconds, inputFn) {
  for (let t = 0; t < seconds && world.state === 'fly'; t += DT) {
    stepWorld(world, DT, inputFn(world));
    drainEvents(world);
  }
  return world;
}
const neutral = () => ({ steerX: 0, steerY: 0, fire: false, throttleDelta: 0 });

console.log('== content counts ==');
check('7 missions', MISSIONS.length === 7, MISSIONS.map(m => m.id).join(', '));
check('2 distinct bosses', MISSIONS.filter(m => m.boss).length === 2);
check('14 upgrades', UPGRADES.length === 14);
check('3 difficulties + endless', DIFFICULTIES.length === 3 && ENDLESS.kind === 'endless');
check('every mission has rings or a boss', MISSIONS.every(m => m.rings > 0 || m.boss));

console.log('== orientation: mouse left banks left ==');
{
  const left = createWorld(MISSIONS[1], DIFFICULTIES[1], 7, []);
  const h0 = headingDeg(left);
  fly(left, 2.5, () => ({ steerX: -1, steerY: 0, fire: false, throttleDelta: 0 }));
  check('steerX -1 => x decreases', left.plane.x < -30, `x=${left.plane.x.toFixed(1)}`);
  check('steerX -1 => bank left (negative)', left.plane.bank < -0.7, `bank=${left.plane.bank.toFixed(2)}`);
  const angDiff = ((headingDeg(left) - h0 + 540) % 360) - 180;
  check('steerX -1 => heading falls (angular)', angDiff < -30, `${h0.toFixed(0)} -> ${headingDeg(left).toFixed(0)} (${angDiff.toFixed(0)}°)`);
  const right = createWorld(MISSIONS[1], DIFFICULTIES[1], 7, []);
  fly(right, 2.5, () => ({ steerX: 1, steerY: 0, fire: false, throttleDelta: 0 }));
  check('steerX +1 => x increases, bank right, heading rises',
    right.plane.x > 30 && right.plane.bank > 0.7 && headingDeg(right) > h0,
    `x=${right.plane.x.toFixed(1)} bank=${right.plane.bank.toFixed(2)} hdg=${headingDeg(right).toFixed(0)}`);
  const up = createWorld(MISSIONS[1], DIFFICULTIES[1], 7, []);
  const y0 = up.plane.y;
  fly(up, 2, () => ({ steerX: 0, steerY: 1, fire: false, throttleDelta: 0 }));
  check('steerY +1 (mouse up) => climbs', up.plane.y > y0 + 12, `y ${y0} -> ${up.plane.y.toFixed(0)}`);
}

console.log('== flight model decisions ==');
{
  const stall = createWorld(MISSIONS[1], DIFFICULTIES[1], 7, []);
  stall.plane.throttle = 0; stall.plane.speedKt = 70;
  fly(stall, 6, () => ({ steerX: 0, steerY: 1, fire: false, throttleDelta: -0.05 }));
  check('slow + nose up => stall sink', stall.plane.vy < -4, `vy=${stall.plane.vy.toFixed(1)} kt=${stall.plane.speedKt.toFixed(0)}`);
  const thirsty = createWorld(MISSIONS[1], DIFFICULTIES[1], 7, []);
  thirsty.plane.throttle = 1;
  thirsty.course.pickups.forEach(pk => pk.taken = true);
  const f0 = thirsty.plane.fuel;
  fly(thirsty, 10, neutral);
  const sipper = createWorld(MISSIONS[1], DIFFICULTIES[1], 7, ['reserve-can', 'long-tank']);
  sipper.plane.throttle = 0.45;
  sipper.course.pickups.forEach(pk => pk.taken = true);
  const f1 = sipper.plane.fuel;
  fly(sipper, 10, neutral);
  check('full throttle burns far more fuel', (f0 - thirsty.plane.fuel) > (f1 - sipper.plane.fuel) * 2.2,
    `full ${(f0 - thirsty.plane.fuel).toFixed(1)} vs cruise+canister ${(f1 - sipper.plane.fuel).toFixed(1)}`);
  const stats = statsWithUpgrades(UPGRADES.map(u => u.id));
  check('all 14 upgrades apply without NaN', Object.values(stats).every(v => typeof v !== 'number' || Number.isFinite(v)));
}

console.log('== landing, crash, bosses ==');
{
  const land = createWorld(MISSIONS[0], DIFFICULTIES[1], 7, []);
  land.ringsHit = 6;
  land.plane.z = land.landing.z0 + 300; land.plane.y = 26; land.plane.x = 2; land.plane.grounded = false;
  land.plane.speedKt = 104; land.plane.throttle = 0.18;
  fly(land, 14, w => ({ steerX: -w.plane.x / 40, steerY: w.plane.y > 8 ? -0.55 : 0, fire: false, throttleDelta: -0.0002 }));
  check('gentle centred touchdown completes mission', land.state === 'complete' && !!land.touchdownGrade,
    `${land.state} "${land.touchdownGrade}"`);
  const crash = createWorld(MISSIONS[2], DIFFICULTIES[1], 7, []);
  crash.plane.x = 150; crash.plane.y = 40; crash.plane.vy = -20;
  fly(crash, 3, neutral);
  check('canyon wall impact crashes', crash.state === 'crashed', crash.state);
  const ace = createWorld(MISSIONS[5], DIFFICULTIES[0], 7, ['twin-guns']);
  fly(ace, 95, w => ({ ...autopilotInput(w), fire: true }));
  check('autopilot + twin guns can down the Kite Ace', ace.state === 'complete' || !ace.ace.alive,
    `state=${ace.state} aceHp=${Math.max(0, Math.round(ace.ace.hp))} hull=${Math.round(ace.plane.hull)}`);
  const fort = createWorld(MISSIONS[6], DIFFICULTIES[1], 7, []);
  check('fortress fields 6 AA turrets', fort.turrets.length === 6);
  const fortBot = createWorld(MISSIONS[6], DIFFICULTIES[0], 7, ['twin-guns', 'flak-plating']);
  fly(fortBot, 170, w => ({ ...autopilotInput(w), fire: true }));
  check('autopilot can silence the fortress and land', fortBot.state === 'complete',
    `state=${fortBot.state} turretsLeft=${fortBot.turrets.filter(t => t.alive).length} hull=${Math.round(fortBot.plane.hull)}`);
  let stormDone = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const w = createWorld(MISSIONS[3], DIFFICULTIES[2], seed, []);
    fly(w, 150, autopilotInput);
    if (w.state === 'complete') stormDone++;
  }
  check('storm mission landable even on Monsoon', stormDone >= 4, `${stormDone}/8 completions`);
  const endless = createWorld(ENDLESS, DIFFICULTIES[1], 7, []);
  fly(endless, 75, autopilotInput);
  check('endless keeps generating course', endless.course.rings.length > 6 && endless.distance > 6000,
    `${(endless.distance / 1000).toFixed(1)} km ringsHit=${endless.ringsHit} state=${endless.state}`);
}

console.log('== determinism ==');
{
  const a = stageShot('cover', 7), b = stageShot('cover', 7);
  const key = w => [w.plane.x, w.plane.y, w.plane.z, w.score, w.ringsHit].map(v => Number(v).toFixed(3)).join('|');
  check('same seed screenshot scene replays identically', key(a) === key(b), key(a));
  const c = stageShot('cover', 8);
  check('different seed gives a different scene', key(a) !== key(c));
}

console.log('== autopilot bot: ring missions per difficulty (seeds 1..12) ==');
for (const diff of DIFFICULTIES) {
  let ringsHit = 0, ringsTotal = 0, completions = 0, runs = 0, hullLeft = 0;
  for (let seed = 1; seed <= 12; seed++) {
    for (const mission of [MISSIONS[0], MISSIONS[1], MISSIONS[2], MISSIONS[4]]) {
      const w = createWorld(mission, diff, seed, []);
      fly(w, 150, autopilotInput);
      runs++; ringsHit += w.ringsHit; ringsTotal += mission.rings;
      if (w.state === 'complete') completions++;
      hullLeft += Math.max(0, w.plane.hull);
    }
  }
  console.log(`  ${diff.name.padEnd(11)} rings ${ringsHit}/${ringsTotal} (${Math.round(100 * ringsHit / ringsTotal)}%)` +
    ` completions ${completions}/${runs} avgHull ${(hullLeft / runs).toFixed(0)}`);
  check(`${diff.name} bot completes at least 40/48`, completions >= 40, `${completions}/${runs}`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
