/**
 * Kebijakan bermain (policy) berbasis heuristik.
 *
 * Dipakai untuk tiga hal:
 *  1. Rollout di dalam simulasi Monte Carlo AI Nightmare.
 *  2. Pra-peringkat kandidat langkah di akar pencarian.
 *  3. Penjelasan alasan rekomendasi di Mode Advisor.
 *
 * Kebijakan ini "jujur" soal informasi: hanya memakai tangan sendiri, ujung meja,
 * jumlah kartu pemain lain, dan informasi publik dari pass. Ia tidak mengintip
 * tangan lawan, sehingga hasil rollout tidak terlalu optimistis.
 */

import { TILE_A, TILE_B, TILE_MASK, TILE_PIPS, MAX_PIP } from './tiles';
import type { Rng } from './rng';
import type { RuleOptions } from './scoring';
import { SIDE_LEFT, SIDE_START, simMoveCodes, simPass, simPlay, type SimState } from './sim';

export interface PolicyWeights {
  /** Skor untuk langkah yang langsung menghabiskan tangan. */
  win: number;
  /** Bobot peluang partner bisa bermain di ujung baru. */
  partnerHelp: number;
  /** Tambahan bobot bila partner tinggal <= 2 kartu. */
  partnerSmall: number;
  /** Tambahan bobot bila partner tinggal 1 kartu. */
  partnerOne: number;
  /** Bobot peluang kedua lawan tidak bisa bermain di ujung baru (memblokir). */
  block: number;
  /** Tambahan bobot bila ada lawan yang tinggal <= 2 kartu. */
  oppSmall: number;
  /** Tambahan bobot bila ada lawan yang tinggal 1 kartu. */
  oppOne: number;
  /** Bobot membuang pip (semakin besar pip kartu, semakin baik dibuang). */
  pips: number;
  /** Bobot jumlah kartu sendiri yang masih cocok dengan ujung meja setelah melangkah. */
  flex: number;
  /** Penalti bila setelah melangkah tidak ada kartu sendiri yang cocok dengan meja. */
  stuck: number;
  /** Derau acak agar rollout tidak selalu identik. */
  noise: number;
}

export const DEFAULT_POLICY: PolicyWeights = {
  win: 1000,
  partnerHelp: 1.4,
  partnerSmall: 1.6,
  partnerOne: 1.2,
  block: 1.8,
  oppSmall: 1.8,
  oppOne: 1.5,
  pips: 0.35,
  flex: 0.35,
  stuck: 0.4,
  noise: 0.25,
};

/** Rincian evaluasi satu langkah (untuk penjelasan di UI). */
export interface MoveDetails {
  tile: number;
  side: number;
  newLeft: number;
  newRight: number;
  /** Peluang partner punya kartu untuk tiap ujung baru (indeks 0 = kiri, 1 = kanan). */
  partnerChance: [number, number];
  /** Peluang minimal satu lawan punya kartu untuk tiap ujung baru. */
  opponentChance: [number, number];
  /** Jumlah kartu sendiri yang cocok dengan ujung meja setelah melangkah. */
  playableAfter: number;
  /** Sisa kartu sendiri setelah melangkah. */
  handAfter: number;
  pips: number;
  score: number;
}

/**
 * Peluang seorang pemain dengan `k` kartu (dari total `u` kartu milik pemain lain)
 * memiliki setidaknya satu kartu yang memuat nilai dengan `n` kartu tersisa.
 * Rumus hipergeometrik: 1 - C(u-n, k) / C(u, k).
 */
export function probHas(u: number, n: number, k: number): number {
  if (k <= 0 || n <= 0) return 0;
  if (k > u - n) return 1;
  let none = 1;
  for (let i = 0; i < k; i++) none *= (u - n - i) / (u - i);
  return 1 - none;
}

// Buffer hitung ulang (tidak ada reentrancy: pencarian berjalan sinkron per langkah).
const OWN = new Uint8Array(MAX_PIP + 1);

function countOwn(hand: readonly number[]): void {
  OWN.fill(0);
  for (let i = 0; i < hand.length; i++) {
    const m = TILE_MASK[hand[i]];
    for (let v = 0; v <= MAX_PIP; v++) if (m & (1 << v)) OWN[v]++;
  }
}

/**
 * Skor heuristik satu langkah untuk `seat` (pemilik tangan `s.hands[seat]`).
 * `OWN` harus sudah diisi dengan hitungan nilai di tangan tersebut.
 */
function evaluate(s: SimState, seat: number, code: number, w: PolicyWeights, out?: MoveDetails): number {
  const tile = (code / 3) | 0;
  const side = code % 3;
  const a = TILE_A[tile];
  const b = TILE_B[tile];

  let nl: number;
  let nr: number;
  if (side === SIDE_START) {
    nl = a;
    nr = b;
  } else if (side === SIDE_LEFT) {
    nl = a === s.left ? b : a;
    nr = s.right;
  } else {
    nl = s.left;
    nr = b === s.right ? a : b;
  }

  const handAfter = s.hands[seat].length - 1;
  const pips = TILE_PIPS[tile];
  if (handAfter === 0) {
    if (out) {
      out.tile = tile;
      out.side = side;
      out.newLeft = nl;
      out.newRight = nr;
      out.partnerChance = [1, 1];
      out.opponentChance = [1, 1];
      out.playableAfter = 0;
      out.handAfter = 0;
      out.pips = pips;
      out.score = w.win;
    }
    return w.win;
  }

  const partner = (seat + 2) & 3;
  const opp1 = (seat + 1) & 3;
  const opp2 = (seat + 3) & 3;
  const kp = s.sizes[partner];
  const ko1 = s.sizes[opp1];
  const ko2 = s.sizes[opp2];
  const minOpp = ko1 < ko2 ? ko1 : ko2;
  const u = s.held - 1 - handAfter; // kartu di tangan pemain lain setelah melangkah

  const helpW = w.partnerHelp + (kp <= 2 ? w.partnerSmall : 0) + (kp === 1 ? w.partnerOne : 0);
  const blockW = w.block + (minOpp <= 2 ? w.oppSmall : 0) + (minOpp === 1 ? w.oppOne : 0);

  const m = TILE_MASK[tile];
  const endCount = nl === nr ? 1 : 2;
  let score = 0;
  const partnerChance: [number, number] = [0, 0];
  const opponentChance: [number, number] = [0, 0];

  for (let i = 0; i < endCount; i++) {
    const e = i === 0 ? nl : nr;
    const bit = 1 << e;
    const n = s.valueCount[e] - OWN[e] - ((m >> e) & 1);
    const pPartner = s.forbid[partner] & bit ? 0 : probHas(u, n, kp);
    const p1 = s.forbid[opp1] & bit ? 0 : probHas(u, n, ko1);
    const p2 = s.forbid[opp2] & bit ? 0 : probHas(u, n, ko2);
    const pOpp = 1 - (1 - p1) * (1 - p2);
    score += helpW * pPartner + blockW * (1 - pOpp);
    if (e === nl) {
      partnerChance[0] = pPartner;
      opponentChance[0] = pOpp;
    }
    if (e === nr) {
      partnerChance[1] = pPartner;
      opponentChance[1] = pOpp;
    }
  }

  let playable = OWN[nl] - ((m >> nl) & 1);
  if (nr !== nl) playable += OWN[nr] - ((m >> nr) & 1);

  score += w.flex * playable;
  if (playable === 0) score -= w.stuck;
  score += (w.pips * pips) / 12;

  if (out) {
    out.tile = tile;
    out.side = side;
    out.newLeft = nl;
    out.newRight = nr;
    out.partnerChance = partnerChance;
    out.opponentChance = opponentChance;
    out.playableAfter = playable;
    out.handAfter = handAfter;
    out.pips = pips;
    out.score = score;
  }
  return score;
}

/** Skor heuristik langkah (tanpa derau). */
export function policyScore(s: SimState, seat: number, code: number, w: PolicyWeights = DEFAULT_POLICY): number {
  if (s.hands[seat].length === 0) return 0;
  countOwn(s.hands[seat]);
  return evaluate(s, seat, code, w);
}

/** Rincian lengkap langkah (untuk penjelasan). */
export function policyDetails(s: SimState, seat: number, code: number, w: PolicyWeights = DEFAULT_POLICY): MoveDetails {
  const out: MoveDetails = {
    tile: 0,
    side: 0,
    newLeft: -1,
    newRight: -1,
    partnerChance: [0, 0],
    opponentChance: [0, 0],
    playableAfter: 0,
    handAfter: 0,
    pips: 0,
    score: 0,
  };
  countOwn(s.hands[seat]);
  evaluate(s, seat, code, w, out);
  return out;
}

/**
 * Pilih langkah menurut kebijakan. Mengembalikan kode langkah, atau -1 bila harus pass.
 */
export function policyPick(s: SimState, rng: Rng, w: PolicyWeights = DEFAULT_POLICY): number {
  const codes = simMoveCodes(s);
  if (codes.length === 0) return -1;
  if (codes.length === 1) return codes[0];
  const seat = s.turn;
  countOwn(s.hands[seat]);
  let best = codes[0];
  let bestScore = -Infinity;
  for (let i = 0; i < codes.length; i++) {
    const score = evaluate(s, seat, codes[i], w) + w.noise * rng();
    if (score > bestScore) {
      bestScore = score;
      best = codes[i];
    }
  }
  return best;
}

function handPips(hand: readonly number[]): number {
  let total = 0;
  for (let i = 0; i < hand.length; i++) total += TILE_PIPS[hand[i]];
  return total;
}

/** Nilai akhir bila `seat` menghabiskan tangan. Positif untuk tim `rootTeam` bila menang. */
export function dominoValue(s: SimState, seat: number, rootTeam: number, rules: RuleOptions): number {
  const winnerTeam = seat & 1;
  let points = handPips(s.hands[1 - winnerTeam]) + handPips(s.hands[3 - winnerTeam]);
  if (rules.gapleBonus && s.left === s.right) points *= 2;
  return winnerTeam === rootTeam ? points : -points;
}

/** Nilai akhir bila meja macet. */
export function blockedValue(s: SimState, rootTeam: number, rules: RuleOptions): number {
  const t0 = handPips(s.hands[0]) + handPips(s.hands[2]);
  const t1 = handPips(s.hands[1]) + handPips(s.hands[3]);
  if (t0 === t1) return 0;
  const winnerTeam = t0 < t1 ? 0 : 1;
  const loser = winnerTeam === 0 ? t1 : t0;
  const winner = winnerTeam === 0 ? t0 : t1;
  const points = rules.blockedScore === 'sum' ? loser : loser - winner;
  return winnerTeam === rootTeam ? points : -points;
}

/**
 * Mainkan sisa ronde dengan kebijakan sampai selesai; kembalikan nilai akhir
 * (selisih poin) dari sudut pandang `rootTeam`.
 */
export function rollout(s: SimState, rootTeam: number, rules: RuleOptions, rng: Rng, w: PolicyWeights = DEFAULT_POLICY): number {
  for (;;) {
    const seat = s.turn;
    const code = policyPick(s, rng, w);
    if (code < 0) {
      simPass(s);
      if (s.passStreak >= 4) return blockedValue(s, rootTeam, rules);
    } else {
      simPlay(s, code);
      if (s.hands[seat].length === 0) return dominoValue(s, seat, rootTeam, rules);
    }
  }
}
