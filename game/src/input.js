// Mouse-first controls: move to steer, hold left click to fire, wheel for
// throttle. Keyboard mirrors everything but is never required.
// Orientation contract: mouse LEFT of centre => steerX negative => bank left.
export function createInput(canvas) {
  const input = { mouseX: 0.5, mouseY: 0.5, firing: false, throttleDelta: 0,
    keys: new Set(), clicked: null, anyGesture: false };
  canvas.addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) / r.width;
    input.mouseY = (e.clientY - r.top) / r.height;
  });
  canvas.addEventListener('pointerdown', e => {
    input.anyGesture = true;
    const r = canvas.getBoundingClientRect();
    input.clicked = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (e.button === 0) input.firing = true;
  });
  window.addEventListener('pointerup', () => { input.firing = false; });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    input.anyGesture = true;
    input.throttleDelta += e.deltaY < 0 ? 0.07 : -0.07; // wheel up = more throttle
  }, { passive: false });
  window.addEventListener('keydown', e => {
    input.anyGesture = true;
    input.keys.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', e => input.keys.delete(e.code));
  return input;
}
/** Fold raw devices into one flight input for the simulation. */
export function flightInput(input) {
  let steerX = (input.mouseX - 0.5) * 2.4;   // mouse left => negative => bank left
  let steerY = (0.5 - input.mouseY) * 2.4;   // mouse up => positive => climb
  const k = input.keys;
  if (k.has('ArrowLeft') || k.has('KeyA')) steerX = -1;
  if (k.has('ArrowRight') || k.has('KeyD')) steerX = 1;
  if (k.has('ArrowUp') || k.has('KeyW')) steerY = 1;
  if (k.has('ArrowDown') || k.has('KeyS')) steerY = -1;
  let throttleDelta = input.throttleDelta;
  input.throttleDelta = 0;
  if (k.has('ShiftLeft') || k.has('ShiftRight')) throttleDelta += 0.012;
  if (k.has('ControlLeft') || k.has('KeyC')) throttleDelta -= 0.012;
  const dead = v => Math.abs(v) < 0.06 ? 0 : Math.max(-1, Math.min(1, v));
  return { steerX: dead(steerX), steerY: dead(steerY),
    fire: input.firing || k.has('Space'), throttleDelta };
}
