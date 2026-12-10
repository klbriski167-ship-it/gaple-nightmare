import { describe, expect, it } from 'vitest';
import { completeRound, createMatch, startRound } from '../src/engine/match';
import { applyAction, createRound, pickFirstStarter } from '../src/engine/round';
import { DEFAULT_RULES } from '../src/engine/scoring';
import { doubleOf, tileId } from '../src/engine/tiles';

const T = tileId;

function finishedRound(winnerTeam: 0 | 1, points: number, starter = 0) {
  // Kursi 0 menghabiskan tangan; pip lawan diatur supaya poinnya pas.
  const hands = [[T(0, 1)], [T(1, 1)], [T(2, 2)], [T(3, 3)]];
  let round = createRound({ hands, starter, rules: DEFAULT_RULES });
  round = applyAction(round, { type: 'play', seat: starter, tile: T(0, 1), side: 'start' });
  if (round.status !== 'finished') throw new Error('ronde seharusnya selesai');
  void winnerTeam;
  void points;
  return round;
}

describe('pertandingan', () => {
  it('ronde pertama: pembuka pemilik 6-6 dan wajib memainkan 6-6', () => {
    const match = createMatch();
    const { match: m2, round, setup } = startRound(match, 42);
    expect(m2.round).toBe(1);
    expect(round.starter).toBe(pickFirstStarter(setup.hands, DEFAULT_RULES));
    expect(round.forcedOpening).toBe(doubleOf(6));
    expect(round.hands[round.starter]).toContain(doubleOf(6));
  });

  it('ronde berikutnya: pemenang ronde sebelumnya membuka', () => {
    let match = createMatch({ targetScore: 100 });
    let started = startRound(match, 5);
    // paksa ronde selesai dengan kursi 2 menang (tim 0)
    const hands = [[T(0, 1)], [T(1, 1)], [T(2, 2)], [T(3, 3)]];
    let round = createRound({ hands, starter: 2, rules: DEFAULT_RULES });
    round = applyAction(round, { type: 'play', seat: 2, tile: T(2, 2), side: 'start' });
    expect(round.result!.winnerSeat).toBe(2);
    match = completeRound(started.match, round, 5);
    expect(match.scores).toEqual([2 * (2 + 6), 0]); // gaple: pip lawan (kursi 1 = 2, kursi 3 = 6) digandakan
    expect(match.nextStarter).toBe(2);
    expect(match.history).toHaveLength(1);
    expect(match.status).toBe('playing');

    started = startRound(match, 6);
    expect(started.round.starter).toBe(2);
    expect(started.round.forcedOpening).toBeNull();
  });

  it('pertandingan selesai saat target skor tercapai', () => {
    const match = createMatch({ targetScore: 5 });
    const round = finishedRound(0, 8);
    const done = completeRound(match, round, 1);
    expect(done.scores[0]).toBe(8);
    expect(done.status).toBe('finished');
    expect(done.winnerTeam).toBe(0);
    expect(() => startRound(done, 2)).toThrow(/selesai/);
  });

  it('menolak completeRound bila ronde belum selesai', () => {
    const match = createMatch();
    const { round } = startRound(match, 9);
    expect(() => completeRound(match, round, 9)).toThrow(/belum selesai/);
  });
});
