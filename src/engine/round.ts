/**
 * State satu ronde Gaple: pembagian kartu, sistem giliran, langkah legal, pass, dan hasil.
 * Semua fungsi transisi bersifat immutable (mengembalikan state baru) sehingga
 * undo dan riwayat permainan mudah dilakukan.
 */

import { ALL_TILE_IDS, TILE_PIPS, doubleOf } from './tiles';
import { shuffle, type Rng } from './rng';
import { emptyBoard, placeTile, sideChoices, sidesFor, type Board, type Move, type MoveSide } from './board';
import { DEFAULT_RULES, scoreOutcome, type RuleOptions, type ScoreOutcome } from './scoring';

export const SEATS = 4;
export const HAND_SIZE = 7;

export type Action =
  | { type: 'play'; seat: number; tile: number; side: MoveSide }
  | { type: 'pass'; seat: number };

/** Catatan pass: ujung meja pada saat pemain tidak punya langkah. */
export interface PassRecord {
  seat: number;
  left: number | null;
  right: number | null;
}

export interface RoundState extends Board {
  /** Tangan tiap kursi (id kartu). */
  hands: number[][];
  /** Kursi yang sedang giliran. */
  turn: number;
  /** Jumlah pass berturut-turut (4 = macet). */
  passStreak: number;
  passLog: PassRecord[];
  /** Semua aksi ronde ini dari awal (untuk riwayat & undo). */
  actions: Action[];
  starter: number;
  /** Kartu yang wajib dibuka (6-6 pada ronde pertama); null bila bebas. */
  forcedOpening: number | null;
  status: 'playing' | 'finished';
  result: ScoreOutcome | null;
  rules: RuleOptions;
}

export interface RoundSetup {
  hands: number[][];
  starter: number;
  rules?: RuleOptions;
  forcedOpening?: number | null;
}

/** Kocok 28 kartu lalu bagikan 7 kartu ke 4 pemain. */
export function dealHands(rng: Rng): number[][] {
  const deck = shuffle([...ALL_TILE_IDS], rng);
  const hands: number[][] = [];
  for (let seat = 0; seat < SEATS; seat++) {
    hands.push(deck.slice(seat * HAND_SIZE, (seat + 1) * HAND_SIZE).sort((x, y) => x - y));
  }
  return hands;
}

/** Tentukan pembuka ronde pertama sesuai aturan. */
export function pickFirstStarter(hands: readonly (readonly number[])[], rules: RuleOptions): number {
  if (rules.firstStarter === 'double-six') {
    const d6 = doubleOf(6);
    return hands.findIndex((h) => h.includes(d6));
  }
  let bestSeat = 0;
  let bestPips = -1;
  for (let seat = 0; seat < SEATS; seat++) {
    for (const t of hands[seat]) {
      if (TILE_PIPS[t] > bestPips) {
        bestPips = TILE_PIPS[t];
        bestSeat = seat;
      }
    }
  }
  return bestSeat;
}

export function createRound(setup: RoundSetup): RoundState {
  const rules = setup.rules ?? DEFAULT_RULES;
  return {
    ...emptyBoard(),
    hands: setup.hands.map((h) => [...h]),
    turn: setup.starter,
    passStreak: 0,
    passLog: [],
    actions: [],
    starter: setup.starter,
    forcedOpening: setup.forcedOpening ?? null,
    status: 'playing',
    result: null,
    rules,
  };
}

/** Semua langkah legal untuk `seat` (hanya bila sedang gilirannya). */
export function legalMoves(state: RoundState, seat: number): Move[] {
  if (state.status !== 'playing' || state.turn !== seat) return [];
  const hand = state.hands[seat];
  if (state.leftEnd === null) {
    if (state.forcedOpening !== null && hand.includes(state.forcedOpening)) {
      return [{ tile: state.forcedOpening, side: 'start' }];
    }
    return hand.map((tile) => ({ tile, side: 'start' as const }));
  }
  const moves: Move[] = [];
  for (const tile of hand) {
    for (const side of sidesFor(state, tile)) moves.push({ tile, side });
  }
  return moves;
}

/** Kartu-kartu (unik) yang bisa dimainkan oleh `seat`. */
export function playableTiles(state: RoundState, seat: number): number[] {
  const seen = new Set<number>();
  for (const m of legalMoves(state, seat)) seen.add(m.tile);
  return [...seen];
}

/** Sah jika `move` bisa dimainkan `seat` sekarang, termasuk sisi kanan saat kedua ujung sama. */
export function isLegalMove(state: RoundState, seat: number, move: Move): boolean {
  if (state.status !== 'playing' || state.turn !== seat) return false;
  const hand = state.hands[seat];
  if (!hand.includes(move.tile)) return false;
  if (state.leftEnd === null) {
    if (move.side !== 'start') return false;
    // Pembuka wajib (6-6) harus dimainkan bila ada di tangan.
    return state.forcedOpening === null || !hand.includes(state.forcedOpening) || move.tile === state.forcedOpening;
  }
  return sideChoices(state, move.tile).includes(move.side);
}

export function hasLegalMove(state: RoundState, seat: number): boolean {
  return legalMoves(state, seat).length > 0;
}

function finish(state: RoundState, reason: 'domino' | 'blocked', dominoSeat: number): RoundState {
  const pips = state.hands.map((h) => h.reduce((s, t) => s + TILE_PIPS[t], 0));
  const result = scoreOutcome(pips, reason, dominoSeat, [state.leftEnd, state.rightEnd], state.rules);
  return { ...state, status: 'finished', result };
}

/** Terapkan satu aksi; melempar Error bila aksi tidak sah. */
export function applyAction(state: RoundState, action: Action): RoundState {
  if (state.status !== 'playing') throw new Error('Ronde sudah selesai');
  const { seat } = action;
  if (seat !== state.turn) throw new Error(`Bukan giliran kursi ${seat} (giliran kursi ${state.turn})`);

  if (action.type === 'pass') {
    if (hasLegalMove(state, seat)) throw new Error('Tidak boleh pass: masih ada langkah legal');
    const passLog = [...state.passLog, { seat, left: state.leftEnd, right: state.rightEnd }];
    const passStreak = state.passStreak + 1;
    const next: RoundState = {
      ...state,
      passLog,
      passStreak,
      turn: (seat + 1) % SEATS,
      actions: [...state.actions, action],
    };
    return passStreak >= SEATS ? finish(next, 'blocked', -1) : next;
  }

  if (!isLegalMove(state, seat, action)) {
    throw new Error(`Langkah tidak sah: kartu ${action.tile} di sisi ${action.side}`);
  }

  const board = placeTile(state, action.tile, action.side);
  const hand = state.hands[seat];
  const idx = hand.indexOf(action.tile);
  const newHand = hand.slice(0, idx).concat(hand.slice(idx + 1));
  const hands = state.hands.map((h, i) => (i === seat ? newHand : h));
  const next: RoundState = {
    ...state,
    ...board,
    hands,
    turn: (seat + 1) % SEATS,
    passStreak: 0,
    forcedOpening: null,
    actions: [...state.actions, action],
  };
  return newHand.length === 0 ? finish(next, 'domino', seat) : next;
}

/** Bangun ulang state dari setup awal dan daftar aksi (dipakai undo & pengujian). */
export function replayRound(setup: RoundSetup, actions: readonly Action[]): RoundState {
  let state = createRound(setup);
  for (const action of actions) state = applyAction(state, action);
  return state;
}

/** Bitmask nilai yang diketahui tidak dimiliki tiap kursi (dari catatan pass). */
export function forbidMasks(passLog: readonly PassRecord[]): number[] {
  const masks = [0, 0, 0, 0];
  for (const p of passLog) {
    if (p.left !== null) masks[p.seat] |= 1 << p.left;
    if (p.right !== null) masks[p.seat] |= 1 << p.right;
  }
  return masks;
}

export function handPips(hand: readonly number[]): number {
  let s = 0;
  for (const t of hand) s += TILE_PIPS[t];
  return s;
}
