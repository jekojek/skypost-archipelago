// The seven SkyPost missions plus the endless mail run. Each mission has a
// different goal shape: takeoff, slalom, canyon, storm, night approach,
// an ace duel (boss 1) and an AA fortress over a carrier (boss 2).
import { makeRng, rngRange } from './random.js';

export const MISSIONS = [
  { id: 'dawn-takeoff', name: '1 · Dawn Takeoff', palette: 'dawn', kind: 'rings',
    goal: 'Lift off, thread 6 mail rings over the rice fields, land at Paddy Strip.',
    length: 7200, rings: 6, ringNeed: 4, startOnRunway: true, landAtEnd: 'runway',
    baseHeading: 90, wind: 2, terrain: 'fields', decor: 'village' },
  { id: 'ring-slalom', name: '2 · Island Slalom', palette: 'noon', kind: 'rings',
    goal: 'Slalom 9 rings between the islets. Tight lines pay bonus score.',
    length: 8600, rings: 9, ringNeed: 6, startOnRunway: false, landAtEnd: 'runway',
    baseHeading: 45, wind: 4, terrain: 'islands', decor: 'palms' },
  { id: 'canyon-run', name: '3 · Canyon Post', palette: 'canyon', kind: 'canyon',
    goal: 'Stay low in the gorge: 8 gates, canyon walls on both sides.',
    length: 8400, rings: 8, ringNeed: 5, startOnRunway: false, landAtEnd: 'runway',
    baseHeading: 135, wind: 3, terrain: 'canyon', decor: 'rocks' },
  { id: 'storm-front', name: '4 · Storm Front', palette: 'storm', kind: 'storm',
    goal: 'Ride the gusts through 8 rings. Lightning marks the safe line.',
    length: 8800, rings: 8, ringNeed: 5, startOnRunway: false, landAtEnd: 'runway',
    baseHeading: 200, wind: 16, terrain: 'islands', decor: 'palms' },
  { id: 'night-mail', name: '5 · Night Mail', palette: 'night', kind: 'night',
    goal: 'Follow the lit rings home and land on the lamp-lit runway.',
    length: 8200, rings: 7, ringNeed: 5, startOnRunway: false, landAtEnd: 'runway',
    baseHeading: 270, wind: 5, terrain: 'islands', decor: 'village' },
  { id: 'ace-duel', name: '6 · Boss — The Kite Ace', palette: 'dusk', kind: 'ace',
    goal: 'The red Kite Ace steals mail sacks. Hold left click to fire; bring her down.',
    length: 14000, rings: 4, ringNeed: 0, startOnRunway: false, landAtEnd: null,
    baseHeading: 320, wind: 6, terrain: 'islands', decor: 'palms', boss: 'ace' },
  { id: 'fortress-carrier', name: '7 · Boss — Fortress Carrier', palette: 'carrier', kind: 'fortress',
    goal: 'Silence 6 AA turrets on the fortress carrier, then land on her deck.',
    length: 9800, rings: 3, ringNeed: 0, startOnRunway: false, landAtEnd: 'carrier',
    baseHeading: 10, wind: 7, terrain: 'sea', decor: 'ships', boss: 'fortress' },
];
export const ENDLESS = { id: 'endless', name: 'Endless Mail Run', palette: 'noon', kind: 'endless',
  goal: 'Rings, drones and fuel cans forever. How far does the mail get?',
  length: Infinity, rings: 0, ringNeed: 0, startOnRunway: false, landAtEnd: null,
  baseHeading: 90, wind: 6, terrain: 'islands', decor: 'palms' };

/** Seeded course layout: rings, pickups, island bumps and decor anchors. */
export function buildCourse(mission, seed) {
  const rng = makeRng(seed * 7919 + mission.id.length * 131);
  const rings = [];
  const n = mission.rings || 0;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const z = 1100 + t * (Math.min(mission.length, 9800) - 3600);
    let x = Math.sin(i * 1.7 + seed) * 62 + rngRange(rng, -26, 26);
    let y = 120 + Math.sin(i * 2.3 + seed * 0.5) * 55 + rngRange(rng, -18, 18);
    if (mission.kind === 'canyon') { x = Math.sin(i * 1.9) * 30; y = 78 + (i % 3) * 26; }
    if (mission.kind === 'storm') { x += rngRange(rng, -30, 30); y = 105 + rngRange(rng, -35, 55); }
    rings.push({ x, y, z, r: mission.kind === 'canyon' ? 30 : 26, state: 'open', index: i });
  }
  const pickups = [];
  const span = Math.min(mission.length, 9800);
  for (let z = 1700; z < span - 900; z += 1900) {
    pickups.push({ x: rngRange(rng, -70, 70), y: rngRange(rng, 80, 190), z: z + rngRange(rng, -300, 300),
      kind: pickups.length % 2 === 0 ? 'fuel' : 'repair', taken: false });
  }
  const islands = [];
  if (mission.terrain === 'islands' || mission.terrain === 'fields') {
    for (let z = 300; z < span + 1600; z += 620) {
      islands.push({ x: rngRange(rng, -330, 330), z: z + rngRange(rng, -220, 220),
        r: rngRange(rng, 130, 300), h: rngRange(rng, 16, 52) });
      if (rng() < 0.6) islands.push({ x: rngRange(rng, -380, 380), z: z + 300, r: rngRange(rng, 90, 190), h: rngRange(rng, 10, 34) });
    }
  }
  const decor = [];
  const kinds = { village: ['house', 'windmill', 'house', 'lighthouse'], palms: ['palm', 'palm', 'house', 'lighthouse'],
    rocks: ['rock', 'pine', 'rock'], ships: ['ship', 'lighthouse', 'ship'] }[mission.decor] || ['palm'];
  for (let z = 500; z < span + 1200; z += 430) {
    decor.push({ x: rngRange(rng, -300, 300), z: z + rngRange(rng, -160, 160),
      kind: kinds[Math.floor(rng() * kinds.length)], s: rngRange(rng, 0.8, 1.5) });
  }
  const clouds = [];
  for (let i = 0; i < 46; i++) clouds.push({ x: rngRange(rng, -520, 520), y: rngRange(rng, 230, 400),
    z: rngRange(rng, 0, span + 2000), s: rngRange(rng, 60, 170) });
  return { rings, pickups, islands, decor, clouds };
}

/** Terrain height (metres) at a course point; the sim crashes into this. */
export function terrainHeight(mission, course, x, z) {
  if (mission.terrain === 'canyon') {
    const wall = Math.max(0, Math.abs(x) - 74);
    return Math.min(215, wall * wall * 0.036 + Math.sin(z * 0.004) * 8);
  }
  let h = 0;
  if (mission.terrain === 'fields') h = 4 + Math.sin(x * 0.02) * 2;
  // keep the takeoff and landing corridors clear of island bumps
  const nearStrip = (mission.startOnRunway && z < 900 && Math.abs(x) < 95)
    || (mission.landAtEnd === 'runway' && z > mission.length - 2800 && Math.abs(x) < 95);
  if (nearStrip) return Math.min(h, 3);
  for (const isl of course.islands) {
    const dx = x - isl.x, dz = z - isl.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < isl.r * isl.r) { const t = 1 - Math.sqrt(d2) / isl.r; h = Math.max(h, isl.h * t * t); }
  }
  return h;
}
