import { describe, expect, it } from 'vitest';
import { canPlace, emptyBoard, endsMask, placeTile, sideChoices, sidesFor } from '../src/engine/board';
import { tileId } from '../src/engine/tiles';

const T = tileId;

describe('papan / rantai kartu', () => {
  it('kartu pembuka menghasilkan dua ujung', () => {
    const board = placeTile(emptyBoard(), T(3, 5), 'start');
    expect(board.leftEnd).toBe(3);
    expect(board.rightEnd).toBe(5);
    expect(board.chain).toEqual([{ id: T(3, 5), left: 3, right: 5 }]);
  });

  it('kartu di kiri dan kanan diputar dengan benar', () => {
    let board = placeTile(emptyBoard(), T(3, 5), 'start');
    board = placeTile(board, T(5, 1), 'right'); // pip kiri 5 cocok dengan ujung kanan 5
    expect(board.chain[1]).toEqual({ id: T(5, 1), left: 5, right: 1 });
    expect(board.rightEnd).toBe(1);

    board = placeTile(board, T(0, 3), 'left'); // pip kanan 3 cocok dengan ujung kiri 3
    expect(board.chain[0]).toEqual({ id: T(0, 3), left: 0, right: 3 });
    expect(board.leftEnd).toBe(0);
    expect(board.rightEnd).toBe(1);
    expect(board.chain.map((c) => c.id)).toEqual([T(0, 3), T(3, 5), T(5, 1)]);
  });

  it('menolak kartu yang tidak cocok', () => {
    const board = placeTile(emptyBoard(), T(3, 5), 'start');
    expect(() => placeTile(board, T(1, 2), 'left')).toThrow();
    expect(() => placeTile(board, T(1, 2), 'right')).toThrow();
    expect(canPlace(board, T(1, 2), 'left')).toBe(false);
    expect(canPlace(board, T(3, 6), 'left')).toBe(true);
  });

  it('menolak kartu pembuka di meja yang tidak kosong', () => {
    const board = placeTile(emptyBoard(), T(3, 5), 'start');
    expect(() => placeTile(board, T(3, 5), 'start')).toThrow();
  });

  it('sisi yang tersedia', () => {
    const board = placeTile(emptyBoard(), T(3, 5), 'start');
    expect(sidesFor(board, T(3, 1))).toEqual(['left']);
    expect(sidesFor(board, T(5, 1))).toEqual(['right']);
    expect(sidesFor(board, T(3, 5))).toEqual(['left', 'right']);
    expect(sidesFor(board, T(0, 1))).toEqual([]);
    expect(sidesFor(emptyBoard(), T(0, 1))).toEqual(['start']);
  });

  it('domino rantai: kartu hanya boleh di ujung, tidak bisa disisipkan di tengah', () => {
    let board = placeTile(emptyBoard(), T(3, 5), 'start');
    board = placeTile(board, T(5, 1), 'right');
    board = placeTile(board, T(0, 3), 'left');
    const before = board.chain.map((c) => ({ ...c }));

    // 3-4 cocok dengan kartu di tengah (0-3 dan 3-5), tetapi tidak dengan ujung meja (0 dan 1).
    expect(sidesFor(board, T(3, 4))).toEqual([]);
    expect(canPlace(board, T(3, 4), 'left')).toBe(false);
    expect(canPlace(board, T(3, 4), 'right')).toBe(false);
    expect(() => placeTile(board, T(3, 4), 'left')).toThrow();
    expect(() => placeTile(board, T(3, 4), 'right')).toThrow();

    // Kartu baru hanya menambah rantai di ujung; urutan kartu lama tidak berubah.
    board = placeTile(board, T(1, 6), 'right');
    expect(board.chain).toHaveLength(before.length + 1);
    expect(board.chain.slice(0, before.length)).toEqual(before);
    board = placeTile(board, T(0, 2), 'left');
    expect(board.chain).toHaveLength(before.length + 2);
    expect(board.chain.slice(1, before.length + 1)).toEqual(before);
  });

  it('ujung sama: pemain boleh memilih kiri atau kanan', () => {
    const board = placeTile(emptyBoard(), T(4, 4), 'start'); // ujung 4 | 4
    expect(sidesFor(board, T(4, 6))).toEqual(['left']); // sisi kanonik untuk mesin
    expect(sideChoices(board, T(4, 6))).toEqual(['left', 'right']); // pilihan pemain
    expect(canPlace(board, T(4, 6), 'right')).toBe(true);
    expect(sideChoices(board, T(1, 6))).toEqual([]);

    const left = placeTile(board, T(4, 6), 'left');
    const right = placeTile(board, T(4, 6), 'right');
    expect(left.leftEnd).toBe(6);
    expect(left.rightEnd).toBe(4);
    expect(right.leftEnd).toBe(4);
    expect(right.rightEnd).toBe(6);
    expect(right.chain.map((c) => c.id)).toEqual([T(4, 4), T(4, 6)]);
    expect(left.chain.map((c) => c.id)).toEqual([T(4, 6), T(4, 4)]);
  });

  it('ujung yang sama hanya menawarkan satu sisi', () => {
    let board = placeTile(emptyBoard(), T(3, 3), 'start');
    board = placeTile(board, T(3, 4), 'left');
    expect(board.leftEnd).toBe(4);
    board = placeTile(board, T(4, 4), 'left');
    expect(board.leftEnd).toBe(4);
    expect(board.rightEnd).toBe(3);
    expect(sidesFor(board, T(3, 6))).toEqual(['right']);
    expect(endsMask(board)).toBe((1 << 3) | (1 << 4));
  });
});
