import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/engine/rng';
import {
  applyAction,
  createRound,
  dealHands,
  forbidMasks,
  handPips,
  hasLegalMove,
  isLegalMove,
  legalMoves,
  pickFirstStarter,
  playableTiles,
  replayRound,
  type Action,
} from '../src/engine/round';
import { DEFAULT_RULES } from '../src/engine/scoring';
import { ALL_TILE_IDS, doubleOf, tileId } from '../src/engine/tiles';

const T = tileId;

/** Ronde buatan: 4 pemain, 2 kartu each. */
function scripted() {
  const hands = [
    [T(0, 1), T(1, 1)],
    [T(1, 2), T(2, 2)],
    [T(2, 3), T(3, 3)],
    [T(3, 0), T(4, 4)],
  ];
  return { hands, setup: { hands, starter: 0, rules: DEFAULT_RULES } };
}

/** Sama seperti scripted(), tetapi kursi 3 punya 0-4 sehingga masih bisa main setelah 3 pass. */
function resettable() {
  const hands = [
    [T(0, 1), T(1, 1)],
    [T(1, 2), T(2, 2)],
    [T(2, 3), T(3, 3)],
    [T(3, 0), T(0, 4), T(4, 4)],
  ];
  return { hands, setup: { hands, starter: 0, rules: DEFAULT_RULES } };
}

describe('pembagian kartu', () => {
  it('membagikan 7 kartu ke 4 pemain (28 kartu, tanpa duplikat)', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const hands = dealHands(mulberry32(seed));
      expect(hands).toHaveLength(4);
      for (const h of hands) expect(h).toHaveLength(7);
      const all = hands.flat().sort((a, b) => a - b);
      expect(all).toEqual([...ALL_TILE_IDS]);
    }
  });

  it('pembuka ronde pertama adalah pemilik 6-6', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const hands = dealHands(mulberry32(seed));
      const starter = pickFirstStarter(hands, DEFAULT_RULES);
      expect(hands[starter]).toContain(doubleOf(6));
    }
  });

  it('aturan kartu tertinggi memilih pemilik kartu dengan pip terbanyak', () => {
    const hands = [
      [T(0, 1)],
      [T(5, 6)], // 11 pip
      [T(2, 2)],
      [T(6, 6)], // 12 pip
    ];
    expect(pickFirstStarter(hands, { ...DEFAULT_RULES, firstStarter: 'highest-tile' })).toBe(3);
  });
});

describe('sistem giliran dan langkah legal', () => {
  it('pembuka wajib memainkan 6-6 bila aturannya begitu', () => {
    const hands = dealHands(mulberry32(7));
    const starter = pickFirstStarter(hands, DEFAULT_RULES);
    const round = createRound({ hands, starter, rules: DEFAULT_RULES, forcedOpening: doubleOf(6) });
    expect(legalMoves(round, starter)).toEqual([{ tile: doubleOf(6), side: 'start' }]);
    expect(legalMoves(round, (starter + 1) % 4)).toEqual([]);

    const next = applyAction(round, { type: 'play', seat: starter, tile: doubleOf(6), side: 'start' });
    expect(next.forcedOpening).toBeNull();
    expect(next.leftEnd).toBe(6);
    expect(next.rightEnd).toBe(6);
    expect(next.turn).toBe((starter + 1) % 4);
    expect(next.hands[starter]).toHaveLength(6);
    expect(next.hands[(starter + 1) % 4]).toHaveLength(7);
  });

  it('tanpa aturan wajib, pembuka bebas memainkan kartu mana pun', () => {
    const { setup } = scripted();
    const round = createRound(setup);
    expect(legalMoves(round, 0)).toHaveLength(2);
    expect(playableTiles(round, 0)).toEqual([T(0, 1), T(1, 1)]);
  });

  it('kartu yang cocok dengan kedua ujung punya dua pilihan sisi', () => {
    let round = createRound(scripted().setup);
    round = applyAction(round, { type: 'play', seat: 0, tile: T(0, 1), side: 'start' }); // ujung 0 | 1
    round = applyAction(round, { type: 'play', seat: 1, tile: T(1, 2), side: 'right' }); // ujung 0 | 2
    const moves = legalMoves(round, 2);
    expect(moves).toEqual([{ tile: T(2, 3), side: 'right' }]);
    expect(isLegalMove(round, 2, { tile: T(2, 3), side: 'left' })).toBe(false);
  });

  it('ujung sama: pemain boleh memasang di sisi kanan', () => {
    const rules = { firstStarter: 'double-six' as const, forceDoubleSixOpening: true, blockedScore: 'difference' as const, gapleBonus: true };
    let round = createRound({ hands: [[T(6, 6), T(0, 1)], [T(1, 6)], [T(2, 3)], [T(4, 5)]], starter: 0, rules, forcedOpening: T(6, 6) });
    round = applyAction(round, { type: 'play', seat: 0, tile: T(6, 6), side: 'start' }); // ujung 6 | 6
    expect(legalMoves(round, 1)).toEqual([{ tile: T(1, 6), side: 'left' }]);
    expect(isLegalMove(round, 1, { tile: T(1, 6), side: 'right' })).toBe(true);
    const right = applyAction(round, { type: 'play', seat: 1, tile: T(1, 6), side: 'right' });
    expect(right.leftEnd).toBe(6);
    expect(right.rightEnd).toBe(1);
    expect(right.chain[1]).toEqual({ id: T(1, 6), left: 6, right: 1 });
    expect(right.hands[1]).toEqual([]);
    // kartu yang tidak cocok tetap ditolak di sisi mana pun
    expect(isLegalMove(round, 1, { tile: T(6, 6), side: 'right' })).toBe(false);
  });

  it('menolak aksi tidak sah', () => {
    const round = createRound(scripted().setup);
    expect(() => applyAction(round, { type: 'play', seat: 1, tile: T(1, 2), side: 'start' })).toThrow(/giliran/);
    expect(() => applyAction(round, { type: 'play', seat: 0, tile: T(1, 2), side: 'start' })).toThrow(/tidak sah/);
    expect(() => applyAction(round, { type: 'pass', seat: 0 })).toThrow(/pass/);
    expect(hasLegalMove(round, 0)).toBe(true);
  });

  it('state tidak berubah saat aksi ditolak', () => {
    const round = createRound(scripted().setup);
    const before = JSON.stringify(round);
    expect(() => applyAction(round, { type: 'pass', seat: 0 })).toThrow();
    expect(JSON.stringify(round)).toBe(before);
  });
});

describe('pass dan meja macet', () => {
  it('pass hanya boleh bila tidak ada langkah legal', () => {
    let round = createRound(scripted().setup);
    round = applyAction(round, { type: 'play', seat: 0, tile: T(0, 1), side: 'start' });
    round = applyAction(round, { type: 'play', seat: 1, tile: T(1, 2), side: 'right' });
    round = applyAction(round, { type: 'play', seat: 2, tile: T(2, 3), side: 'right' });
    round = applyAction(round, { type: 'play', seat: 3, tile: T(3, 0), side: 'right' }); // ujung 0 | 0
    expect(round.leftEnd).toBe(0);
    expect(round.rightEnd).toBe(0);
    expect(hasLegalMove(round, 0)).toBe(false);

    round = applyAction(round, { type: 'pass', seat: 0 });
    expect(round.turn).toBe(1);
    expect(round.passStreak).toBe(1);
    round = applyAction(round, { type: 'pass', seat: 1 });
    round = applyAction(round, { type: 'pass', seat: 2 });
    expect(round.status).toBe('playing');
    round = applyAction(round, { type: 'pass', seat: 3 });

    expect(round.status).toBe('finished');
    expect(round.result).not.toBeNull();
    expect(round.result!.reason).toBe('blocked');
    expect(round.result!.winnerTeam).toBe(0);
    expect(round.result!.winnerSeat).toBe(0);
    expect(round.result!.points).toBe(4); // tim 1 = 4 + 8, tim 0 = 2 + 6
    expect(() => applyAction(round, { type: 'pass', seat: 0 })).toThrow(/selesai/);
  });

  it('pass berturut-turut direset oleh langkah main', () => {
    let round = createRound(resettable().setup);
    round = applyAction(round, { type: 'play', seat: 0, tile: T(0, 1), side: 'start' });
    round = applyAction(round, { type: 'play', seat: 1, tile: T(1, 2), side: 'right' });
    round = applyAction(round, { type: 'play', seat: 2, tile: T(2, 3), side: 'right' });
    round = applyAction(round, { type: 'play', seat: 3, tile: T(3, 0), side: 'right' }); // ujung 0 | 0
    round = applyAction(round, { type: 'pass', seat: 0 });
    round = applyAction(round, { type: 'pass', seat: 1 });
    round = applyAction(round, { type: 'pass', seat: 2 });
    expect(round.passStreak).toBe(3);
    round = applyAction(round, { type: 'play', seat: 3, tile: T(0, 4), side: 'left' }); // ujung 4 | 0
    expect(round.passStreak).toBe(0);
    expect(round.status).toBe('playing');
    expect(round.turn).toBe(0);
  });

  it('mencatat informasi pass sebagai bitmask', () => {
    let round = createRound(resettable().setup);
    round = applyAction(round, { type: 'play', seat: 0, tile: T(0, 1), side: 'start' });
    round = applyAction(round, { type: 'play', seat: 1, tile: T(1, 2), side: 'right' });
    round = applyAction(round, { type: 'play', seat: 2, tile: T(2, 3), side: 'right' });
    round = applyAction(round, { type: 'play', seat: 3, tile: T(3, 0), side: 'right' }); // ujung 0 | 0
    round = applyAction(round, { type: 'pass', seat: 0 });
    round = applyAction(round, { type: 'pass', seat: 1 });
    round = applyAction(round, { type: 'pass', seat: 2 });
    round = applyAction(round, { type: 'play', seat: 3, tile: T(0, 4), side: 'left' }); // ujung 4 | 0
    round = applyAction(round, { type: 'pass', seat: 0 });
    round = applyAction(round, { type: 'pass', seat: 1 });
    const masks = forbidMasks(round.passLog);
    expect(masks[0]).toBe((1 << 0) | (1 << 4));
    expect(masks[1]).toBe((1 << 0) | (1 << 4));
    expect(masks[2]).toBe(1 << 0);
    expect(masks[3]).toBe(0);
  });
});

describe('menang (domino)', () => {
  it('pemain yang menghabiskan tangan menang; poin = pip lawan', () => {
    const hands = [[T(0, 1)], [T(1, 1), T(2, 2)], [T(2, 3), T(3, 3)], [T(3, 0), T(4, 4)]];
    const round = createRound({ hands, starter: 0, rules: DEFAULT_RULES });
    const done = applyAction(round, { type: 'play', seat: 0, tile: T(0, 1), side: 'start' });
    expect(done.status).toBe('finished');
    expect(done.result!.reason).toBe('domino');
    expect(done.result!.winnerSeat).toBe(0);
    expect(done.result!.winnerTeam).toBe(0);
    expect(done.result!.points).toBe(2 + 4 + 3 + 8); // kursi 1 + kursi 3
    expect(done.result!.gaple).toBe(false);
  });

  it('menang gaple (kedua ujung sama) mendapat poin ganda', () => {
    const hands = [[T(1, 1)], [T(1, 2), T(2, 2)], [T(2, 3), T(3, 3)], [T(3, 0), T(4, 4)]];
    const round = createRound({ hands, starter: 0, rules: DEFAULT_RULES });
    const done = applyAction(round, { type: 'play', seat: 0, tile: T(1, 1), side: 'start' });
    expect(done.result!.gaple).toBe(true);
    expect(done.result!.points).toBe(2 * (3 + 4 + 3 + 8)); // kursi 1 + kursi 3
  });

  it('menang di tengah permainan', () => {
    let round = createRound(scripted().setup);
    round = applyAction(round, { type: 'play', seat: 0, tile: T(0, 1), side: 'start' });
    round = applyAction(round, { type: 'play', seat: 1, tile: T(1, 2), side: 'right' });
    round = applyAction(round, { type: 'play', seat: 2, tile: T(2, 3), side: 'right' });
    round = applyAction(round, { type: 'play', seat: 3, tile: T(3, 0), side: 'right' }); // ujung 0 | 0
    round = applyAction(round, { type: 'pass', seat: 0 });
    round = applyAction(round, { type: 'pass', seat: 1 });
    round = applyAction(round, { type: 'pass', seat: 2 });
    round = applyAction(round, { type: 'pass', seat: 3 }); // macet
    expect(round.result!.reason).toBe('blocked');

    // lanjutkan dari state macet tidak boleh; buat ronde baru untuk domino
    const hands = [
      [T(0, 1), T(1, 1)],
      [T(1, 2), T(2, 2)],
      [T(2, 3), T(3, 3)],
      [T(3, 0), T(0, 0)],
    ];
    let r2 = createRound({ hands, starter: 0, rules: DEFAULT_RULES });
    r2 = applyAction(r2, { type: 'play', seat: 0, tile: T(0, 1), side: 'start' });
    r2 = applyAction(r2, { type: 'play', seat: 1, tile: T(1, 2), side: 'right' });
    r2 = applyAction(r2, { type: 'play', seat: 2, tile: T(2, 3), side: 'right' });
    r2 = applyAction(r2, { type: 'play', seat: 3, tile: T(3, 0), side: 'right' }); // ujung 0 | 0
    r2 = applyAction(r2, { type: 'pass', seat: 0 });
    r2 = applyAction(r2, { type: 'pass', seat: 1 });
    r2 = applyAction(r2, { type: 'pass', seat: 2 });
    r2 = applyAction(r2, { type: 'play', seat: 3, tile: T(0, 0), side: 'left' });
    expect(r2.status).toBe('finished');
    expect(r2.result!.reason).toBe('domino');
    expect(r2.result!.winnerTeam).toBe(1);
    expect(r2.result!.gaple).toBe(true);
    expect(r2.result!.points).toBe(2 * (2 + 6)); // pip sisa kursi 0 (1-1) + kursi 2 (3-3)
  });
});

describe('riwayat dan undo', () => {
  it('replay menghasilkan state yang sama dengan penerapan berurutan', () => {
    const { setup } = scripted();
    const actions: Action[] = [
      { type: 'play', seat: 0, tile: T(0, 1), side: 'start' },
      { type: 'play', seat: 1, tile: T(1, 2), side: 'right' },
      { type: 'play', seat: 2, tile: T(2, 3), side: 'right' },
      { type: 'play', seat: 3, tile: T(3, 0), side: 'right' },
      { type: 'pass', seat: 0 },
      { type: 'pass', seat: 1 },
    ];
    let state = createRound(setup);
    const snapshots = [state];
    for (const a of actions) {
      state = applyAction(state, a);
      snapshots.push(state);
    }
    expect(replayRound(setup, actions)).toEqual(state);

    // undo = replay tanpa aksi terakhir
    expect(replayRound(setup, actions.slice(0, -1))).toEqual(snapshots[snapshots.length - 2]);
    expect(replayRound(setup, [])).toEqual(snapshots[0]);
  });

  it('handPips menghitung jumlah pip', () => {
    expect(handPips([T(0, 1), T(6, 6)])).toBe(13);
    expect(handPips([])).toBe(0);
  });
});
