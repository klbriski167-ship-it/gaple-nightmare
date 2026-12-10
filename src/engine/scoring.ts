/**
 * Aturan skor Gaple (4 pemain, tim: kursi 0+2 melawan kursi 1+3).
 */

export type FinishReason = 'domino' | 'blocked';

export interface RuleOptions {
  /** Pembuka ronde pertama: pemilik 6-6, atau pemilik kartu dengan pip terbanyak. */
  firstStarter: 'double-six' | 'highest-tile';
  /** Di ronde pertama, 6-6 wajib dimainkan sebagai kartu pembuka. */
  forceDoubleSixOpening: boolean;
  /** Skor saat meja macet: selisih pip antar-tim, atau seluruh pip tim lawan. */
  blockedScore: 'difference' | 'sum';
  /** Bonus "gaple": poin digandakan bila kartu penutup membuat kedua ujung sama. */
  gapleBonus: boolean;
}

export const DEFAULT_RULES: RuleOptions = {
  firstStarter: 'double-six',
  forceDoubleSixOpening: true,
  blockedScore: 'difference',
  gapleBonus: true,
};

export interface ScoreOutcome {
  reason: FinishReason;
  /** Pemain yang menghabiskan tangan (domino) atau pemilik pip terkecil di tim menang (macet). */
  winnerSeat: number | null;
  winnerTeam: 0 | 1 | null;
  /** Sisa pip per kursi. */
  pips: number[];
  /** Sisa pip per tim: [kursi 0+2, kursi 1+3]. */
  teamPips: [number, number];
  /** Poin yang didapat tim pemenang (0 bila seri). */
  points: number;
  /** Menang dengan kedua ujung meja sama ("gaple"). */
  gaple: boolean;
}

export function teamOf(seat: number): 0 | 1 {
  return (seat % 2) as 0 | 1;
}

export function partnerOf(seat: number): number {
  return (seat + 2) % 4;
}

export function teamPipsOf(pips: readonly number[]): [number, number] {
  return [pips[0] + pips[2], pips[1] + pips[3]];
}

/**
 * Hitung hasil ronde.
 * @param pips sisa pip per kursi
 * @param reason 'domino' (ada yang habis tangan) atau 'blocked' (empat kali pass berturut-turut)
 * @param dominoSeat kursi yang menghabiskan tangan (hanya untuk 'domino')
 * @param ends kedua ujung meja setelah kartu terakhir (hanya untuk 'domino')
 */
export function scoreOutcome(
  pips: readonly number[],
  reason: FinishReason,
  dominoSeat: number,
  ends: readonly [number | null, number | null],
  rules: RuleOptions,
): ScoreOutcome {
  const teamPips = teamPipsOf(pips);

  if (reason === 'domino') {
    const winnerTeam = teamOf(dominoSeat);
    const loserTeam = 1 - winnerTeam;
    const gaple = rules.gapleBonus && ends[0] !== null && ends[0] === ends[1];
    const points = teamPips[loserTeam] * (gaple ? 2 : 1);
    return {
      reason,
      winnerSeat: dominoSeat,
      winnerTeam,
      pips: [...pips],
      teamPips,
      points,
      gaple,
    };
  }

  // Macet: tim dengan total pip terkecil menang.
  if (teamPips[0] === teamPips[1]) {
    return { reason, winnerSeat: null, winnerTeam: null, pips: [...pips], teamPips, points: 0, gaple: false };
  }
  const winnerTeam: 0 | 1 = teamPips[0] < teamPips[1] ? 0 : 1;
  const loserTeam = 1 - winnerTeam;
  const points =
    rules.blockedScore === 'sum' ? teamPips[loserTeam] : teamPips[loserTeam] - teamPips[winnerTeam];
  const first = winnerTeam;
  const second = winnerTeam + 2;
  return {
    reason,
    winnerSeat: pips[first] <= pips[second] ? first : second,
    winnerTeam,
    pips: [...pips],
    teamPips,
    points,
    gaple: false,
  };
}
