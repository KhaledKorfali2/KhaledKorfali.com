// Seeds, the shared random-number generator, and flags.
//
// Every program in programs/ carries the same small harness (in Python or C).
// The functions here are the JavaScript twins of that harness: same mixing
// function, same generator, same flag formula. If you change one, change all three.

export const u32 = (x) => ((x % 4294967296) + 4294967296) % 4294967296;
export const hex8 = (x) => (x >>> 0).toString(16).padStart(8, "0");

export function mix(x) {
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) >>> 0;
}

/** xorshift32, seeded from the learner's seed and a per-program salt. */
export class Rng {
  constructor(seed, salt) { this.x = (mix((seed ^ salt) >>> 0) | 1) >>> 0; }
  next() {
    let x = this.x;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this.x = x >>> 0;
    return this.x;
  }
  below(n) { return this.next() % n; }
}

/** The value a program must embed so it can recognise its own correct result. */
export const checkFor = (result) => mix((result ^ 0x5bd1e995) >>> 0);

/** The flag a fixed program prints. */
export const flagFor = (slug, seed, result) =>
  `BP{${slug}_${hex8(mix((((result + 0x9e3779b9) >>> 0) ^ seed) >>> 0))}}`;

/** Write a learner's seed and check value into a program template. */
export function personalize(source, seed, result) {
  const put = (src, name, value) => {
    const re = new RegExp(`(\\b${name}(?: = | ))0x[0-9a-fA-F]{8}`);
    if (!re.test(src)) throw new Error(`template has no ${name} line`);
    return src.replace(re, `$10x${hex8(value)}`);
  };
  return put(put(source, "SEED", seed), "CHECK", checkFor(result));
}

export function newSeed() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] || 1;
}
