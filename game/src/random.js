// Ridge Runner II — deterministic randomness.
// Every valley, prop scatter and stage layout comes from a seed, so a leg
// flies the same for every pilot and a screenshot is a stable render.

/** mulberry32: small, fast, seedable PRNG returning [0, 1). */
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic hash of two integer grid coords and a seed, in [0, 1). */
export function hash2(ix, iz, seed) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t) => t * t * (3 - 2 * t);

/** Smooth value noise over the plane, in [0, 1). */
export function valueNoise(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

/** Fractal noise: a few octaves of value noise, in [0, 1). */
export function fbm(x, z, seed, octaves = 4) {
  let sum = 0;
  let amp = 0.55;
  let norm = 0;
  let fx = x;
  let fz = z;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(fx, fz, seed + i * 101);
    norm += amp;
    fx = fx * 2.03 + 17.3;
    fz = fz * 2.03 - 9.1;
    amp *= 0.5;
  }
  return sum / norm;
}

/** A stable seed for one campaign leg, from its sortie and leg numbers. */
export function legSeed(sortieIndex, legIndex) {
  return 7919 * (sortieIndex + 1) + 104729 * (legIndex + 1) + 13;
}
