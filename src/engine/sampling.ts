/**
 * Sampling "dunia" untuk AI Nightmare.
 *
 * Karena seluruh 28 kartu sudah dibagi (tidak ada boneyard), tangan lawan bisa
 * disampel dari kartu yang belum terlihat. Sampling wajib konsisten dengan:
 *  - jumlah kartu tiap pemain (informasi publik), dan
 *  - informasi pass: pemain yang pass saat ujung meja (x, y) pasti tidak punya
 *    kartu yang memuat x maupun y.
 */

import { TILE_MASK } from './tiles';
import { shuffle, type Rng } from './rng';

/**
 * Bagikan kartu `unseen` ke kursi-kursi sesuai `capacities`, menghormati `forbid`.
 * Mengembalikan `hands[seat]` (kosong untuk kursi berkapasitas 0), atau null bila
 * tidak ditemukan pembagian yang konsisten setelah `maxTries` percobaan.
 */
export function sampleDeal(
  unseen: readonly number[],
  capacities: readonly number[],
  forbid: readonly number[],
  rng: Rng,
  maxTries = 40,
): number[][] | null {
  const total = capacities.reduce((a, b) => a + b, 0);
  if (total !== unseen.length) return null;

  const seats = capacities.length;
  const order: number[] = [];
  for (let attempt = 0; attempt < maxTries; attempt++) {
    order.length = 0;
    for (const t of unseen) order.push(t);
    shuffle(order, rng);
    // Urutkan dari kartu dengan pilihan kursi paling sedikit (MRV) agar peluang sukses tinggi.
    const options = (tile: number): number => {
      let n = 0;
      for (let q = 0; q < seats; q++) {
        if (capacities[q] > 0 && (TILE_MASK[tile] & forbid[q]) === 0) n++;
      }
      return n;
    };
    order.sort((x, y) => options(x) - options(y));

    const remaining = capacities.slice();
    const hands: number[][] = capacities.map(() => []);
    let ok = true;
    for (const tile of order) {
      const mask = TILE_MASK[tile];
      let count = 0;
      let chosen = -1;
      for (let q = 0; q < seats; q++) {
        if (remaining[q] > 0 && (mask & forbid[q]) === 0) {
          count++;
          // reservoir sampling: memilih secara merata dari kursi yang memenuhi syarat
          if (rng() * count < 1) chosen = q;
        }
      }
      if (chosen < 0) {
        ok = false;
        break;
      }
      hands[chosen].push(tile);
      remaining[chosen]--;
    }
    if (ok) return hands;
  }
  return null;
}
