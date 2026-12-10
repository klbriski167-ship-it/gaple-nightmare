/**
 * Bot: tiga tingkat kekuatan yang berbagi satu antarmuka.
 *  - random   : pilih langkah legal secara acak (patokan terlemah).
 *  - greedy   : heuristik satu langkah (`policy.ts`).
 *  - nightmare: determinized Monte Carlo (`nightmare.ts`).
 */

import { beliefFromRound, type BeliefState } from './belief';
import type { Move } from './board';
import { runNightmareAsync, runNightmareSync, type NightmareOptions } from './nightmare';
import { DEFAULT_POLICY, policyPick, type PolicyWeights } from './policy';
import { mulberry32, randInt, type Rng } from './rng';
import { legalMoves, type RoundState } from './round';
import { createPublicSim, decodeMove } from './sim';

export type BotKind = 'random' | 'greedy' | 'nightmare';

export interface BotOptions {
  seed: number;
  nightmare?: Partial<NightmareOptions>;
  /** Bobot kebijakan (untuk bot 'greedy' dan rollout Nightmare). */
  policy?: PolicyWeights;
  rng?: Rng;
}

/** Langkah terbaik menurut bot; null bila harus pass. */
export function chooseMoveSync(round: RoundState, seat: number, kind: BotKind, options: BotOptions): Move | null {
  const moves = legalMoves(round, seat);
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0];

  if (kind === 'random') {
    const rng = options.rng ?? mulberry32(options.seed);
    return moves[randInt(moves.length, rng)];
  }

  const belief = beliefFromRound(round, seat);
  if (kind === 'greedy') {
    const sim = createPublicSim(belief);
    const rng = options.rng ?? mulberry32(options.seed);
    return decodeMove(policyPick(sim, rng, { ...DEFAULT_POLICY, ...options.policy, noise: 0 }));
  }

  const result = runNightmareSync(belief, { seed: options.seed, policy: options.policy, ...options.nightmare });
  return result.best?.move ?? moves[0];
}

/** Versi asinkron untuk UI (tidak memblokir layar). */
export async function chooseMoveAsync(
  round: RoundState,
  seat: number,
  kind: BotKind,
  options: BotOptions,
): Promise<Move | null> {
  if (kind !== 'nightmare') return chooseMoveSync(round, seat, kind, options);
  const moves = legalMoves(round, seat);
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0];
  const belief: BeliefState = beliefFromRound(round, seat);
  const result = await runNightmareAsync(belief, { seed: options.seed, policy: options.policy, ...options.nightmare });
  return result.best?.move ?? moves[0];
}
