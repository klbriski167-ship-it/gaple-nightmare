/**
 * Alasan terstruktur di balik sebuah rekomendasi. UI yang mengubahnya menjadi kalimat.
 */

import type { BeliefState } from './belief';
import type { MoveDetails } from './policy';

export type Reason =
  /** Langkah ini menghabiskan tangan. */
  | { kind: 'win'; gaple: boolean }
  /** Lawan yang diketahui tidak punya kartu dengan nilai `value`. */
  | { kind: 'block'; value: number; seats: number[] }
  /** Partner diketahui tidak punya kartu dengan nilai `value`. */
  | { kind: 'partner-lacks'; value: number }
  /** Peluang partner bisa bermain di ujung `value`. */
  | { kind: 'partner-chance'; value: number; chance: number }
  /** Peluang kedua lawan bisa bermain di ujung `value` (kecil = blokir kuat). */
  | { kind: 'opponent-chance'; value: number; chance: number }
  /** Membuang pip. */
  | { kind: 'pips'; pips: number }
  /** Setelah melangkah masih ada `playable` dari `left` kartu yang cocok dengan meja. */
  | { kind: 'flex'; playable: number; left: number }
  /** Setelah melangkah tidak ada kartu yang cocok dengan meja. */
  | { kind: 'stuck' }
  /** Hanya menyisakan satu kartu. */
  | { kind: 'last-tile' }
  /** Langkah membuat kedua ujung meja sama. */
  | { kind: 'equal-ends'; value: number };

export function explainMove(belief: BeliefState, details: MoveDetails): Reason[] {
  const seat = belief.seat;
  const partner = (seat + 2) & 3;
  const opponents = [(seat + 1) & 3, (seat + 3) & 3];
  const reasons: Reason[] = [];

  if (details.handAfter === 0) {
    reasons.push({ kind: 'win', gaple: belief.rules.gapleBonus && details.newLeft === details.newRight });
    return reasons;
  }

  const ends = details.newLeft === details.newRight ? [details.newLeft] : [details.newLeft, details.newRight];
  ends.forEach((value, i) => {
    const bit = 1 << value;
    const lacking = opponents.filter((q) => (belief.forbid[q] & bit) !== 0);
    if (lacking.length > 0) reasons.push({ kind: 'block', value, seats: lacking });
    if (belief.forbid[partner] & bit) {
      reasons.push({ kind: 'partner-lacks', value });
    } else if (details.partnerChance[i] >= 0.5) {
      reasons.push({ kind: 'partner-chance', value, chance: details.partnerChance[i] });
    }
    if (details.opponentChance[i] <= 0.4) {
      reasons.push({ kind: 'opponent-chance', value, chance: details.opponentChance[i] });
    }
  });

  if (details.newLeft === details.newRight) {
    reasons.push({ kind: 'equal-ends', value: details.newLeft });
  }

  reasons.push({ kind: 'pips', pips: details.pips });

  if (details.playableAfter === 0) reasons.push({ kind: 'stuck' });
  else reasons.push({ kind: 'flex', playable: details.playableAfter, left: details.handAfter });

  if (details.handAfter === 1) reasons.push({ kind: 'last-tile' });

  return reasons;
}
