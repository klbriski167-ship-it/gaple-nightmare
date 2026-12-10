import { describe, expect, it } from 'vitest';
import { beliefFromRound, type BeliefState } from '../src/engine/belief';
import { chooseMoveSync, type BotKind } from '../src/engine/bots';
import { runNightmareSync } from '../src/engine/nightmare';
import { DEFAULT_POLICY, policyPick, policyScore, probHas } from '../src/engine/policy';
import { mulberry32 } from '../src/engine/rng';
import { applyAction, createRound, dealHands, legalMoves, pickFirstStarter, type RoundState } from '../src/engine/round';
import { sampleDeal } from '../src/engine/sampling';
import { DEFAULT_RULES } from '../src/engine/scoring';
import { createPublicSim, createWorldSim, encodeMove } from '../src/engine/sim';
import { ALL_TILE_IDS, doubleOf, tileId } from '../src/engine/tiles';

const T = tileId;
const FIXED = { minWorlds: 60, maxWorlds: 60, now: () => 0 };

function freshRound(seed: number): RoundState {
  const hands = dealHands(mulberry32(seed));
  const starter = pickFirstStarter(hands, DEFAULT_RULES);
  return createRound({ hands, starter, rules: DEFAULT_RULES, forcedOpening: doubleOf(6) });
}

/** Posisi uji: ujung meja 1 | 2, tangan saya bisa main 1-6 (kiri) atau 2-3 (kanan). */
function scenario(forbid: number[]): BeliefState {
  const hand = [T(1, 6), T(2, 3), T(0, 3), T(4, 5)];
  const others = [
    [T(0, 1), T(1, 1), T(1, 2), T(1, 5)],
    [T(0, 6), T(2, 6), T(3, 6), T(1, 4)],
    [T(0, 4), T(2, 4), T(2, 5), T(3, 5)],
  ];
  const held = new Set([...hand, ...others.flat()]);
  return {
    seat: 0,
    hand,
    sizes: [4, 4, 4, 4],
    left: 1,
    right: 2,
    played: ALL_TILE_IDS.filter((t) => !held.has(t)),
    forbid,
    forcedOpening: -1,
    rules: DEFAULT_RULES,
  };
}

describe('probHas (peluang hipergeometrik)', () => {
  it('menghitung peluang memiliki setidaknya satu kartu', () => {
    expect(probHas(10, 3, 1)).toBeCloseTo(0.3, 10);
    expect(probHas(10, 3, 2)).toBeCloseTo(1 - (7 / 10) * (6 / 9), 10);
    expect(probHas(10, 3, 5)).toBeCloseTo(1 - (7 / 10) * (6 / 9) * (5 / 8) * (4 / 7) * (3 / 6), 10);
  });

  it('menangani kasus batas', () => {
    expect(probHas(10, 0, 5)).toBe(0);
    expect(probHas(10, 3, 0)).toBe(0);
    expect(probHas(5, 5, 2)).toBe(1);
    expect(probHas(5, 4, 2)).toBe(1);
    expect(probHas(4, 2, 4)).toBe(1);
  });
});

describe('sampling dunia', () => {
  const rng = mulberry32(12345);

  it('membagi kartu sesuai jumlah kartu tiap pemain', () => {
    const unseen = ALL_TILE_IDS.slice(0, 21);
    const deal = sampleDeal(unseen, [0, 7, 7, 7], [0, 0, 0, 0], rng);
    expect(deal).not.toBeNull();
    expect(deal![0]).toHaveLength(0);
    expect(deal![1]).toHaveLength(7);
    expect(deal![2]).toHaveLength(7);
    expect(deal![3]).toHaveLength(7);
    expect([...deal!.flat()].sort((a, b) => a - b)).toEqual([...unseen].sort((a, b) => a - b));
  });

  it('menghormati informasi pass', () => {
    const unseen = ALL_TILE_IDS.slice(0, 21);
    const forbid = [0, (1 << 3) | (1 << 6), 1 << 0, 1 << 5];
    for (let i = 0; i < 300; i++) {
      const deal = sampleDeal(unseen, [0, 7, 7, 7], forbid, rng)!;
      expect(deal[1].some((t) => t === T(3, 3) || t === T(3, 6) || t === T(0, 3) || t === T(1, 3) || t === T(2, 3) || t === T(3, 4) || t === T(3, 5) || t === T(4, 6) || t === T(5, 6) || t === T(6, 6))).toBe(false);
      expect(deal[2].some((t) => t === T(0, 0) || t === T(0, 1) || t === T(0, 2) || t === T(0, 3) || t === T(0, 4) || t === T(0, 5) || t === T(0, 6))).toBe(false);
      expect(deal[3].some((t) => t === T(0, 5) || t === T(1, 5) || t === T(2, 5) || t === T(3, 5) || t === T(4, 5) || t === T(5, 5) || t === T(5, 6))).toBe(false);
    }
  });

  it('menolak data yang tidak mungkin', () => {
    const unseen = ALL_TILE_IDS.slice(0, 21);
    expect(sampleDeal(unseen, [0, 7, 7, 6], [0, 0, 0, 0], rng)).toBeNull();
    // hanya satu kartu, tetapi pemain itu diketahui tidak punya nilai kartu tersebut
    expect(sampleDeal([T(6, 6)], [0, 1, 0, 0], [0, 1 << 6, 0, 0], rng)).toBeNull();
    expect(sampleDeal([T(6, 6)], [0, 1, 0, 0], [0, 0, 0, 0], rng)).not.toBeNull();
  });

  it('dunia menyertakan tangan pemilik yang sebenarnya', () => {
    const belief = scenario([0, 0, 0, 0]);
    const unseen = ALL_TILE_IDS.filter((t) => !belief.hand.includes(t) && !belief.played.includes(t));
    const deal = sampleDeal(unseen, [0, 4, 4, 4], belief.forbid, rng)!;
    const sim = createWorldSim(belief, deal);
    expect(sim.hands[0]).toEqual(belief.hand);
    expect(sim.held).toBe(16);
    const all = sim.hands.flat();
    expect(all).toHaveLength(16);
    for (let v = 0; v <= 6; v++) {
      // valueCount[v] = jumlah kartu yang masih dipegang dan memuat nilai v
      expect(sim.valueCount[v]).toBe(all.filter((t) => t === T(v, v) || t === T(0, v) || t === T(1, v) || t === T(2, v) || t === T(3, v) || t === T(4, v) || t === T(5, v) || t === T(6, v)).length);
    }
  });
});

describe('kebijakan heuristik', () => {
  it('memilih langkah yang menghabiskan tangan', () => {
    const belief = scenario([0, 0, 0, 0]);
    const sim = createPublicSim({ ...belief, hand: [T(1, 6)] });
    expect(policyPick(sim, mulberry32(1))).toBe(encodeMove(T(1, 6), 'left'));
  });

  it('pass bila tidak ada langkah legal', () => {
    const belief = scenario([0, 0, 0, 0]);
    const sim = createPublicSim({ ...belief, hand: [T(0, 3), T(4, 5)] });
    expect(policyPick(sim, mulberry32(1))).toBe(-1);
  });

  it('lebih suka memblokir ujung yang diketahui tidak dimiliki lawan', () => {
    const plain = createPublicSim(scenario([0, 0, 0, 0]));
    const informed = createPublicSim(scenario([0, 1 << 6, 0, 1 << 6]));
    const block = encodeMove(T(1, 6), 'left'); // ujung baru 6 | 2
    const other = encodeMove(T(2, 3), 'right'); // ujung baru 1 | 3

    const plainBlock = policyScore(plain, 0, block);
    const informedBlock = policyScore(informed, 0, block);
    const informedOther = policyScore(informed, 0, other);

    expect(informedBlock).toBeGreaterThan(plainBlock + 0.5);
    expect(informedBlock).toBeGreaterThan(informedOther);
    expect(policyScore(informed, 0, other)).toBeCloseTo(policyScore(plain, 0, other), 10);
    // peluang lawan memiliki 6 = 0 setelah mereka pass di ujung 6
    expect(informed.valueCount[6]).toBeGreaterThan(0);
  });

  it('tanpa derau, kebijakan memilih salah satu langkah legal', () => {
    const sim = createPublicSim(scenario([0, 0, 0, 0]));
    const code = policyPick(sim, mulberry32(9), { ...DEFAULT_POLICY, noise: 0 });
    expect([encodeMove(T(1, 6), 'left'), encodeMove(T(2, 3), 'right')]).toContain(code);
  });
});

describe('AI Nightmare', () => {
  it('mengembalikan langkah legal di berbagai posisi', () => {
    for (let seed = 1; seed <= 12; seed++) {
      let round = freshRound(seed);
      for (let step = 0; step < 12 && round.status === 'playing'; step++) {
        const seat = round.turn;
        const move = chooseMoveSync(round, seat, 'nightmare', { seed: seed * 100 + step, nightmare: FIXED });
        if (move) {
          expect(legalMoves(round, seat)).toContainEqual(move);
          round = applyAction(round, { type: 'play', seat, tile: move.tile, side: move.side });
        } else {
          expect(legalMoves(round, seat)).toHaveLength(0);
          round = applyAction(round, { type: 'pass', seat });
        }
      }
    }
  });

  it('menghormati kartu pembuka wajib', () => {
    const round = freshRound(3);
    const result = runNightmareSync(beliefFromRound(round, round.turn), { seed: 1, ...FIXED });
    expect(result.status).toBe('ok');
    expect(result.best!.move).toEqual({ tile: doubleOf(6), side: 'start' });
  });

  it('melapor "no-move" bila harus pass', () => {
    const belief = scenario([0, 0, 0, 0]);
    const result = runNightmareSync({ ...belief, hand: [T(0, 3), T(4, 5)] }, { seed: 1, ...FIXED });
    expect(result.status).toBe('no-move');
    expect(result.best).toBeNull();
    expect(result.moves).toHaveLength(0);
  });

  it('melapor data tidak konsisten tanpa menjalankan simulasi', () => {
    const belief = scenario([0, 0, 0, 0]);
    const result = runNightmareSync({ ...belief, sizes: [4, 5, 4, 4] }, { seed: 1, ...FIXED });
    expect(result.status).toBe('inconsistent');
    expect(result.worlds).toBe(0);
    expect(result.problems.length).toBeGreaterThan(0);
    // tetap memberi peringkat heuristik
    expect(result.moves).toHaveLength(2);
  });

  it('deterministik untuk seed yang sama', () => {
    const belief = scenario([0, 0, 0, 0]);
    const a = runNightmareSync(belief, { seed: 77, ...FIXED });
    const b = runNightmareSync(belief, { seed: 77, ...FIXED });
    expect(a).toEqual(b);
    const c = runNightmareSync(belief, { seed: 78, ...FIXED });
    expect(c.worlds).toBe(a.worlds);
    expect(c.moves.map((m) => m.mean)).not.toEqual(a.moves.map((m) => m.mean));
  });

  it('statistik peluang dan alasan memakai informasi pass', () => {
    const belief = scenario([0, 1 << 6, 0, 1 << 6]);
    const result = runNightmareSync(belief, { seed: 5, ...FIXED });
    expect(result.status).toBe('ok');
    expect(result.worlds).toBe(60);
    const block = result.moves.find((m) => m.move.tile === T(1, 6))!;
    expect(block.details.newLeft).toBe(6);
    expect(block.details.opponentChance[0]).toBe(0);
    expect(block.reasons).toContainEqual({ kind: 'block', value: 6, seats: [1, 3] });
    expect(block.winRate + block.lossRate + block.drawRate).toBeCloseTo(1, 10);
    // langkah yang langsung habis tangan selalu menjadi yang teratas
    const win = runNightmareSync({ ...belief, hand: [T(1, 6)] }, { seed: 5, ...FIXED });
    expect(win.best!.reasons[0].kind).toBe('win');
  });

  it('batas kandidat tidak membuang langkah menang', () => {
    const belief = scenario([0, 0, 0, 0]);
    const result = runNightmareSync(belief, { seed: 5, maxCandidates: 1, ...FIXED });
    expect(result.moves).toHaveLength(1);
  });
});

function playMatch(kinds: BotKind[], rounds: number, seedBase: number): Record<string, { played: number; wins: number }> {
  const stats: Record<string, { played: number; wins: number }> = {};
  for (let r = 0; r < rounds; r++) {
    const lineup = kinds.map((_, seat) => kinds[(seat + r) % 4]);
    const seed = seedBase + r;
    const hands = dealHands(mulberry32(seed));
    let round = createRound({ hands, starter: pickFirstStarter(hands, DEFAULT_RULES), rules: DEFAULT_RULES });
    while (round.status === 'playing') {
      const seat = round.turn;
      const move = chooseMoveSync(round, seat, lineup[seat], {
        seed: seed * 31 + round.actions.length,
        nightmare: FIXED,
      });
      round = applyAction(round, move ? { type: 'play', seat, tile: move.tile, side: move.side } : { type: 'pass', seat });
    }
    for (let seat = 0; seat < 4; seat++) {
      const s = (stats[lineup[seat]] ??= { played: 0, wins: 0 });
      s.played++;
      if (round.result!.winnerTeam === seat % 2) s.wins++;
    }
  }
  return stats;
}

describe('kekuatan AI (self-play)', () => {
  it('Nightmare mengalahkan bot acak', () => {
    const stats = playMatch(['nightmare', 'random', 'nightmare', 'random'], 120, 5000);
    const rate = stats.nightmare.wins / stats.nightmare.played;
    expect(rate).toBeGreaterThan(0.6);
  });

  it('Nightmare mengalahkan bot heuristik', () => {
    const stats = playMatch(['nightmare', 'greedy', 'nightmare', 'greedy'], 60, 7000);
    const rate = stats.nightmare.wins / stats.nightmare.played;
    expect(rate).toBeGreaterThan(0.55);
  });
});
