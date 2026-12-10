/**
 * PRNG kecil yang bisa di-seed supaya permainan bisa direproduksi
 * (penting untuk pengujian, benchmark AI, dan fitur "seed" di UI).
 */

export type Rng = () => number;

/** mulberry32: cepat, deterministik, kualitas cukup untuk simulasi Monte Carlo. */
export function mulberry32(seed: number): Rng {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(): number {
  return (Math.random() * 0x100000000) >>> 0;
}

/** Acak urutan larik (in-place) lalu kembalikan lariknya. */
export function shuffle<T>(arr: T[], rng: Rng): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/** Bilangan bulat acak pada rentang [0, n). */
export function randInt(n: number, rng: Rng): number {
  return Math.floor(rng() * n);
}
