// Fourteen draftable upgrades. After each mission the pilot picks 1 of 3;
// pairs name their synergy so a build, not a pile, forms over the run.
export const UPGRADES = [
  { id: 'long-tank', icon: '⛽', name: 'Long Tank', desc: '+45% fuel capacity. Pairs with Overdrive.',
    apply: s => { s.fuelCap *= 1.45; } },
  { id: 'reinforced', icon: '🛡', name: 'Reinforced Hull', desc: '+40 max hull and repair 40 now.',
    apply: s => { s.hullCap += 40; } },
  { id: 'twin-guns', icon: '✦', name: 'Twin Guns', desc: 'Double fire rate, hotter tracers. Boss-melter.',
    apply: s => { s.fireRate *= 2; s.gunDamage *= 1.25; } },
  { id: 'turbo-prop', icon: '🌀', name: 'Turbo Prop', desc: '+16% top speed and snappier throttle.',
    apply: s => { s.topSpeed *= 1.16; s.accel *= 1.5; } },
  { id: 'feather-wings', icon: '🪶', name: 'Feather Wings', desc: '+28% turn & climb, stall 10 kt slower.',
    apply: s => { s.turn *= 1.28; s.climb *= 1.28; s.stallKt -= 10; } },
  { id: 'gyro', icon: '🧭', name: 'Gyro Compass', desc: 'Wind pushes you 65% less. Storm insurance.',
    apply: s => { s.windResist = Math.min(0.85, s.windResist + 0.65); } },
  { id: 'magnet-mail', icon: '🧲', name: 'Magnet Mail', desc: 'Rings count from 40% wider. Slalom friend.',
    apply: s => { s.ringRadiusMul *= 1.4; } },
  { id: 'repair-kit', icon: '🧰', name: 'Repair Kit', desc: 'Hull slowly mends in flight, +2/s.',
    apply: s => { s.regen += 2; } },
  { id: 'reserve-can', icon: '🛢', name: 'Reserve Canister', desc: 'Engine sips: fuel burn −32%.',
    apply: s => { s.fuelBurnMul *= 0.68; } },
  { id: 'flak-plating', icon: '🧱', name: 'Flak Plating', desc: 'All damage taken −38%. Pairs with Twin Guns.',
    apply: s => { s.damageMul *= 0.62; } },
  { id: 'overdrive', icon: '🔥', name: 'Overdrive', desc: 'Full throttle: +34 kt, burns double fuel.',
    apply: s => { s.overdrive = true; } },
  { id: 'lanterns', icon: '🏮', name: 'Sky Lanterns', desc: '+30% score; rings and pickups glow brighter.',
    apply: s => { s.scoreMul *= 1.3; s.glow = true; } },
  { id: 'cargo-racks', icon: '📬', name: 'Cargo Racks', desc: 'Ring deliveries pay +60% score and +fuel.',
    apply: s => { s.ringScoreMul *= 1.6; s.ringFuel += 3; } },
  { id: 'phoenix', icon: '🐦', name: 'Phoenix Feather', desc: 'Survive one fatal crash at 45 hull. Once.',
    apply: s => { s.phoenix += 1; } },
];
export function baseStats() {
  return { fuelCap: 100, hullCap: 100, fireRate: 7, gunDamage: 9, topSpeed: 222,
    accel: 26, turn: 1, climb: 1, stallKt: 64, windResist: 0, ringRadiusMul: 1,
    regen: 0, fuelBurnMul: 1, damageMul: 1, overdrive: false, scoreMul: 1,
    glow: false, ringScoreMul: 1, ringFuel: 0, phoenix: 0 };
}
export function statsWithUpgrades(ownedIds) {
  const stats = baseStats();
  for (const id of ownedIds) {
    const up = UPGRADES.find(u => u.id === id);
    if (up) up.apply(stats);
  }
  return stats;
}
