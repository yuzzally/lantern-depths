// Deterministic seeded random numbers (mulberry32). The same seed always grows the same
// labyrinth, so a depth can be replayed, screenshotted and play-tested identically.

/** Create a seeded generator: next() in [0,1), int(n), range(a,b), shuffle(list), pick(list). */
export function createRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    int(limit) {
      return Math.floor(next() * limit);
    },
    range(low, high) {
      return low + next() * (high - low);
    },
    shuffle(list) {
      for (let i = list.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        const held = list[i];
        list[i] = list[j];
        list[j] = held;
      }
      return list;
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
  };
}

/** Stable per-tile hash in [0,1): floor stones and hedge tufts look the same every frame. */
export function tileHash(x, y, salt = 0) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
