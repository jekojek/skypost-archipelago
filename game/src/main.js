// SkyPost Archipelago — game loop and screen flow: title, briefing, flight,
// upgrade draft, results. Mouse steers, left click fires, wheel is throttle.
import { DIFFICULTIES } from './config.js';
import { MISSIONS, ENDLESS } from './missions.js';
import { UPGRADES } from './upgrades.js';
import { createWorld, stepWorld, drainEvents, EV } from './world.js';
import { renderScene } from './render.js';
import { drawHud, drawTitle, drawDraft, drawResult, hitButton, buttons } from './hud.js';
import { createInput, flightInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot, autopilotInput } from './shots.js';
import { makeRng, shuffleSeeded, clamp } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) || 7;
let W = 1280, H = 720;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize); resize();

const input = createInput(canvas);
const audio = createAudio();
const ui = { screen: 'title', difficultyIdx: 1, completed: [], owned: [], draft: [],
  totalScore: 0, missionIdx: 0, endless: false, result: null, paused: false };
let world = null;
let backdrop = createWorld(MISSIONS[1], DIFFICULTIES[1], seed, []);
const fx = { particles: [], shake: 0, flash: 0 };
let runSeed = seed;

function announce(msg) { if (statusEl) statusEl.textContent = msg; }
function burst(x, y, z, colour, n, spread) {
  z += 46; // bursts spawn ahead of the camera plane so they are visible
  for (let i = 0; i < n; i++) {
    fx.particles.push({ x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread,
      z: z + (Math.random() - 0.5) * spread, r: 3 + Math.random() * 6,
      life: 0.7 + Math.random() * 0.7, life0: 1.4, colour });
  }
}
function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === EV.RING) { audio.ring(); burst(ev.x, ev.y, ev.z, '#ffd95e', 26, 44); }
    else if (ev.type === EV.MISS) audio.miss();
    else if (ev.type === EV.FIRE) audio.fire();
    else if (ev.type === EV.HIT) { audio.hit(); burst(ev.x, ev.y, ev.z, '#ffb36b', 7, 20); }
    else if (ev.type === EV.HURT) { audio.hurt(); fx.shake = Math.max(fx.shake, 0.55); }
    else if (ev.type === EV.PICKUP) { audio.pickup(); burst(ev.x, ev.y, ev.z, ev.kind === 'fuel' ? '#ffb36b' : '#57d977', 18, 30); }
    else if (ev.type === EV.BOOM) { audio.boom(); fx.shake = Math.max(fx.shake, 0.7); burst(ev.x, ev.y, ev.z, '#ff8a5e', 46, 60); burst(ev.x, ev.y, ev.z, '#4a4a52', 30, 70); }
    else if (ev.type === EV.TOUCHDOWN) audio.touchdown();
    else if (ev.type === EV.CRASH) { audio.crash(); fx.shake = 1; }
    else if (ev.type === EV.STALL) audio.stall();
    else if (ev.type === EV.THUNDER) { audio.thunder(); fx.flash = 1; }
    else if (ev.type === EV.PHOENIX) { audio.draft(); burst(world.plane.x, world.plane.y, world.plane.z, '#ffb36b', 40, 50); }
    else if (ev.type === EV.COMPLETE) audio.complete();
  }
}
function startMission(mission, endless) {
  ui.endless = !!endless;
  runSeed += 1;
  world = createWorld(mission, DIFFICULTIES[ui.difficultyIdx], runSeed, ui.owned);
  ui.screen = 'briefing'; ui.paused = false;
  fx.particles = []; fx.shake = 0; fx.flash = 0;
  announce(mission.name + '. ' + mission.goal);
}
function missionFinished() {
  const m = world.mission;
  const firstTime = !ui.completed.includes(m.id);
  if (!firstTime) { ui.screen = 'title'; audio.stopEngine(); return; } // no draft/score farming on replays
  ui.totalScore += world.score;
  ui.completed.push(m.id);
  const allDone = MISSIONS.every(mm => ui.completed.includes(mm.id));
  if (allDone && m.id === 'fortress-carrier') {
    ui.screen = 'result';
    ui.result = { title: '🏆 ARCHIPELAGO DELIVERED', colour: '#ffd95e',
      lines: ['Every island got its mail. The Kite Ace is grounded,',
        'the fortress deck is yours, and the SkyPost flag flies.',
        `Final run score ${ui.totalScore.toLocaleString('en-US')} · upgrades fitted ${ui.owned.length}/14`,
        'Keep flying the Endless Mail Run, or start a fresh run.'],
      actions: [{ id: 'to-title', label: 'Back to hangar' }, { id: 'fresh-run', label: 'Fresh run' }] };
    return;
  }
  const remaining = UPGRADES.filter(u => !ui.owned.includes(u.id));
  if (remaining.length === 0) { ui.screen = 'title'; return; }
  ui.draft = shuffleSeeded(makeRng(runSeed * 97 + ui.completed.length), remaining).slice(0, 3);
  ui.screen = 'draft';
  audio.draft();
}
function flightEnded() {
  const m = world.mission;
  const accuracy = world.shotsFired ? Math.round(100 * world.shotsHit / world.shotsFired) : 0;
  if (world.state === 'complete') { missionFinished(); return; }
  ui.screen = 'result';
  const endless = m.kind === 'endless';
  ui.result = { title: endless ? '✉ MAIL RUN OVER' : '💥 SORTIE LOST', colour: '#ffb3ab',
    lines: endless
      ? [`You carried the mail ${(world.distance / 1000).toFixed(1)} km and threaded ${world.ringsHit} rings.`,
         `Score ${world.score.toLocaleString('en-US')} · drones down ${world.kills} · accuracy ${accuracy}%`]
      : [`${m.name} — rings ${world.ringsHit}, score ${world.score.toLocaleString('en-US')}, accuracy ${accuracy}%.`,
         'Your upgrades stay fitted. Check fuel, slow for the landing, try again.'],
    actions: [{ id: 'retry', label: 'Fly it again (R)' }, { id: 'to-title', label: 'Back to hangar' }] };
  audio.stopEngine();
}
function onButton(id) {
  if (!id) return;
  audio.unlock();
  if (id.startsWith('mission:')) {
    const mid = id.slice(8);
    if (mid === 'endless') startMission(ENDLESS, true);
    else { ui.missionIdx = MISSIONS.findIndex(m => m.id === mid); startMission(MISSIONS[ui.missionIdx], false); }
  } else if (id.startsWith('difficulty:')) {
    ui.difficultyIdx = Number(id.slice(11));
  } else if (id.startsWith('draft:')) {
    ui.owned.push(id.slice(6));
    audio.draft();
    ui.screen = 'title';
    announce('Upgrade fitted. Choose the next mission.');
  } else if (id === 'retry') {
    startMission(world.mission, ui.endless); ui.screen = 'fly';
  } else if (id === 'to-title') {
    ui.screen = 'title'; audio.stopEngine();
    backdrop = createWorld(MISSIONS[1], DIFFICULTIES[ui.difficultyIdx], seed + ui.completed.length, []);
  } else if (id === 'fresh-run') {
    ui.completed = []; ui.owned = []; ui.totalScore = 0; ui.screen = 'title';
  } else if (id === 'launch') {
    ui.screen = 'fly';
  } else if (id === 'resume') {
    ui.paused = false;
  }
}
window.addEventListener('keydown', e => {
  if (e.code === 'KeyP' && (ui.screen === 'fly' || ui.paused)) ui.paused = !ui.paused;
  if (e.code === 'KeyR' && world && (ui.screen === 'fly' || ui.screen === 'result')) {
    startMission(world.mission, ui.endless); ui.screen = 'fly'; ui.paused = false;
  }
  if (e.code === 'Escape') { ui.screen = 'title'; ui.paused = false; audio.stopEngine(); }
  if (ui.screen === 'briefing' && (e.code === 'Space' || e.code === 'Enter')) ui.screen = 'fly';
  if (ui.screen === 'draft' && ['Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
    const up = ui.draft[Number(e.code.slice(5)) - 1];
    if (up) onButton('draft:' + up.id);
  }
});

// --- deterministic screenshot mode: stage, render once, hold the frame ---
const shotName = params.get('shot');
if (shotName) {
  world = stageShot(shotName, seed);
  ui.screen = 'fly';
  const drawShot = () => {
    resize();
    renderScene(ctx, W, H, world, fx, 12.5);
    drawHud(ctx, W, H, world, 12.5);
  };
  drawShot();
  window.addEventListener('resize', drawShot);
} else {
  let last = performance.now(), time = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now; time += dt;
    if (input.anyGesture) audio.unlock();
    if (input.clicked) {
      const id = hitButton(input.clicked.x, input.clicked.y);
      input.clicked = null;
      if (ui.screen === 'briefing') { ui.screen = 'fly'; audio.unlock(); }
      else if (id && !(ui.screen === 'fly' && !ui.paused)) onButton(id);
    }
    fx.shake = Math.max(0, fx.shake - dt * 1.7);
    fx.flash = Math.max(0, fx.flash - dt * 3.2);
    for (const pt of fx.particles) { pt.life -= dt; pt.y += 9 * dt; }
    fx.particles = fx.particles.filter(pt => pt.life > 0);

    if (ui.screen === 'title') {
      stepWorld(backdrop, dt, autopilotInput(backdrop));
      drainEvents(backdrop);
      if (backdrop.state !== 'fly' || backdrop.plane.z > 7600) {
        backdrop = createWorld(MISSIONS[ui.completed.length % MISSIONS.length], DIFFICULTIES[ui.difficultyIdx], seed + Math.floor(time), []);
      }
      renderScene(ctx, W, H, backdrop, fx, time);
      drawTitle(ctx, W, H, ui, time);
      audio.stopEngine();
    } else if (ui.screen === 'briefing' || ui.screen === 'draft' || ui.screen === 'result') {
      renderScene(ctx, W, H, world, fx, time);
      drawHud(ctx, W, H, world, time);
      if (ui.screen === 'briefing') {
        buttons.length = 0;
        drawResult(ctx, W, H, { title: world.mission.name, colour: '#ffd95e',
          lines: [world.mission.goal,
            `Difficulty ${DIFFICULTIES[ui.difficultyIdx].name} · upgrades fitted ${ui.owned.length}`,
            'Mouse steers · hold left click to fire · wheel is throttle.',
            'Watch fuel and hull — both turn a sortie into decisions.'],
          actions: [{ id: 'launch', label: 'Take off ✈' }] });
      } else if (ui.screen === 'draft') drawDraft(ctx, W, H, ui);
      else drawResult(ctx, W, H, ui.result);
    } else if (ui.screen === 'fly') {
      if (!ui.paused) {
        const steps = 2;
        for (let i = 0; i < steps; i++) stepWorld(world, dt / steps, flightInput(input));
        handleEvents(drainEvents(world));
        const p = world.plane;
        if (p.throttle > 0.25 && Math.random() < 0.75) {
          fx.particles.push({ x: p.x + (Math.random() < 0.5 ? -13 : 13), y: p.y - 4, z: p.z + 10,
            r: 2.4 + p.throttle * 3, life: 0.55, life0: 0.55,
            colour: p.throttle > 0.96 && world.stats.overdrive ? '#ffb36b' : 'rgba(235,242,248,0.8)' });
        }
        audio.setEngine(p.throttle, p.speedKt, p.grounded);
        if (world.state !== 'fly') flightEnded();
      }
      renderScene(ctx, W, H, world, fx, time);
      drawHud(ctx, W, H, world, time);
      if (ui.paused) {
        audio.stopEngine();
        drawResult(ctx, W, H, { title: '⏸ PAUSED', lines: ['P to resume · R to restart · Esc for the hangar.'],
          actions: [{ id: 'resume', label: 'Resume' }] });
        if (buttons.length && input.firing) { /* click handled next frame via hitButton */ }
      }
    }
  }
  requestAnimationFrame(frame);
}
