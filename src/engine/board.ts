/**
 * Papan (rantai kartu) dan aturan penempatan kartu.
 * Modul ini murni: tidak tahu apa-apa soal pemain, hanya soal kartu dan ujung meja.
 */

import { TILE_A, TILE_B, TILE_MASK } from './tiles';

export type Side = 'left' | 'right';
/** 'start' = kartu pembuka pada meja yang masih kosong. */
export type MoveSide = Side | 'start';

export interface Move {
  tile: number;
  side: MoveSide;
}

/** Satu kartu di rantai meja. `left`/`right` = nilai pip yang menghadap kiri/kanan. */
export interface ChainTile {
  id: number;
  left: number;
  right: number;
}

export interface Board {
  chain: ChainTile[];
  /** Ujung kiri meja; null bila meja kosong. */
  leftEnd: number | null;
  /** Ujung kanan meja; null bila meja kosong. */
  rightEnd: number | null;
}

export function emptyBoard(): Board {
  return { chain: [], leftEnd: null, rightEnd: null };
}

export function isBoardEmpty(board: Board): boolean {
  return board.chain.length === 0;
}

/** Sisi-sisi tempat `tile` boleh dimainkan. Bila kedua ujung sama nilainya, cukup 'left'. */
export function sidesFor(board: Board, tile: number): MoveSide[] {
  if (board.leftEnd === null || board.rightEnd === null) return ['start'];
  const mask = TILE_MASK[tile];
  const out: MoveSide[] = [];
  if (mask & (1 << board.leftEnd)) out.push('left');
  if (board.rightEnd !== board.leftEnd && mask & (1 << board.rightEnd)) out.push('right');
  return out;
}

/**
 * Sisi yang boleh dipilih pemain untuk `tile`.
 * Sama dengan `sidesFor`, kecuali bila kedua ujung meja sama nilainya: kedua sisi tetap sah
 * (memasang di kiri atau kanan menghasilkan himpunan ujung yang sama), sehingga pemain
 * bebas memilih sisi.
 */
export function sideChoices(board: Board, tile: number): MoveSide[] {
  const sides = sidesFor(board, tile);
  if (sides.length === 1 && sides[0] === 'left' && board.leftEnd !== null && board.leftEnd === board.rightEnd) {
    return ['left', 'right'];
  }
  return sides;
}

export function canPlace(board: Board, tile: number, side: MoveSide): boolean {
  return sideChoices(board, tile).includes(side);
}

/** Pasang kartu ke meja; melempar Error bila langkah tidak sah. Mengembalikan papan baru. */
export function placeTile(board: Board, tile: number, side: MoveSide): Board {
  const a = TILE_A[tile];
  const b = TILE_B[tile];

  if (side === 'start') {
    if (!isBoardEmpty(board)) throw new Error('Kartu pembuka hanya bisa dipasang di meja kosong');
    return { chain: [{ id: tile, left: a, right: b }], leftEnd: a, rightEnd: b };
  }

  if (isBoardEmpty(board)) throw new Error('Meja masih kosong: langkah pertama harus sisi "start"');
  const end = side === 'left' ? board.leftEnd! : board.rightEnd!;
  if (a !== end && b !== end) {
    throw new Error(`Kartu ${a}-${b} tidak cocok dengan ujung ${end}`);
  }

  if (side === 'left') {
    // pip kanan kartu baru harus sama dengan ujung kiri meja
    const entry: ChainTile = b === end ? { id: tile, left: a, right: b } : { id: tile, left: b, right: a };
    return { chain: [entry, ...board.chain], leftEnd: entry.left, rightEnd: board.rightEnd };
  }
  // pip kiri kartu baru harus sama dengan ujung kanan meja
  const entry: ChainTile = a === end ? { id: tile, left: a, right: b } : { id: tile, left: b, right: a };
  return { chain: [...board.chain, entry], leftEnd: board.leftEnd, rightEnd: entry.right };
}

/** Bitmask nilai ujung meja (0 bila kosong). */
export function endsMask(board: Board): number {
  if (board.leftEnd === null || board.rightEnd === null) return 0;
  return (1 << board.leftEnd) | (1 << board.rightEnd);
}

/** Daftar id kartu yang sudah ada di meja. */
export function playedTiles(board: Board): number[] {
  return board.chain.map((c) => c.id);
}
