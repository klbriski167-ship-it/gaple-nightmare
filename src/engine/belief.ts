/**
 * "Kepercayaan" (belief state): apa yang diketahui seorang pemain tentang meja.
 *
 * Ini adalah masukan untuk AI Nightmare dan Mode Advisor. Dari sudut pandang pemain:
 * tangan sendiri diketahui, tangan lawan tidak diketahui — yang diketahui hanya
 * jumlah kartunya, kartu yang sudah keluar, dan informasi dari pass.
 */

import { ALL_TILE_IDS, TILE_MASK } from './tiles';
import { sidesFor, type Move } from './board';
import type { RuleOptions } from './scoring';
import { forbidMasks, type RoundState } from './round';

export interface BeliefState {
  /** Kursi pemilik tangan (yang akan diberi rekomendasi). */
  seat: number;
  /** Kartu di tangan pemilik. */
  hand: number[];
  /** Jumlah kartu tiap kursi (sizes[seat] = hand.length). */
  sizes: number[];
  /** Ujung kiri meja; -1 bila kosong. */
  left: number;
  /** Ujung kanan meja; -1 bila kosong. */
  right: number;
  /** Kartu yang sudah ada di meja. */
  played: number[];
  /** Bitmask nilai yang diketahui tidak dimiliki tiap kursi (dari pass). */
  forbid: number[];
  /** Kartu yang wajib dibuka; -1 bila bebas. */
  forcedOpening: number;
  rules: RuleOptions;
}

/** Keyakinan pemain `seat` pada ronde yang sedang berjalan. */
export function beliefFromRound(round: RoundState, seat: number): BeliefState {
  return {
    seat,
    hand: [...round.hands[seat]],
    sizes: round.hands.map((h) => h.length),
    left: round.leftEnd ?? -1,
    right: round.rightEnd ?? -1,
    played: round.chain.map((c) => c.id),
    forbid: forbidMasks(round.passLog),
    forcedOpening: round.forcedOpening ?? -1,
    rules: round.rules,
  };
}

/** Kartu yang belum terlihat: bukan di tangan sendiri dan belum dimainkan. */
export function unseenTiles(belief: BeliefState): number[] {
  const known = new Set<number>(belief.hand);
  for (const t of belief.played) known.add(t);
  return ALL_TILE_IDS.filter((t) => !known.has(t));
}

/** Langkah legal untuk pemilik tangan (tidak mengecek giliran). */
export function beliefMoves(belief: BeliefState): Move[] {
  const { hand, left, right } = belief;
  if (left < 0) {
    if (belief.forcedOpening >= 0 && hand.includes(belief.forcedOpening)) {
      return [{ tile: belief.forcedOpening, side: 'start' }];
    }
    return hand.map((tile) => ({ tile, side: 'start' as const }));
  }
  const board = { chain: [], leftEnd: left, rightEnd: right };
  const moves: Move[] = [];
  for (const tile of hand) {
    for (const side of sidesFor(board, tile)) moves.push({ tile, side });
  }
  return moves;
}

export interface ConsistencyReport {
  ok: boolean;
  /** Jumlah kartu yang belum terlihat. */
  unseen: number;
  /** Jumlah kartu lawan menurut sizes. */
  expected: number;
  problems: string[];
}

/** Cek apakah jumlah kartu konsisten dengan 28 kartu. */
export function checkBelief(belief: BeliefState): ConsistencyReport {
  const problems: string[] = [];
  const unseen = unseenTiles(belief);
  const expected = belief.sizes.reduce((a, b) => a + b, 0) - belief.hand.length;
  if (belief.sizes[belief.seat] !== belief.hand.length) {
    problems.push('Jumlah kartu di tangan tidak cocok dengan sizes.');
  }
  if (belief.hand.some((t) => belief.played.includes(t))) {
    problems.push('Ada kartu yang sekaligus ada di tangan dan di meja.');
  }
  if (expected !== unseen.length) {
    problems.push(`Jumlah kartu lawan (${expected}) tidak sama dengan kartu yang belum terlihat (${unseen.length}).`);
  }
  for (let s = 0; s < belief.sizes.length; s++) {
    if (s !== belief.seat && belief.sizes[s] < 0) problems.push(`Jumlah kartu kursi ${s} negatif.`);
  }
  return { ok: problems.length === 0, unseen: unseen.length, expected, problems };
}

/** Bitmask nilai yang masih mungkin dipegang pemain `seat` (selain forbid). */
export function possibleMask(belief: BeliefState, seat: number): number {
  let mask = 0;
  for (const t of unseenTiles(belief)) {
    if ((TILE_MASK[t] & belief.forbid[seat]) === 0) mask |= TILE_MASK[t];
  }
  return mask;
}
