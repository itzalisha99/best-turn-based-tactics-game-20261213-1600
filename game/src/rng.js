// rng.js — the one seeded random source for TIDEWARDENS.
// Every hit roll, crit and AI tie-break draws from this stream, seeded per run
// (and per screenshot), so a battle can be replayed and a shot is reproducible.
// Nothing in the game calls the platform's unseeded random or reads a clock.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  const next = () => {           // mulberry32: tiny, fast, good enough for dice
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (n) => Math.floor(next() * n),
    range: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    chance: (pct) => next() * 100 < pct,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    shuffle: (arr) => {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
  };
}
