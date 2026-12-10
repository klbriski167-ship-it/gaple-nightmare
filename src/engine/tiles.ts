/**
 * Mesin kartu domino: 28 kartu (0-0 s.d. 6-6).
 *
 * Setiap kartu diberi id berurutan 0..27, sehingga kartu bisa dipakai langsung
 * sebagai indeks larik/typed array di seluruh engine. Urutannya mengikuti
 * pasangan (a, b) dengan 0 <= a <= b <= 6: 0-0, 0-1, ..., 0-6, 1-1, ..., 6-6.
 * Lihat `tileId()` untuk rumusnya.
 */

export type TileId = number;

export const MAX_PIP = 6;
export const TILE_COUNT = 28;

export interface Tile {
  readonly id: TileId;
  /** Nilai pip terkecil. */
  readonly a: number;
  /** Nilai pip terbesar. */
  readonly b: number;
}

/** Tabel pencarian: nilai pip kecil per id. */
export const TILE_A = new Uint8Array(TILE_COUNT);
/** Tabel pencarian: nilai pip besar per id. */
export const TILE_B = new Uint8Array(TILE_COUNT);
/** Tabel pencarian: jumlah pip per id. */
export const TILE_PIPS = new Uint8Array(TILE_COUNT);
/**
 * Tabel pencarian: bitmask nilai yang dimiliki kartu.
 * Contoh: kartu 3-5 -> (1 << 3) | (1 << 5).
 * Dipakai untuk cek kecocokan ujung meja dan inferensi kartu lawan.
 */
export const TILE_MASK = new Uint8Array(TILE_COUNT);

/**
 * Id kartu dari dua nilai pip (urutan bebas).
 * Rumus: `a * 7 + b - a * (a + 1) / 2` dengan a <= b — menghasilkan 0..27 tanpa celah.
 */
export function tileId(a: number, b: number): TileId {
  const lo = a <= b ? a : b;
  const hi = a <= b ? b : a;
  return lo * 7 + hi - (lo * (lo + 1)) / 2;
}

export const TILES: readonly Tile[] = (() => {
  const tiles: Tile[] = [];
  for (let a = 0; a <= MAX_PIP; a++) {
    for (let b = a; b <= MAX_PIP; b++) {
      const id = tileId(a, b);
      TILE_A[id] = a;
      TILE_B[id] = b;
      TILE_PIPS[id] = a + b;
      TILE_MASK[id] = (1 << a) | (1 << b);
      tiles.push({ id, a, b });
    }
  }
  return Object.freeze(tiles);
})();

/** Semua id kartu (0..27). */
export const ALL_TILE_IDS: readonly TileId[] = Object.freeze(TILES.map((t) => t.id));

/** Jumlah pip kartu. */
export function pipsOf(id: TileId): number {
  return TILE_PIPS[id];
}

/** Kartu kembar (mis. 4-4)? */
export function isDouble(id: TileId): boolean {
  return TILE_A[id] === TILE_B[id];
}

/** Apakah kartu memiliki nilai pip `v`? */
export function tileHas(id: TileId, v: number): boolean {
  return (TILE_MASK[id] & (1 << v)) !== 0;
}

/** Id kartu kembar untuk nilai `v`. */
export function doubleOf(v: number): TileId {
  return tileId(v, v);
}

/** Label teks, mis. "3-5". */
export function tileLabel(id: TileId): string {
  return `${TILE_A[id]}-${TILE_B[id]}`;
}

/** Ubah label seperti "3-5" atau "35" menjadi id kartu; null bila tidak valid. */
export function parseTile(text: string): TileId | null {
  const cleaned = text.trim();
  const match = /^([0-6])\s*[-|:]\s*([0-6])$/.exec(cleaned) ?? /^([0-6])([0-6])$/.exec(cleaned);
  if (!match) return null;
  return tileId(Number(match[1]), Number(match[2]));
}

/** Jumlah kartu yang masih memuat nilai `v` dari daftar kartu. */
export function countWithValue(tiles: readonly TileId[], v: number): number {
  const bit = 1 << v;
  let n = 0;
  for (const t of tiles) if (TILE_MASK[t] & bit) n++;
  return n;
}

/** Jumlah pip seluruh kartu. */
export function sumPips(tiles: readonly TileId[]): number {
  let s = 0;
  for (const t of tiles) s += TILE_PIPS[t];
  return s;
}

/** Daftar nilai (0..6) yang ada pada bitmask. */
export function maskToValues(mask: number): number[] {
  const out: number[] = [];
  for (let v = 0; v <= MAX_PIP; v++) if (mask & (1 << v)) out.push(v);
  return out;
}

/** Bitmask dari kumpulan nilai. */
export function valuesToMask(values: Iterable<number>): number {
  let m = 0;
  for (const v of values) m |= 1 << v;
  return m;
}
