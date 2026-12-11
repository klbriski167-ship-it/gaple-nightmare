import { describe, expect, it } from 'vitest';
import {
  advisorAddPass,
  advisorAddPlay,
  advisorAllSizes,
  advisorBelief,
  advisorHand,
  advisorPlaySides,
  advisorSetHand,
  advisorSetSize,
  advisorSetTurn,
  advisorSizes,
  advisorTable,
  advisorUndo,
  emptyAdvisor,
  type AdvisorState,
} from '../src/engine/advisor';
import { checkBelief } from '../src/engine/belief';
import { runNightmareSync } from '../src/engine/nightmare';
import { tileId as T, tileLabel } from '../src/engine/tiles';

const HAND = [T(1, 2), T(2, 5), T(0, 0), T(3, 3), T(4, 6), T(5, 5), T(1, 1)];

/** Meja awal 3 | 0, dua kartu dari pemain yang tidak diketahui, lalu kursi 1 main 6-0. */
function midGame(): AdvisorState {
  let s = advisorSetHand(emptyAdvisor(), HAND);
  s = advisorAddPlay(s, null, T(3, 5), 'start'); // ujung 3 | 5
  s = advisorAddPlay(s, null, T(5, 6), 'right'); // ujung 3 | 6
  s = advisorAddPlay(s, 1, T(6, 0), 'right'); // ujung 3 | 0
  return s;
}

describe('mode advisor: pencatatan manual', () => {
  it('menyusun rantai meja dan ujung meja', () => {
    const table = advisorTable(midGame());
    expect(table.chain.map((c) => tileLabel(c.id))).toEqual(['3-5', '5-6', '0-6']);
    expect(table.leftEnd).toBe(3);
    expect(table.rightEnd).toBe(0);
    expect(table.played).toEqual([T(3, 5), T(5, 6), T(6, 0)]);
  });

  it('mengurangi jumlah kartu pemain yang bermain, bukan pemain tak dikenal', () => {
    const s = midGame();
    expect(advisorSizes(s)).toEqual([6, 7, 7]);
    expect(advisorHand(s)).toEqual([...HAND].sort((a, b) => a - b));
    expect(advisorAllSizes(s)).toEqual([7, 6, 7, 7]);
  });

  it('meneruskan giliran setelah entri', () => {
    let s = midGame();
    expect(s.turn).toBe(2); // setelah kursi 1
    s = advisorAddPass(s, 2);
    expect(s.turn).toBe(3);
    s = advisorSetTurn(s, 0);
    expect(s.turn).toBe(0);
  });

  it('menolak kartu yang tidak cocok, sudah di meja, atau sisi yang salah', () => {
    const s = midGame();
    expect(advisorPlaySides(s, T(1, 2))).toEqual([]);
    expect(() => advisorAddPlay(s, 2, T(1, 2), 'left')).toThrow(/tidak cocok/);
    expect(() => advisorAddPlay(s, 2, T(3, 5), 'left')).toThrow(/sudah ada/);
    expect(() => advisorAddPlay(s, 0, T(3, 4), 'left')).toThrow(/tidak ada di tangan/);
    expect(advisorPlaySides(s, T(3, 4))).toEqual(['left']);
    expect(() => advisorAddPlay(s, 2, T(3, 4), 'right')).toThrow(/sisi/);
    // kartu yang cocok dengan kedua ujung: sisi harus dipilih
    expect(advisorPlaySides(s, T(3, 0))).toEqual(['left', 'right']);
    expect(() => advisorAddPlay(s, 2, T(3, 0))).toThrow(/pilih sisinya/);
    const both = advisorAddPlay(s, 2, T(3, 0), 'left');
    expect(advisorTable(both).leftEnd).toBe(0);
    expect(advisorTable(both).rightEnd).toBe(0);
  });

  it('ujung sama: kedua sisi boleh dipilih saat mencatat langkah', () => {
    const s = advisorAddPlay(midGame(), 2, T(3, 0), 'left'); // ujung 0 | 0
    expect(advisorTable(s).leftEnd).toBe(0);
    expect(advisorTable(s).rightEnd).toBe(0);
    expect(advisorPlaySides(s, T(0, 5))).toEqual(['left', 'right']);
    expect(() => advisorAddPlay(s, 3, T(0, 5))).toThrow(/pilih sisinya/);
    const right = advisorAddPlay(s, 3, T(0, 5), 'right');
    expect(advisorTable(right).leftEnd).toBe(0);
    expect(advisorTable(right).rightEnd).toBe(5);
    const left = advisorAddPlay(s, 3, T(0, 5), 'left');
    expect(advisorTable(left).leftEnd).toBe(5);
    expect(advisorTable(left).rightEnd).toBe(0);
  });

  it('pass oleh pemain hanya sah bila ia tidak bisa main', () => {
    const s = midGame();
    expect(advisorPlaySides(s, T(0, 0))).toEqual(['right']);
    expect(() => advisorAddPass(s, 0)).toThrow(/masih bisa memainkan/);
    expect(() => advisorAddPass(advisorSetSize(s, 1, 0), 1)).toThrow(/tidak punya kartu/);
  });

  it('mencatat inferensi dari pass', () => {
    let s = midGame();
    s = advisorAddPass(s, 2); // pass di ujung 3 | 0
    const table = advisorTable(s);
    expect(table.forbid[2]).toBe((1 << 3) | (1 << 0));
    expect(table.forbid[1]).toBe(0);
    expect(table.passStreak).toBe(1);
    expect(table.lastPass).toBe(2);
  });

  it('mendeteksi meja macet setelah 4 pass', () => {
    // tangan tanpa 3 maupun 0, sehingga kursi 0 memang harus pass
    let s = advisorSetHand(midGame(), [T(1, 2), T(2, 5), T(4, 6), T(5, 5), T(1, 1), T(2, 2), T(4, 4)]);
    s = advisorAddPass(s, 2);
    s = advisorAddPass(s, 3);
    s = advisorAddPass(s, 0);
    expect(advisorTable(s).passStreak).toBe(3);
    s = advisorAddPass(s, 1);
    expect(advisorTable(s).passStreak).toBe(4);
    expect(() => advisorAddPlay(s, 2, T(3, 0), 'left')).toThrow(/macet/);
  });

  it('undo mengembalikan giliran, tangan, dan jumlah kartu', () => {
    const before = midGame();
    const after = advisorAddPlay(before, 0, T(0, 0), 'right');
    expect(advisorHand(after)).not.toContain(T(0, 0));
    expect(after.turn).toBe(1);
    const undone = advisorUndo(after);
    expect(advisorHand(undone)).toEqual(advisorHand(before));
    expect(advisorSizes(undone)).toEqual(advisorSizes(before));
    expect(undone.turn).toBe(before.turn);
    expect(undone.entries).toHaveLength(before.entries.length);
    expect(advisorUndo(emptyAdvisor())).toEqual(emptyAdvisor());
  });

  it('pengaturan tangan dan jumlah kartu menghormati entri sebelumnya', () => {
    let s = advisorAddPlay(midGame(), 0, T(0, 0), 'right');
    // 0-0 sudah ada di meja (saya mainkan sendiri), jadi tidak boleh ada di tangan
    expect(() => advisorSetHand(s, [T(0, 0), T(1, 2)])).toThrow(/sudah ada di meja/);
    expect(() => advisorSetHand(s, [...HAND, T(2, 2)])).toThrow(/Maksimal 7/);
    s = advisorSetHand(s, [T(1, 2), T(2, 5)]);
    expect(advisorHand(s)).toEqual([T(1, 2), T(2, 5)]);
    // undo langkah sendiri mengembalikan tangan seperti sebelum langkah itu
    s = advisorUndo(s);
    expect(advisorHand(s)).toEqual([...HAND].sort((a, b) => a - b));

    let t = midGame();
    t = advisorSetSize(t, 2, 5);
    expect(advisorSizes(t)).toEqual([6, 5, 7]);
    t = advisorAddPlay(t, 2, T(3, 4), 'left');
    expect(advisorSizes(t)).toEqual([6, 4, 7]);
    t = advisorSetSize(t, 2, 3);
    expect(advisorSizes(t)).toEqual([6, 3, 7]);
    expect(() => advisorSetSize(t, 0, 3)).toThrow(/lawan/);
  });
});

describe('mode advisor: rekomendasi', () => {
  it('keyakinan konsisten bila jumlah kartu cocok dengan 28 kartu', () => {
    let s = midGame();
    expect(checkBelief(advisorBelief(s)).ok).toBe(false); // 7 + 6 + 7 + 7 + 3 = 30
    s = advisorSetSize(s, 2, 6);
    s = advisorSetSize(s, 3, 6);
    const report = checkBelief(advisorBelief(s));
    expect(report.ok).toBe(true);
    expect(report.unseen).toBe(18);
  });

  it('memberi rekomendasi langkah legal dan memakai informasi pass', () => {
    let s = midGame();
    s = advisorSetSize(s, 2, 6);
    s = advisorSetSize(s, 3, 6);
    s = advisorAddPass(s, 2); // kursi 2 tidak punya 3 dan 0
    const belief = advisorBelief(s);
    const result = runNightmareSync(belief, { seed: 3, minWorlds: 80, maxWorlds: 80, now: () => 0 });
    expect(result.status).toBe('ok');
    expect(result.best).not.toBeNull();
    const sides = advisorPlaySides(s, result.best!.move.tile);
    expect(sides).toContain(result.best!.move.side);
    expect(result.best!.winRate).toBeGreaterThanOrEqual(0);
    expect(result.best!.winRate).toBeLessThanOrEqual(1);
  });

  it('melapor harus pass bila tidak ada kartu yang cocok', () => {
    let s = advisorSetHand(emptyAdvisor(), [T(1, 2), T(2, 4)]);
    s = advisorAddPlay(s, null, T(3, 5), 'start');
    const result = runNightmareSync(advisorBelief(s), { seed: 3, minWorlds: 20, maxWorlds: 20, now: () => 0 });
    expect(result.status).toBe('no-move');
  });
});
