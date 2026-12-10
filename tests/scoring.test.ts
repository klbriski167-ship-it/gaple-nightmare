import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, partnerOf, scoreOutcome, teamOf } from '../src/engine/scoring';

describe('aturan skor', () => {
  it('tim: kursi 0+2 melawan 1+3', () => {
    expect([0, 1, 2, 3].map(teamOf)).toEqual([0, 1, 0, 1]);
    expect(partnerOf(0)).toBe(2);
    expect(partnerOf(3)).toBe(1);
  });

  it('domino: poin = jumlah pip lawan', () => {
    const out = scoreOutcome([0, 5, 3, 7], 'domino', 0, [2, 4], DEFAULT_RULES);
    expect(out.winnerTeam).toBe(0);
    expect(out.winnerSeat).toBe(0);
    expect(out.teamPips).toEqual([3, 12]);
    expect(out.points).toBe(12);
    expect(out.gaple).toBe(false);
  });

  it('gaple: poin digandakan bila kedua ujung sama', () => {
    const out = scoreOutcome([0, 5, 3, 7], 'domino', 1, [6, 6], DEFAULT_RULES);
    expect(out.winnerTeam).toBe(1);
    expect(out.points).toBe(6); // pip tim 0 = 3
    expect(out.gaple).toBe(true);
  });

  it('gaple bisa dimatikan', () => {
    const out = scoreOutcome([0, 5, 3, 7], 'domino', 1, [6, 6], { ...DEFAULT_RULES, gapleBonus: false });
    expect(out.points).toBe(3);
    expect(out.gaple).toBe(false);
  });

  it('macet: tim dengan pip terkecil menang, poin = selisih', () => {
    const out = scoreOutcome([4, 5, 1, 3], 'blocked', -1, [null, null], DEFAULT_RULES);
    expect(out.teamPips).toEqual([5, 8]);
    expect(out.winnerTeam).toBe(0);
    expect(out.winnerSeat).toBe(2); // anggota tim menang dengan pip terkecil
    expect(out.points).toBe(3);
  });

  it('macet dengan aturan jumlah: poin = seluruh pip lawan', () => {
    const out = scoreOutcome([4, 5, 1, 3], 'blocked', -1, [null, null], { ...DEFAULT_RULES, blockedScore: 'sum' });
    expect(out.points).toBe(8);
  });

  it('macet dan seri: tanpa poin', () => {
    const out = scoreOutcome([4, 5, 2, 1], 'blocked', -1, [null, null], DEFAULT_RULES);
    expect(out.winnerTeam).toBeNull();
    expect(out.winnerSeat).toBeNull();
    expect(out.points).toBe(0);
  });
});
