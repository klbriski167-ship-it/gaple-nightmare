/**
 * Pertandingan beberapa ronde: skor kumulatif, pembuka ronde berikutnya, dan riwayat.
 */

import { doubleOf } from './tiles';
import { dealHands, pickFirstStarter, createRound, type Action, type RoundSetup, type RoundState } from './round';
import { DEFAULT_RULES, type RuleOptions, type ScoreOutcome } from './scoring';
import { mulberry32 } from './rng';

export interface RoundSummary {
  round: number;
  starter: number;
  seed: number;
  result: ScoreOutcome;
  actions: Action[];
  scoresAfter: [number, number];
}

export interface MatchState {
  targetScore: number;
  round: number;
  scores: [number, number];
  /** Kursi yang membuka ronde berikutnya; null = ronde pertama (ditentukan aturan). */
  nextStarter: number | null;
  status: 'playing' | 'finished';
  winnerTeam: 0 | 1 | null;
  history: RoundSummary[];
  rules: RuleOptions;
}

export function createMatch(options: { targetScore?: number; rules?: RuleOptions } = {}): MatchState {
  return {
    targetScore: options.targetScore ?? 100,
    round: 0,
    scores: [0, 0],
    nextStarter: null,
    status: 'playing',
    winnerTeam: null,
    history: [],
    rules: options.rules ?? DEFAULT_RULES,
  };
}

export interface StartedRound {
  match: MatchState;
  round: RoundState;
  /** Kondisi awal ronde (untuk replay/undo). */
  setup: RoundSetup;
  seed: number;
}

/** Mulai ronde baru: kocok, bagikan 7 kartu, tentukan pembuka. */
export function startRound(match: MatchState, seed: number): StartedRound {
  if (match.status !== 'playing') throw new Error('Pertandingan sudah selesai');
  const rng = mulberry32(seed);
  const hands = dealHands(rng);
  const { rules } = match;
  const starter = match.nextStarter ?? pickFirstStarter(hands, rules);
  const forcedOpening =
    rules.forceDoubleSixOpening && rules.firstStarter === 'double-six' && hands[starter].includes(doubleOf(6))
      ? doubleOf(6)
      : null;
  const setup: RoundSetup = { hands, starter, rules, forcedOpening };
  const round = createRound(setup);
  return {
    match: { ...match, round: match.round + 1 },
    round,
    setup,
    seed,
  };
}

/** Catat hasil ronde ke pertandingan. */
export function completeRound(match: MatchState, round: RoundState, seed: number): MatchState {
  if (round.status !== 'finished' || !round.result) throw new Error('Ronde belum selesai');
  const result = round.result;
  const scores: [number, number] = [match.scores[0], match.scores[1]];
  if (result.winnerTeam !== null) scores[result.winnerTeam] += result.points;

  const summary: RoundSummary = {
    round: match.round,
    starter: round.starter,
    seed,
    result,
    actions: [...round.actions],
    scoresAfter: [scores[0], scores[1]],
  };
  const history = [...match.history, summary];

  const reached = scores[0] >= match.targetScore || scores[1] >= match.targetScore;
  const winnerTeam: 0 | 1 | null = !reached ? null : scores[0] === scores[1] ? null : scores[0] > scores[1] ? 0 : 1;

  return {
    ...match,
    scores,
    history,
    // Pemenang ronde membuka ronde berikutnya; bila seri, pembuka tetap.
    nextStarter: result.winnerSeat ?? round.starter,
    status: reached ? 'finished' : 'playing',
    winnerTeam,
  };
}
