// audio.js — all sound is synthesised in the browser: waves, gulls of static,
// a low bell for the boss, thuds, splashes, lightning cracks and a slow
// two-chord sea organ. No files, no network. M mutes; first click wakes it.

let ctx = null, master = null, muted = false, organTimer = 0;

export function wakeAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    seaLoop();
  } catch { ctx = null; }
}
export const toggleMute = () => { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; };
export const isMuted = () => muted;

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise(dur, vol, filterFreq, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.sin(i * 12.9898) * 43758.5453 % 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master); src.start(t0);
}
function seaLoop() {
  if (!ctx) return;
  const swell = () => {
    if (!muted) { noise(2.8, 0.05, 500); tone(98, 3.2, 'sine', 0.035); tone(147, 3.2, 'sine', 0.022); }
    organTimer = setTimeout(swell, 3400);
  };
  swell();
}

export const sfx = {
  select: () => tone(660, 0.08, 'triangle', 0.12),
  move: () => { noise(0.18, 0.1, 900); tone(220, 0.12, 'sine', 0.06, 180); },
  hit: () => { noise(0.15, 0.25, 1800); tone(160, 0.18, 'square', 0.1, 70); },
  crit: () => { tone(880, 0.2, 'square', 0.12, 440); noise(0.25, 0.3, 2600); },
  miss: () => tone(520, 0.16, 'sine', 0.08, 300),
  heal: () => { tone(523, 0.25, 'sine', 0.12); tone(784, 0.35, 'sine', 0.1, null, 0.12); },
  shield: () => tone(392, 0.3, 'triangle', 0.14, 523),
  lightning: () => { noise(0.3, 0.35, 5200); tone(1400, 0.22, 'sawtooth', 0.06, 200); },
  splash: () => noise(0.5, 0.3, 800),
  bell: () => { tone(196, 1.6, 'sine', 0.3); tone(294, 1.2, 'sine', 0.15); tone(587, 0.8, 'sine', 0.06); },
  flood: () => { noise(1.2, 0.3, 600); tone(73, 1.2, 'sine', 0.2, 55); },
  down: () => tone(330, 0.5, 'triangle', 0.16, 110),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.16, null, i * 0.16)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, 'triangle', 0.16, null, i * 0.2)),
  turn: () => tone(440, 0.09, 'triangle', 0.07),
};
