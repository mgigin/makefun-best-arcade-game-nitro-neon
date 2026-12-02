// NITRO NEON — tiny WebAudio synth. One job: engine, nitro, impacts, jingles.
// Everything is generated; no audio files, no network.
export function makeAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function blip(freq, dur, type, vol, slideTo) {
    if (muted || !ensure()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol || 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, freq) {
    if (muted || !ensure()) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq || 900;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol || 0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    engine(speedRatio, boosting) {
      if (!ctx || !engineGain) return;
      const target = muted ? 0 : 0.035 + speedRatio * 0.05 + (boosting ? 0.03 : 0);
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(52 + speedRatio * 165 + (boosting ? 55 : 0), ctx.currentTime, 0.06);
    },
    engineOff() { if (engineGain) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1); },
    nearMiss() { blip(880, 0.12, 'sine', 0.16, 1560); },
    overtake() { blip(660, 0.1, 'triangle', 0.14, 990); },
    crash() { noise(0.35, 0.35, 300); blip(120, 0.3, 'sawtooth', 0.2, 40); },
    pickup() { blip(523, 0.09, 'sine', 0.15); setTimeout(() => blip(784, 0.12, 'sine', 0.15), 80); },
    nitro() { noise(0.5, 0.18, 2400); },
    overheat() { blip(220, 0.25, 'square', 0.16, 110); },
    lap() { [523, 659, 784].forEach((f, i) => setTimeout(() => blip(f, 0.14, 'triangle', 0.16), i * 90)); },
    win() { [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => blip(f, 0.22, 'triangle', 0.16), i * 110)); },
    click() { blip(440, 0.06, 'square', 0.1); },
  };
}
