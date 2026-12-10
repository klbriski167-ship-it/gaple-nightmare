/**
 * Benchmark AI: memainkan banyak ronde antar-bot dan melaporkan tingkat kemenangan.
 *
 *   npm run bench -- --rounds 400 --worlds 300
 *
 * Kursi diputar setiap ronde supaya tidak ada bias posisi. Semua bot bermain
 * dengan informasi yang jujur (tidak ada yang mengintip tangan lawan).
 */

import { chooseMoveSync, type BotKind } from '../src/engine/bots';
import { DEFAULT_POLICY, type PolicyWeights } from '../src/engine/policy';
import { mulberry32 } from '../src/engine/rng';
import { applyAction, createRound, dealHands, pickFirstStarter, type RoundState } from '../src/engine/round';
import { DEFAULT_RULES, type ScoreOutcome } from '../src/engine/scoring';

interface Args {
  rounds: number;
  worlds: number;
  seeds: number[];
  policy: PolicyWeights;
}

function parseArgs(): Args {
  const argv = process.argv.slice(2);
  const get = (name: string, fallback: number): number => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 && argv[i + 1] ? Number(argv[i + 1]) : fallback;
  };
  const rounds = get('rounds', 200);
  const worlds = get('worlds', 300);
  const seedStart = get('seed', 1000);
  const seeds = Array.from({ length: rounds }, (_, i) => seedStart + i);
  const w = argv.indexOf('--weights');
  const policy = w >= 0 && argv[w + 1] ? { ...DEFAULT_POLICY, ...(JSON.parse(argv[w + 1]) as Partial<PolicyWeights>) } : DEFAULT_POLICY;
  return { rounds, worlds, seeds, policy };
}

function playRound(seed: number, kinds: BotKind[], worlds: number, policy: PolicyWeights): { state: RoundState; result: ScoreOutcome; ms: number } {
  const rng = mulberry32(seed);
  const hands = dealHands(rng);
  const starter = pickFirstStarter(hands, DEFAULT_RULES);
  let state = createRound({ hands, starter, rules: DEFAULT_RULES });
  let ms = 0;
  while (state.status === 'playing') {
    const seat = state.turn;
    const t0 = performance.now();
    const move = chooseMoveSync(state, seat, kinds[seat], {
      seed: (seed * 31 + state.actions.length * 7 + seat) >>> 0,
      nightmare: { minWorlds: worlds, maxWorlds: worlds, now: () => 0 },
      policy,
    });
    ms += performance.now() - t0;
    state = applyAction(state, move ? { type: 'play', seat, tile: move.tile, side: move.side } : { type: 'pass', seat });
  }
  return { state, result: state.result!, ms };
}

const LINEUP: BotKind[] = ['nightmare', 'greedy', 'nightmare', 'greedy'];

function main(): void {
  const { seeds, worlds, policy } = parseArgs();
  const stats = new Map<BotKind, { played: number; wins: number; losses: number; draws: number; points: number }>();
  const bump = (k: BotKind, field: 'played' | 'wins' | 'losses' | 'draws' | 'points', n = 1): void => {
    const s = stats.get(k) ?? { played: 0, wins: 0, losses: 0, draws: 0, points: 0 };
    s[field] += n;
    stats.set(k, s);
  };

  let totalMs = 0;
  let decisions = 0;
  let domino = 0;
  let gaple = 0;
  let totalActions = 0;

  for (let r = 0; r < seeds.length; r++) {
    const kinds = LINEUP.map((_, seat) => LINEUP[(seat + r) % 4]);
    const { state, result, ms } = playRound(seeds[r], kinds, worlds, policy);
    totalMs += ms;
    totalActions += state.actions.length;
    if (result.reason === 'domino') domino++;
    if (result.gaple) gaple++;

    for (let seat = 0; seat < 4; seat++) {
      const kind = kinds[seat];
      const team = seat % 2;
      bump(kind, 'played');
      if (result.winnerTeam === null) bump(kind, 'draws');
      else if (result.winnerTeam === team) {
        bump(kind, 'wins');
        bump(kind, 'points', result.points);
      } else bump(kind, 'losses');
    }
  }

  console.log(`Ronde: ${seeds.length} | dunia per langkah: ${worlds}`);
  if (policy !== DEFAULT_POLICY) console.log(`Bobot kebijakan: ${JSON.stringify(policy)}`);
  console.log(`Domino: ${domino} | Gaple: ${gaple} | rata-rata aksi per ronde: ${(totalActions / seeds.length).toFixed(1)}`);
  console.log(`Waktu rata-rata per ronde: ${(totalMs / seeds.length).toFixed(1)} ms\n`);
  console.log('Bot         Main   Menang   Kalah   Seri   Win-rate   Poin/ronde');
  for (const [kind, s] of stats) {
    const rate = ((s.wins / s.played) * 100).toFixed(1).padStart(6);
    console.log(
      `${kind.padEnd(10)} ${String(s.played).padStart(5)} ${String(s.wins).padStart(7)} ${String(s.losses).padStart(7)} ${String(s.draws).padStart(6)} ${rate}% ${(s.points / s.played).toFixed(2).padStart(11)}`,
    );
  }
  decisions = totalActions;
  void decisions;
}

main();
