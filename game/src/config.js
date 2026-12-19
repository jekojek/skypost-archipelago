// SkyPost Archipelago — tuning constants, difficulty ladder and sky palettes.
// One clear job: numbers the simulation and the renderer both read.
export const WORLD = {
  courseHalfWidth: 175,      // soft lateral wall, metres from course centre
  ceiling: 430,              // soft altitude ceiling, metres
  ringRadius: 26,            // default target-ring radius, metres
  forwardScale: 2.1,         // arcade forward speed multiplier over real m/s
  stallKt: 64,               // below this the nose drops
  maxKt: 222,
  cruiseKt: 148,
};
export const DIFFICULTIES = [
  { id: 'breeze', name: 'Breeze', damage: 0.6, fuelBurn: 0.7, wind: 0.5, scoreMul: 1,
    blurb: 'Gentle air, forgiving hull. Learn the route.' },
  { id: 'trade', name: 'Trade Wind', damage: 1, fuelBurn: 1, wind: 1, scoreMul: 1.5,
    blurb: 'The honest sky. Fuel and damage both matter.' },
  { id: 'monsoon', name: 'Monsoon', damage: 1.45, fuelBurn: 1.25, wind: 1.6, scoreMul: 2.2,
    blurb: 'Hard gusts, thirsty engine, double score.' },
];
// Sky / sea / land palettes per mission mood. Render reads these; sim never does.
export const PALETTES = {
  dawn:  { skyTop: '#2b4a7a', skyMid: '#e88ca0', skyLow: '#ffd9a0', sun: '#fff3c4', sea: '#1d6f8e', seaHi: '#3fa7c4', land: '#4d9e57', landHi: '#8fd07a', sand: '#eed9a4', fog: 'rgba(255,205,160,', night: 0 },
  noon:  { skyTop: '#1f6fd6', skyMid: '#5db2f0', skyLow: '#cfeeff', sun: '#fffbe8', sea: '#0e7fa8', seaHi: '#35c4dd', land: '#3f9e4d', landHi: '#93d977', sand: '#f4e3ac', fog: 'rgba(205,238,255,', night: 0 },
  canyon:{ skyTop: '#3a5a9c', skyMid: '#e8a56b', skyLow: '#ffe3b3', sun: '#fff0c0', sea: '#2a7d8c', seaHi: '#4fb3a9', land: '#b4663a', landHi: '#e09a5a', sand: '#e8c48a', fog: 'rgba(255,220,175,', night: 0 },
  storm: { skyTop: '#232c3d', skyMid: '#46586e', skyLow: '#8fa3b5', sun: '#cfd8e2', sea: '#173f52', seaHi: '#2e6b84', land: '#2f5d43', landHi: '#4d8560', sand: '#b8a888', fog: 'rgba(150,170,190,', night: 0.25 },
  night: { skyTop: '#060b24', skyMid: '#12224d', skyLow: '#2c4470', sun: '#f4f6ff', sea: '#0a2c44', seaHi: '#17557c', land: '#173d2c', landHi: '#245c40', sand: '#5c5a44', fog: 'rgba(30,50,90,', night: 1 },
  dusk:  { skyTop: '#33255e', skyMid: '#b84a6e', skyLow: '#ffb36b', sun: '#ffe9b0', sea: '#27557e', seaHi: '#4a86b8', land: '#3d7a4a', landHi: '#74b96a', sand: '#eecfa0', fog: 'rgba(255,180,140,', night: 0.15 },
  carrier:{ skyTop: '#27548f', skyMid: '#7fb6e8', skyLow: '#ffe0b8', sun: '#fff6d8', sea: '#14607f', seaHi: '#2f9bbd', land: '#4d8a52', landHi: '#86c474', sand: '#eed9a4', fog: 'rgba(220,235,250,', night: 0 },
};
export const CONTROLS_TEXT = [
  'Mouse move — steer and climb / dive',
  'Left click (hold) — fire guns',
  'Mouse wheel — throttle up / down',
  'Arrows / WASD also steer · Space fires · P pauses',
];
