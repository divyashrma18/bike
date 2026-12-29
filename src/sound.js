// A V-twin, synthesised: two uneven thumps per cycle (315 and 405 degrees),
// which is what gives a Harley its idle. No audio files needed.
export function createEngineSound() {
  let ctx, out, noise, timer, next = 0, beat = 0, on = false, revs = 0, level = 0;

  function init() {
    ctx = new AudioContext();
    out = ctx.createGain(); out.gain.value = 0;
    const drive = ctx.createWaveShaper();
    drive.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 2.4));
    const comp = ctx.createDynamicsCompressor();
    out.connect(drive).connect(comp).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  function thump(t, weight) {
    const len = 0.17 - revs * 0.07;
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.frequency.setValueAtTime(92 + revs * 55, t);
    o.frequency.exponentialRampToValueAtTime(38 + revs * 22, t + len);
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.85 * weight, t + 0.007);
    og.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(og).connect(out); o.start(t); o.stop(t + len + 0.02);

    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ng = ctx.createGain();
    n.buffer = noise; f.type = 'lowpass'; f.Q.value = 2.5;
    f.frequency.setValueAtTime(650 + revs * 1500, t);
    f.frequency.exponentialRampToValueAtTime(120, t + len);
    ng.gain.setValueAtTime(0.5 * weight, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + len);
    n.connect(f).connect(ng).connect(out);
    n.start(t, Math.random() * 0.25, len + 0.02);
  }

  function schedule() {
    if (next < ctx.currentTime) next = ctx.currentTime + 0.03;
    while (next < ctx.currentTime + 0.12) {
      const cycle = 120 / (780 + revs * 2500); // seconds per two crank turns
      thump(next, beat ? 0.82 : 1);
      next += cycle * (beat ? 405 : 315) / 720;
      beat ^= 1;
    }
  }

  const apply = () => ctx && out.gain.setTargetAtTime(on && !document.hidden ? level : 0, ctx.currentTime, 0.18);
  document.addEventListener('visibilitychange', apply);

  return {
    get on() { return on; },
    async toggle(want = !on) {
      if (!ctx) init();
      await ctx.resume();
      on = want;
      clearInterval(timer);
      if (on) timer = setInterval(schedule, 40);
      else setTimeout(() => { if (!on) clearInterval(timer); }, 600);
      apply();
      return on;
    },
    set(r, l) { revs = r; if (Math.abs(l - level) > 0.01) { level = l; apply(); } },
  };
}
