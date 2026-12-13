// SECOND LESSON — synthesized WebAudio SFX. No assets, no network.
// One oscillator voice per cue; pitch/colour differs per damage type so a
// rotation is audible: pierce ticks, fire whooshes, frost rings, shock buzzes.
let ctx = null, muted = false;
export const isMuted = () => muted;
export function toggleMute() { muted = !muted; return muted; }
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, gain = 0.08, delay = 0) {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime + delay, len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buf;
  const g = c.createGain(); g.gain.value = gain;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
  src.connect(f).connect(g).connect(c.destination); src.start(t);
}
export const sfx = {
  select: () => tone(660, 0.06, 'triangle', 0.06),
  move: () => { tone(220, 0.09, 'triangle', 0.05, 330); noise(0.06, 0.03); },
  pierce: () => { tone(1400, 0.1, 'square', 0.06, 500); noise(0.05, 0.05); },
  fire: () => { noise(0.28, 0.12); tone(180, 0.25, 'sawtooth', 0.05, 60); },
  frost: () => { tone(1560, 0.22, 'sine', 0.09, 2090); tone(2340, 0.18, 'sine', 0.05, null, 0.05); },
  shock: () => { tone(90, 0.16, 'square', 0.09, 1400); noise(0.1, 0.06); },
  miss: () => tone(500, 0.14, 'sine', 0.06, 240),
  heal: () => { tone(523, 0.16, 'sine', 0.08); tone(784, 0.2, 'sine', 0.08, null, 0.1); },
  shield: () => tone(392, 0.18, 'triangle', 0.09, 523),
  adapt: () => { tone(880, 0.12, 'triangle', 0.09); tone(1174, 0.16, 'triangle', 0.09, null, 0.09); },
  death: () => tone(320, 0.4, 'sawtooth', 0.08, 55),
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, 'triangle', 0.1, null, i * 0.14)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.32, 'triangle', 0.1, null, i * 0.16)),
  draft: () => { tone(784, 0.14, 'triangle', 0.09); tone(1046, 0.2, 'triangle', 0.09, null, 0.1); },
};
export function sfxForEvent(ev) {
  if (ev.kind === 'hit' || ev.kind === 'counter') sfx[ev.type]?.();
  else if (ev.kind === 'miss') sfx.miss();
  else if (ev.kind === 'heal') sfx.heal();
  else if (ev.kind === 'shield') sfx.shield();
  else if (ev.kind === 'adapt') sfx.adapt();
  else if (ev.kind === 'death') sfx.death();
  else if (ev.kind === 'move') sfx.move();
}
