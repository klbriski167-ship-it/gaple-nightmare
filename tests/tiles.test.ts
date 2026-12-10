import { describe, expect, it } from 'vitest';
import {
  ALL_TILE_IDS,
  TILE_A,
  TILE_B,
  TILE_COUNT,
  TILE_MASK,
  TILE_PIPS,
  TILES,
  countWithValue,
  doubleOf,
  isDouble,
  maskToValues,
  parseTile,
  sumPips,
  tileHas,
  tileId,
  tileLabel,
  valuesToMask,
} from '../src/engine/tiles';

describe('mesin kartu domino', () => {
  it('memiliki tepat 28 kartu', () => {
    expect(TILE_COUNT).toBe(28);
    expect(TILES).toHaveLength(28);
    expect(ALL_TILE_IDS).toHaveLength(28);
    expect(new Set(ALL_TILE_IDS).size).toBe(28);
  });

  it('memberi id 0..27 tanpa celah', () => {
    expect([...ALL_TILE_IDS].sort((a, b) => a - b)).toEqual(Array.from({ length: 28 }, (_, i) => i));
  });

  it('mencakup semua pasangan 0-0 s.d. 6-6 tepat satu kali', () => {
    const seen = new Set<string>();
    for (const t of TILES) {
      expect(t.a).toBeGreaterThanOrEqual(0);
      expect(t.a).toBeLessThanOrEqual(t.b);
      expect(t.b).toBeLessThanOrEqual(6);
      seen.add(`${t.a}-${t.b}`);
    }
    expect(seen.size).toBe(28);
  });

  it('tabel pencarian konsisten dengan daftar kartu', () => {
    for (const t of TILES) {
      expect(TILE_A[t.id]).toBe(t.a);
      expect(TILE_B[t.id]).toBe(t.b);
      expect(TILE_PIPS[t.id]).toBe(t.a + t.b);
      expect(TILE_MASK[t.id]).toBe((1 << t.a) | (1 << t.b));
    }
  });

  it('setiap nilai muncul di tepat 7 kartu', () => {
    for (let v = 0; v <= 6; v++) {
      expect(ALL_TILE_IDS.filter((id) => tileHas(id, v))).toHaveLength(7);
      expect(countWithValue(ALL_TILE_IDS, v)).toBe(7);
    }
  });

  it('jumlah seluruh pip adalah 168', () => {
    expect(sumPips(ALL_TILE_IDS)).toBe(168);
  });

  it('tileId tidak bergantung urutan', () => {
    for (let a = 0; a <= 6; a++) {
      for (let b = 0; b <= 6; b++) expect(tileId(a, b)).toBe(tileId(b, a));
    }
    expect(tileId(0, 0)).toBe(0);
    expect(tileId(6, 6)).toBe(27);
  });

  it('kartu kembar', () => {
    for (let v = 0; v <= 6; v++) {
      const id = doubleOf(v);
      expect(isDouble(id)).toBe(true);
      expect(tileLabel(id)).toBe(`${v}-${v}`);
    }
    expect(ALL_TILE_IDS.filter(isDouble)).toHaveLength(7);
  });

  it('parseTile menerima format yang umum', () => {
    expect(parseTile('3-5')).toBe(tileId(3, 5));
    expect(parseTile('5-3')).toBe(tileId(3, 5));
    expect(parseTile('35')).toBe(tileId(3, 5));
    expect(parseTile(' 6:6 ')).toBe(tileId(6, 6));
    expect(parseTile('7-1')).toBeNull();
    expect(parseTile('abc')).toBeNull();
  });

  it('konversi mask <-> nilai', () => {
    expect(maskToValues(valuesToMask([1, 4, 6]))).toEqual([1, 4, 6]);
    expect(maskToValues(0)).toEqual([]);
  });
});
