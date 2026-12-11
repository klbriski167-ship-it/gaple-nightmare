/**
 * Mode Advisor: pencatatan manual permainan nyata.
 *
 * Pemain memasukkan kartu miliknya dan mencatat langkah yang terjadi di meja
 * (siapa main kartu apa di sisi mana, siapa pass). Dari catatan itu engine
 * menyusun "keyakinan" yang sama seperti yang dipakai bot — kartu lawan
 * tidak diketahui, tetapi jumlah kartu dan informasi pass dipakai untuk
 * menebak tangan mereka.
 *
 * Semua fungsi bersifat murni: undo cukup dengan membuang entri terakhir.
 */

import { sideChoices, sidesFor, type Board, type MoveSide } from './board';
import type { BeliefState } from './belief';
import { emptyBoard, placeTile } from './board';
import { forbidMasks, type PassRecord } from './round';
import { DEFAULT_RULES } from './scoring';
import { tileLabel } from './tiles';

/** Ringkasan rekomendasi saat pemain mengambil keputusan (tersimpan di riwayat). */
export interface AdviceSnapshot {
  tile: number;
  side: MoveSide;
  mean: number;
  winRate: number;
  hand: number[];
}

export type AdvisorEntry =
  | {
      kind: 'play';
      /** null = pemain tidak diketahui (untuk menyusun meja awal). */
      seat: number | null;
      tile: number;
      side: MoveSide;
      /** Giliran sebelum entri ini (dipakai saat undo). */
      turnBefore: number;
      /** Tangan pemain sebelum entri ini (hanya bila kursi 0 yang bermain). */
      handBefore?: number[];
      /** Jumlah kartu lawan sebelum entri ini (hanya bila kursi 1..3 yang bermain). */
      sizesBefore?: [number, number, number];
      /** Rekomendasi terbaik saat langkah ini diambil (bila langkahnya milik pemain). */
      advice?: AdviceSnapshot | null;
    }
  | { kind: 'pass'; seat: number; turnBefore: number };

export interface AdvisorState {
  /** Kartu pemain saat ini. */
  hand: number[];
  /** Jumlah kartu lawan saat ini (kursi 1..3). */
  sizes: [number, number, number];
  entries: AdvisorEntry[];
  /** Giliran saat ini. */
  turn: number;
}

export function emptyAdvisor(): AdvisorState {
  return { hand: [], sizes: [7, 7, 7], entries: [], turn: 0 };
}

/** Kartu pemain saat ini. */
export function advisorHand(state: AdvisorState): number[] {
  return state.hand;
}

/** Jumlah kartu lawan saat ini (kursi 1..3). */
export function advisorSizes(state: AdvisorState): [number, number, number] {
  return state.sizes;
}

export interface AdvisorTable extends Board {
  played: number[];
  passLog: PassRecord[];
  forbid: number[];
  passStreak: number;
  /** Kursi terakhir yang pass, atau null. */
  lastPass: number | null;
}

/** Bangun meja (rantai kartu), catatan pass, dan inferensi dari entri. */
export function advisorTable(state: AdvisorState): AdvisorTable {
  let board = emptyBoard();
  const passLog: PassRecord[] = [];
  let passStreak = 0;
  let lastPass: number | null = null;
  for (const e of state.entries) {
    if (e.kind === 'play') {
      board = placeTile(board, e.tile, e.side);
      passStreak = 0;
      lastPass = null;
    } else {
      passLog.push({ seat: e.seat, left: board.leftEnd, right: board.rightEnd });
      passStreak++;
      lastPass = e.seat;
    }
  }
  return {
    ...board,
    played: board.chain.map((c) => c.id),
    passLog,
    forbid: forbidMasks(passLog),
    passStreak,
    lastPass,
  };
}

/** Jumlah kartu semua kursi saat ini (kursi 0 = pemain). */
export function advisorAllSizes(state: AdvisorState): number[] {
  const opp = advisorSizes(state);
  return [advisorHand(state).length, opp[0], opp[1], opp[2]];
}

/** Sisi-sisi tempat `tile` boleh dimainkan sekarang; kosong bila tidak bisa. */
export function advisorPlaySides(state: AdvisorState, tile: number): MoveSide[] {
  const table = advisorTable(state);
  if (table.played.includes(tile)) return [];
  return sideChoices(table, tile);
}

/** Catat satu kartu dimainkan. Melempar Error bila tidak sah. */
export function advisorAddPlay(
  state: AdvisorState,
  seat: number | null,
  tile: number,
  side?: MoveSide,
  advice?: AdviceSnapshot | null,
): AdvisorState {
  const table = advisorTable(state);
  if (table.passStreak >= 4) throw new Error('Meja sudah macet (4 pass berturut-turut). Undo dulu.');
  if (table.played.includes(tile)) throw new Error(`Kartu ${tileLabel(tile)} sudah ada di meja.`);
  const sides = sideChoices(table, tile);
  if (sides.length === 0) {
    const ends = table.leftEnd === null ? 'meja kosong' : `ujung ${table.leftEnd} dan ${table.rightEnd}`;
    throw new Error(`Kartu ${tileLabel(tile)} tidak cocok dengan ${ends}.`);
  }
  if (side === undefined) {
    if (sides.length > 1) throw new Error(`Kartu ${tileLabel(tile)} bisa dipasang di kiri atau kanan: pilih sisinya.`);
    side = sides[0];
  } else if (!sides.includes(side)) {
    throw new Error(`Kartu ${tileLabel(tile)} tidak bisa dipasang di sisi ${side}.`);
  }

  const entry: AdvisorEntry = { kind: 'play', seat, tile, side, turnBefore: state.turn, advice: advice ?? null };
  let hand = state.hand;
  let sizes = state.sizes;

  if (seat === 0) {
    if (!hand.includes(tile)) throw new Error(`Kartu ${tileLabel(tile)} tidak ada di tangan Anda.`);
    entry.handBefore = [...hand];
    hand = hand.filter((t) => t !== tile);
  } else if (seat !== null) {
    if (sizes[seat - 1] <= 0) throw new Error('Pemain itu sudah tidak punya kartu.');
    entry.sizesBefore = [...sizes];
    sizes = sizes.map((n, i) => (i === seat - 1 ? n - 1 : n)) as [number, number, number];
  }

  return {
    ...state,
    hand,
    sizes,
    entries: [...state.entries, entry],
    turn: seat === null ? state.turn : (seat + 1) % 4,
  };
}

/** Catat pass. Untuk kursi 0, pass hanya sah bila pemain benar-benar tidak bisa main. */
export function advisorAddPass(state: AdvisorState, seat: number): AdvisorState {
  const table = advisorTable(state);
  if (table.passStreak >= 4) throw new Error('Meja sudah macet (4 pass berturut-turut). Undo dulu.');
  if (seat === 0) {
    const hand = advisorHand(state);
    const playable = hand.filter((t) => sidesFor(table, t).length > 0);
    if (playable.length > 0) {
      throw new Error(`Anda masih bisa memainkan ${playable.map(tileLabel).join(', ')}.`);
    }
  } else {
    const sizes = advisorSizes(state);
    if (sizes[seat - 1] <= 0) throw new Error('Pemain itu sudah tidak punya kartu.');
  }
  const entry: AdvisorEntry = { kind: 'pass', seat, turnBefore: state.turn };
  return {
    ...state,
    entries: [...state.entries, entry],
    turn: (seat + 1) % 4,
  };
}

/** Buang entri terakhir (undo): kembalikan giliran, tangan, dan jumlah kartu. */
export function advisorUndo(state: AdvisorState): AdvisorState {
  if (state.entries.length === 0) return state;
  const last = state.entries[state.entries.length - 1];
  return {
    ...state,
    hand: last.kind === 'play' && last.handBefore ? last.handBefore : state.hand,
    sizes: last.kind === 'play' && last.sizesBefore ? last.sizesBefore : state.sizes,
    entries: state.entries.slice(0, -1),
    turn: last.turnBefore,
  };
}

/** Atur kartu pemain saat ini (maks. 7, tanpa duplikat, tanpa kartu yang sudah ada di meja). */
export function advisorSetHand(state: AdvisorState, tiles: readonly number[]): AdvisorState {
  const unique = [...new Set(tiles)].sort((x, y) => x - y);
  if (unique.length > 7) throw new Error('Maksimal 7 kartu di tangan.');
  const played = advisorTable(state).played;
  if (unique.some((t) => played.includes(t))) {
    throw new Error('Kartu yang sudah ada di meja tidak bisa dimasukkan ke tangan.');
  }
  return { ...state, hand: unique };
}

/** Atur jumlah kartu lawan saat ini (kursi 1..3). */
export function advisorSetSize(state: AdvisorState, seat: number, size: number): AdvisorState {
  if (seat < 1 || seat > 3) throw new Error('Hanya kursi lawan (1..3) yang bisa diatur.');
  const n = Math.max(0, Math.min(7, Math.round(size)));
  const sizes: [number, number, number] = [...state.sizes];
  sizes[seat - 1] = n;
  return { ...state, sizes };
}

export function advisorSetTurn(state: AdvisorState, seat: number): AdvisorState {
  return { ...state, turn: ((seat % 4) + 4) % 4 };
}

/** Keyakinan untuk pemain (kursi 0) — masukan untuk mesin Nightmare. */
export function advisorBelief(state: AdvisorState): BeliefState {
  const table = advisorTable(state);
  const hand = advisorHand(state);
  return {
    seat: 0,
    hand,
    sizes: advisorAllSizes(state),
    left: table.leftEnd ?? -1,
    right: table.rightEnd ?? -1,
    played: table.played,
    forbid: table.forbid,
    forcedOpening: -1,
    rules: DEFAULT_RULES,
  };
}
