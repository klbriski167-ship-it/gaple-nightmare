/**
 * AI Nightmare — fondasi.
 *
 * Gagasan utamanya adalah *determinized Monte Carlo* (setara ISMCTS satu lapis):
 *
 *  1. Dari sudut pandang pemain, kartu lawan tidak diketahui. Yang diketahui hanya
 *     jumlah kartu mereka, kartu yang sudah keluar, dan informasi dari pass.
 *  2. Sampel banyak "dunia": pembagian kartu yang belum terlihat ke tangan lawan
 *     yang konsisten dengan semua informasi itu (`sampling.ts`).
 *  3. Di setiap dunia, coba setiap langkah kandidat lalu mainkan sisa ronde dengan
 *     kebijakan heuristik (`policy.ts`) sampai selesai.
 *  4. Rata-ratakan hasil (selisih poin tim) untuk tiap kandidat. Langkah dengan
 *     rata-rata terbaik dipilih.
 *
 * Karena yang dievaluasi adalah hasil akhir ronde di banyak dunia, AI ini otomatis
 * belajar hal-hal strategis: kapan memblokir lawan, kapan membuka jalan untuk partner,
 * dan kapan membuang pip besar — tanpa aturan if-else untuk setiap kasus.
 *
 * Pengembangan lanjutan ada di README (bagian "Roadmap AI").
 */

import { beliefMoves, checkBelief, unseenTiles, type BeliefState } from './belief';
import type { Move } from './board';
import { explainMove, type Reason } from './explain';
import {
  DEFAULT_POLICY,
  dominoValue,
  policyDetails,
  rollout,
  type MoveDetails,
  type PolicyWeights,
} from './policy';
import { mulberry32, type Rng } from './rng';
import { sampleDeal } from './sampling';
import { cloneSim, createPublicSim, createWorldSim, encodeMove, simPlay } from './sim';

export interface NightmareOptions {
  /** Batas waktu pencarian (ms). */
  timeBudgetMs: number;
  /** Minimal dunia yang disampel sebelum batas waktu mulai berlaku. */
  minWorlds: number;
  /** Batas atas jumlah dunia. */
  maxWorlds: number;
  /** Jumlah kandidat langkah yang dievaluasi (diurutkan dulu dengan heuristik). */
  maxCandidates: number;
  /** Seed PRNG agar hasil bisa direproduksi. */
  seed: number;
  /** Bobot kebijakan rollout (default: DEFAULT_POLICY). */
  policy?: PolicyWeights;
  /** Sumber waktu (default: performance.now). */
  now?: () => number;
}

export const DEFAULT_NIGHTMARE: NightmareOptions = {
  timeBudgetMs: 500,
  minWorlds: 400,
  maxWorlds: 8000,
  maxCandidates: 14,
  seed: 1,
};

export type SearchStatus =
  /** Pencarian berjalan normal. */
  | 'ok'
  /** Tidak ada langkah legal: pemain harus pass. */
  | 'no-move'
  /** Data tidak konsisten (jumlah kartu tidak cocok dengan 28 kartu). */
  | 'inconsistent';

export interface MoveEvaluation {
  move: Move;
  /** Skor heuristik kebijakan (pra-peringkat). */
  heuristic: number;
  /** Rata-rata selisih poin tim dari simulasi (positif = menguntungkan). */
  mean: number;
  winRate: number;
  lossRate: number;
  drawRate: number;
  /** Jumlah dunia yang dipakai untuk langkah ini. */
  worlds: number;
  details: MoveDetails;
  reasons: Reason[];
}

export interface SearchResult {
  status: SearchStatus;
  /** Kandidat diurutkan dari yang terbaik. */
  moves: MoveEvaluation[];
  best: MoveEvaluation | null;
  /** Jumlah dunia yang berhasil disampel. */
  worlds: number;
  elapsedMs: number;
  problems: string[];
}

interface Candidate {
  move: Move;
  code: number;
  heuristic: number;
  details: MoveDetails;
  reasons: Reason[];
  sum: number;
  wins: number;
  losses: number;
  draws: number;
}

const defaultNow = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class NightmareSearch {
  private readonly belief: BeliefState;
  private readonly opts: NightmareOptions;
  private readonly rng: Rng;
  private readonly now: () => number;
  private readonly weights: PolicyWeights;
  private readonly candidates: Candidate[] = [];
  private readonly unseen: number[];
  private readonly capacities: number[];
  private readonly rootTeam: number;
  private readonly problems: string[];
  private readonly startedAt: number;
  private worlds = 0;
  private consecutiveFailures = 0;
  private failed = false;

  constructor(belief: BeliefState, options: Partial<NightmareOptions> = {}) {
    this.belief = belief;
    this.opts = { ...DEFAULT_NIGHTMARE, ...options };
    this.rng = mulberry32(this.opts.seed);
    this.now = this.opts.now ?? defaultNow;
    this.weights = this.opts.policy ?? DEFAULT_POLICY;
    this.rootTeam = belief.seat & 1;
    this.startedAt = this.now();

    const report = checkBelief(belief);
    this.problems = report.problems;

    this.unseen = unseenTiles(belief);
    this.capacities = belief.sizes.map((n, i) => (i === belief.seat ? 0 : n));

    const sim = createPublicSim(belief);
    const moves = beliefMoves(belief);
    for (const move of moves) {
      const code = encodeMove(move.tile, move.side);
      const details = policyDetails(sim, belief.seat, code, this.weights);
      this.candidates.push({
        move,
        code,
        heuristic: details.score,
        details,
        reasons: explainMove(belief, details),
        sum: 0,
        wins: 0,
        losses: 0,
        draws: 0,
      });
    }
    this.candidates.sort((x, y) => y.heuristic - x.heuristic);
    if (this.candidates.length > this.opts.maxCandidates) {
      this.candidates.length = this.opts.maxCandidates;
    }
  }

  /** Jalankan sekitar `count` dunia. */
  step(count: number): void {
    if (this.failed) return;
    const { belief, rng, weights } = this;
    const rules = belief.rules;

    for (let i = 0; i < count; i++) {
      if (this.worlds >= this.opts.maxWorlds) return;
      const deal = sampleDeal(this.unseen, this.capacities, belief.forbid, rng);
      if (!deal) {
        // Tidak ada dunia yang konsisten (data salah, atau pemain mustahil punya kartu).
        if (++this.consecutiveFailures > 200) {
          this.failed = true;
          return;
        }
        continue;
      }
      this.consecutiveFailures = 0;
      const world = createWorldSim(belief, deal);

      for (const c of this.candidates) {
        const s = cloneSim(world);
        const seat = s.turn;
        simPlay(s, c.code);
        const value =
          s.hands[seat].length === 0 ? dominoValue(s, seat, this.rootTeam, rules) : rollout(s, this.rootTeam, rules, rng, weights);
        c.sum += value;
        if (value > 0) c.wins++;
        else if (value < 0) c.losses++;
        else c.draws++;
      }
      this.worlds++;
    }
  }

  elapsedMs(): number {
    return this.now() - this.startedAt;
  }

  done(): boolean {
    if (this.candidates.length === 0) return true;
    if (this.failed) return true;
    if (this.problems.length > 0) return true;
    if (this.worlds >= this.opts.maxWorlds) return true;
    return this.worlds >= this.opts.minWorlds && this.elapsedMs() >= this.opts.timeBudgetMs;
  }

  result(): SearchResult {
    const status: SearchStatus =
      this.candidates.length === 0 ? 'no-move' : this.problems.length > 0 || this.failed ? 'inconsistent' : 'ok';
    const problems = [...this.problems];
    if (this.failed) {
      problems.push('Tidak ditemukan pembagian kartu lawan yang konsisten dengan data (periksa jumlah kartu dan catatan pass).');
    }
    const worlds = this.worlds;

    const moves: MoveEvaluation[] = this.candidates.map((c) => ({
      move: c.move,
      heuristic: c.heuristic,
      mean: worlds > 0 ? c.sum / worlds : 0,
      winRate: worlds > 0 ? c.wins / worlds : 0,
      lossRate: worlds > 0 ? c.losses / worlds : 0,
      drawRate: worlds > 0 ? c.draws / worlds : 0,
      worlds,
      details: c.details,
      reasons: c.reasons,
    }));

    moves.sort((x, y) => {
      if (worlds > 0 && Math.abs(y.mean - x.mean) > 1e-9) return y.mean - x.mean;
      if (worlds > 0 && Math.abs(y.winRate - x.winRate) > 1e-9) return y.winRate - x.winRate;
      return y.heuristic - x.heuristic;
    });

    return {
      status,
      moves,
      best: moves[0] ?? null,
      worlds,
      elapsedMs: this.elapsedMs(),
      problems,
    };
  }
}

/** Pencarian sinkron (pengujian, benchmark). */
export function runNightmareSync(belief: BeliefState, options: Partial<NightmareOptions> = {}): SearchResult {
  const search = new NightmareSearch(belief, options);
  while (!search.done()) search.step(1);
  return search.result();
}

function yieldToMain(): Promise<void> {
  const g = globalThis as { scheduler?: { yield?: () => Promise<void> } };
  if (typeof g.scheduler?.yield === 'function') return g.scheduler.yield();
  return new Promise<void>((resolve) => {
    if (typeof MessageChannel !== 'undefined') {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        channel.port1.close();
        resolve();
      };
      channel.port2.postMessage(0);
    } else {
      setTimeout(resolve, 0);
    }
  });
}

/**
 * Pencarian asinkron untuk UI: tetap responsif karena menyerahkan kontrol
 * ke browser setiap beberapa milidetik.
 */
export async function runNightmareAsync(belief: BeliefState, options: Partial<NightmareOptions> = {}): Promise<SearchResult> {
  const search = new NightmareSearch(belief, options);
  let lastYield = defaultNow();
  while (!search.done()) {
    search.step(4);
    if (defaultNow() - lastYield >= 12) {
      await yieldToMain();
      lastYield = defaultNow();
    }
  }
  return search.result();
}
