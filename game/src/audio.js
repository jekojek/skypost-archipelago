// Procedural WebAudio: engine hum tied to throttle, ring chimes, gunfire,
// flak, thunder and a little mail-route melody. No audio files, all offline.
export function createAudio() {
  let ctx = null, engine = null, engineGain = null, master = null;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
      engine = ctx.createOscillator(); engine.type = 'sawtooth'; engine.frequency.value = 62;
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engine.connect(filter); filter.connect(engineGain); engineGain.connect(master);
      engine.start();
      return true;
    } catch { return false; }
  }
  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.2, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(master); o.start(); o.stop(ctx.currentTime + dur);
  }
  function noise(dur, vol, low) {
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low || 900;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(master); src.start();
  }
  return {
    unlock() { ensure(); },
    setEngine(throttle, speedKt, grounded) {
      if (!ctx || !engine) return;
      engine.frequency.value = 48 + throttle * 74 + speedKt * 0.06;
      engineGain.gain.value = grounded && throttle < 0.03 ? 0.015 : 0.035 + throttle * 0.075;
    },
    stopEngine() { if (engineGain) engineGain.gain.value = 0; },
    ring() { tone(880, 0.16, 'sine', 0.22); setTimeout(() => tone(1318, 0.22, 'sine', 0.2), 70); },
    miss() { tone(220, 0.25, 'triangle', 0.16, 160); },
    fire() { noise(0.07, 0.16, 2400); },
    hit() { noise(0.1, 0.2, 1200); tone(180, 0.1, 'square', 0.08, 90); },
    hurt() { noise(0.22, 0.34, 700); tone(110, 0.3, 'sawtooth', 0.16, 60); },
    pickup() { tone(660, 0.12, 'sine', 0.2); setTimeout(() => tone(990, 0.18, 'sine', 0.2), 80); },
    boom() { noise(0.8, 0.55, 320); tone(70, 0.8, 'sine', 0.4, 34); },
    touchdown() { noise(0.18, 0.2, 500); tone(392, 0.3, 'triangle', 0.18); },
    crash() { noise(1.1, 0.6, 260); tone(58, 1.1, 'sine', 0.45, 28); },
    stall() { tone(740, 0.14, 'square', 0.07); setTimeout(() => tone(740, 0.14, 'square', 0.07), 190); },
    thunder() { noise(1.4, 0.3, 180); },
    complete() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.34, 'triangle', 0.22), i * 130)); },
    draft() { tone(784, 0.2, 'sine', 0.2); setTimeout(() => tone(1174, 0.3, 'sine', 0.2), 110); },
  };
}
