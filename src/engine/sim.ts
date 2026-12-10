/**
 * Simulator cepat yang bisa dimutasi untuk simulasi Monte Carlo (rollout).
 *
 * Berbeda dari `RoundState` yang immutable dan ramah UI, `SimState` dirancang
 * untuk millions of langkah per detik: kartu disimpan sebagai id integer,
 * langkah dikodekan sebagai satu angka, dan tidak ada alokasi objek per langkah
 * selain larik kecil.
 */

import { TILE_A, TILE_B, TILE_MASK, TILE_COUNT, MAX_PIP } from './tiles';
import type { MoveSide } from './board';
import type { BeliefState } from './belief';

export interface SimState {
  /** Kartu yang diketahui per kursi. Untuk tangan lawan yang belum disampel, lariknya kosong. */
  hands: number[][];
  /** Jumlah kartu sebenarnya per kursi (informasi publik). */
  sizes: number[];
  /** Ujung kiri meja; -1 bila kosong. */
  left: number;
  /** Ujung kanan meja; -1 bila kosong. */
  right: number;
  turn: number;
  passStreak: number;
  /** Bitmask nilai yang diketahui tidak dimiliki tiap kursi. */
  forbid: number[];
  /** Jumlah kartu yang masih dipegang (semua pemain) yang memuat nilai v. */
  valueCount: number[];
  /** Total kartu yang masih dipegang semua pemain. */
  held: number;
  /** Kartu yang wajib dibuka; -1 bila bebas. */
  forcedOpening: number;
}

export const SIDE_LEFT = 0;
export const SIDE_RIGHT = 1;
export const SIDE_START = 2;

export function sideToCode(side: MoveSide): number {
  return side === 'left' ? SIDE_LEFT : side === 'right' ? SIDE_RIGHT : SIDE_START;
}

export function codeToSide(code: number): MoveSide {
  return code === SIDE_LEFT ? 'left' : code === SIDE_RIGHT ? 'right' : 'start';
}

export function encodeMove(tile: number, side: MoveSide): number {
  return tile * 3 + sideToCode(side);
}

export function decodeMove(code: number): { tile: number; side: MoveSide } {
  return { tile: (code / 3) | 0, side: codeToSide(code % 3) };
}

/** Simulasi publik: hanya tangan pemilik yang diketahui. */
export function createPublicSim(belief: BeliefState): SimState {
  const hands: number[][] = [[], [], [], []];
  hands[belief.seat] = [...belief.hand];
  return createSim(hands, belief.sizes, belief);
}

/**
 * Simulasi dunia: semua tangan diketahui.
 * `deal` berisi tangan hasil sampling untuk lawan (kosong untuk kursi pemilik),
 * tangan pemilik diisi dari keyakinan.
 */
export function createWorldSim(belief: BeliefState, deal: number[][]): SimState {
  const hands = deal.map((h) => h.slice());
  hands[belief.seat] = belief.hand.slice();
  return createSim(hands, belief.sizes, belief);
}

function createSim(hands: number[][], sizes: number[], belief: BeliefState): SimState {
  // Setiap nilai v ada di tepat 7 kartu (v-0 s.d. v-6).
  const valueCount = new Array<number>(MAX_PIP + 1).fill(MAX_PIP + 1);
  for (const t of belief.played) {
    const a = TILE_A[t];
    const b = TILE_B[t];
    valueCount[a]--;
    if (b !== a) valueCount[b]--;
  }
  return {
    hands,
    sizes: [...sizes],
    left: belief.left,
    right: belief.right,
    turn: belief.seat,
    passStreak: 0,
    forbid: [...belief.forbid],
    valueCount,
    held: TILE_COUNT - belief.played.length,
    forcedOpening: belief.forcedOpening,
  };
}

export function cloneSim(s: SimState): SimState {
  return {
    hands: [s.hands[0].slice(), s.hands[1].slice(), s.hands[2].slice(), s.hands[3].slice()],
    sizes: s.sizes.slice(),
    left: s.left,
    right: s.right,
    turn: s.turn,
    passStreak: s.passStreak,
    forbid: s.forbid.slice(),
    valueCount: s.valueCount.slice(),
    held: s.held,
    forcedOpening: s.forcedOpening,
  };
}

/** Kode langkah legal untuk pemain yang sedang giliran. */
export function simMoveCodes(s: SimState): number[] {
  const hand = s.hands[s.turn];
  const out: number[] = [];
  if (s.left < 0) {
    if (s.forcedOpening >= 0 && hand.includes(s.forcedOpening)) {
      return [s.forcedOpening * 3 + SIDE_START];
    }
    for (let i = 0; i < hand.length; i++) out.push(hand[i] * 3 + SIDE_START);
    return out;
  }
  const lb = 1 << s.left;
  const rb = 1 << s.right;
  const both = s.left === s.right;
  for (let i = 0; i < hand.length; i++) {
    const t = hand[i];
    const m = TILE_MASK[t];
    if (m & lb) out.push(t * 3 + SIDE_LEFT);
    if (!both && m & rb) out.push(t * 3 + SIDE_RIGHT);
  }
  return out;
}

/** Mainkan kartu (mutasi state). */
export function simPlay(s: SimState, code: number): void {
  const tile = (code / 3) | 0;
  const side = code % 3;
  const seat = s.turn;
  const hand = s.hands[seat];
  const idx = hand.indexOf(tile);
  const last = hand.length - 1;
  hand[idx] = hand[last];
  hand.pop();

  const a = TILE_A[tile];
  const b = TILE_B[tile];
  s.valueCount[a]--;
  if (b !== a) s.valueCount[b]--;
  s.held--;
  s.sizes[seat]--;

  if (side === SIDE_START) {
    s.left = a;
    s.right = b;
  } else if (side === SIDE_LEFT) {
    s.left = a === s.left ? b : a;
  } else {
    s.right = b === s.right ? a : b;
  }
  s.turn = (seat + 1) & 3;
  s.passStreak = 0;
  s.forcedOpening = -1;
}

/** Pass (mutasi state). Hanya sah bila tidak ada langkah legal. */
export function simPass(s: SimState): void {
  const seat = s.turn;
  s.forbid[seat] |= (1 << s.left) | (1 << s.right);
  s.passStreak++;
  s.turn = (seat + 1) & 3;
}
