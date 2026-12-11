import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  advisorAddPass,
  advisorAddPlay,
  advisorBelief,
  advisorPlaySides,
  advisorSetHand,
  advisorSetSize,
  advisorSetTurn,
  advisorTable,
  emptyAdvisor,
  type AdvisorState,
} from '../engine/advisor';
import { checkBelief, unseenTiles } from '../engine/belief';
import { placeTile, type MoveSide } from '../engine/board';
import { runNightmareAsync, type SearchResult } from '../engine/nightmare';
import { ALL_TILE_IDS, TILE_MASK, maskToValues, tileLabel } from '../engine/tiles';
import { ChainBoard } from '../components/ChainBoard';
import { RecommendationList } from '../components/RecommendationList';
import { SoundToggle } from '../components/SoundToggle';
import { TileView } from '../components/TileView';
import { ADVISOR_SEAT_NAMES, percent, sideLabel } from '../lib/format';
import { playTileSound } from '../lib/sound';
import { KEYS, load, save } from '../lib/storage';

function loadAdvisor(): AdvisorState {
  const v = load<AdvisorState | null>(KEYS.advisor, null);
  if (
    !v ||
    !Array.isArray(v.hand) ||
    !Array.isArray(v.sizes) ||
    v.sizes.length !== 3 ||
    !Array.isArray(v.entries) ||
    typeof v.turn !== 'number'
  ) {
    return emptyAdvisor();
  }
  return v;
}

/** Seed stabil: posisi yang sama menghasilkan rekomendasi yang sama. */
function hashState(s: AdvisorState): number {
  let h = 2166136261;
  const text = JSON.stringify([s.hand, s.sizes, s.entries, s.turn]);
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

interface Message {
  text: string;
  tone: 'warn' | 'info' | 'ok';
}

const SEAT_ROLE = ['Anda', 'Lawan', 'Partner', 'Lawan'];

export function AdvisorScreen({ onExit, sound, onSoundChange }: { onExit: () => void; sound: boolean; onSoundChange: (on: boolean) => void }) {
  const [hist, setHist] = useState<{ current: AdvisorState; past: AdvisorState[] }>(() => ({ current: loadAdvisor(), past: [] }));
  const [mode, setMode] = useState<'hand' | 'log'>(() => (loadAdvisor().hand.length >= 7 ? 'log' : 'hand'));
  const [actor, setActor] = useState<number>(0);
  const [unknownActor, setUnknownActor] = useState(false);
  const [pending, setPending] = useState<{ tile: number; sides: MoveSide[] } | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const requestRef = useRef(0);

  const state = hist.current;
  const table = useMemo(() => advisorTable(state), [state]);
  const belief = useMemo(() => advisorBelief(state), [state]);
  const report = useMemo(() => checkBelief(belief), [belief]);
  const unseen = useMemo(() => unseenTiles(belief), [belief]);
  const blocked = table.passStreak >= 4;
  const effectiveActor: number | null = unknownActor ? null : actor;

  useEffect(() => {
    save(KEYS.advisor, state);
  }, [state]);

  const commit = useCallback((next: AdvisorState) => {
    setHist((h) => ({ current: next, past: [...h.past.slice(-79), h.current] }));
    setPending(null);
    setMessage(null);
  }, []);

  const undo = (): void => {
    setHist((h) => (h.past.length > 0 ? { current: h.past[h.past.length - 1], past: h.past.slice(0, -1) } : h));
    setPending(null);
    setMessage(null);
    setConfirmReset(false);
  };

  // Hitung rekomendasi otomatis setiap kali posisi berubah (hanya saat giliran pemain).
  useEffect(() => {
    const request = ++requestRef.current;
    setResult(null);
    if (state.turn !== 0 || belief.hand.length === 0) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = window.setTimeout(() => {
      void (async () => {
        const res = await runNightmareAsync(belief, { seed: hashState(state), timeBudgetMs: 650, minWorlds: 300 });
        if (requestRef.current !== request) return;
        setResult(res);
        setLoading(false);
      })();
    }, 220);
    return () => window.clearTimeout(timer);
  }, [belief, state]);

  const toggleHandTile = (tile: number): void => {
    if (table.played.includes(tile)) {
      setMessage({ text: `Kartu ${tileLabel(tile)} sudah ada di meja.`, tone: 'warn' });
      return;
    }
    const has = state.hand.includes(tile);
    if (!has && state.hand.length >= 7) {
      setMessage({ text: 'Maksimal 7 kartu di tangan. Ketuk kartu yang terpilih untuk melepasnya dulu.', tone: 'warn' });
      return;
    }
    const next = advisorSetHand(state, has ? state.hand.filter((t) => t !== tile) : [...state.hand, tile]);
    commit(next);
    if (!has && next.hand.length === 7) setMode('log');
  };

  const doPlay = (seat: number | null, tile: number, side: MoveSide): void => {
    try {
      const best = result?.best;
      const advice = seat === 0 && best ? { tile: best.move.tile, side: best.move.side, mean: best.mean, winRate: best.winRate, hand: [...state.hand] } : null;
      const next = advisorAddPlay(state, seat, tile, side, advice);
      commit(next);
      playTileSound();
      if (seat !== null) {
        setActor(next.turn);
        setUnknownActor(false);
      }
      setMessage({ text: `${seat === null ? 'Meja' : ADVISOR_SEAT_NAMES[seat]} memainkan ${tileLabel(tile)} di ${sideLabel(side)}.`, tone: 'ok' });
    } catch (e) {
      setMessage({ text: (e as Error).message, tone: 'warn' });
    }
  };

  const logTile = (tile: number): void => {
    const seat = effectiveActor;
    if (seat === 0 && !state.hand.includes(tile)) {
      setMessage({ text: `Kartu ${tileLabel(tile)} tidak ada di tangan Anda.`, tone: 'warn' });
      return;
    }
    const sides = advisorPlaySides(state, tile);
    if (sides.length === 0) {
      setMessage({ text: `Kartu ${tileLabel(tile)} tidak cocok dengan ujung meja.`, tone: 'warn' });
      return;
    }
    if (sides.length > 1) {
      setPending({ tile, sides });
      return;
    }
    doPlay(seat, tile, sides[0]);
  };

  const logPass = (): void => {
    if (effectiveActor === null) {
      setMessage({ text: 'Pilih pemain yang pass terlebih dahulu.', tone: 'warn' });
      return;
    }
    try {
      const next = advisorAddPass(state, effectiveActor);
      commit(next);
      setActor(next.turn);
      setMessage({ text: `${ADVISOR_SEAT_NAMES[effectiveActor]} pass.`, tone: 'ok' });
    } catch (e) {
      setMessage({ text: (e as Error).message, tone: 'warn' });
    }
  };

  const playedSet = useMemo(() => new Set(table.played), [table.played]);
  const handSet = useMemo(() => new Set(state.hand), [state.hand]);
  const endsMask = table.leftEnd === null || table.rightEnd === null ? 0 : (1 << table.leftEnd) | (1 << table.rightEnd);

  const possibleMoves = useMemo(() => {
    if (state.turn === 0 || endsMask === 0) return [];
    return unseen.filter((t) => TILE_MASK[t] & endsMask && (TILE_MASK[t] & table.forbid[state.turn]) === 0);
  }, [unseen, endsMask, table.forbid, state.turn]);

  const unseenCounts = useMemo(() => {
    const counts = new Array<number>(7).fill(0);
    for (const t of unseen) {
      const m = TILE_MASK[t];
      for (let v = 0; v <= 6; v++) if (m & (1 << v)) counts[v]++;
    }
    return counts;
  }, [unseen]);

  const renderGrid = (): React.ReactNode => (
    <div className="tile-grid">
      {ALL_TILE_IDS.map((tile) => {
        const isPlayed = playedSet.has(tile);
        const mine = handSet.has(tile);
        const label = tileLabel(tile);
        if (mode === 'hand') {
          return (
            <button
              key={tile}
              type="button"
              className={`tile-cell${mine ? ' tile-cell--selected' : ''}${isPlayed ? ' tile-cell--played' : ''}`}
              disabled={isPlayed}
              onClick={() => toggleHandTile(tile)}
              aria-pressed={mine}
              aria-label={`Kartu ${label}${mine ? ' (di tangan)' : ''}${isPlayed ? ' (sudah di meja)' : ''}`}
            >
              <TileView id={tile} orientation="v" dim={isPlayed} />
              <span className="tile-cell__label">{isPlayed ? 'meja' : mine ? 'tangan' : ''}</span>
            </button>
          );
        }
        let disabled = isPlayed || blocked || advisorPlaySides(state, tile).length === 0;
        if (effectiveActor === 0) disabled = disabled || !mine;
        else disabled = disabled || mine;
        return (
          <button
            key={tile}
            type="button"
            className={`tile-cell${isPlayed ? ' tile-cell--played' : ''}${mine ? ' tile-cell--mine' : ''}`}
            disabled={disabled}
            onClick={() => logTile(tile)}
            aria-label={`Mainkan ${label}${mine ? ' (di tangan Anda)' : ''}${isPlayed ? ' (sudah di meja)' : ''}`}
          >
            <TileView id={tile} orientation="v" dim={disabled} />
            <span className="tile-cell__label">{isPlayed ? 'meja' : mine ? 'tangan' : ''}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="advisor">
      <header className="topbar" style={{ gridColumn: '1 / -1' }}>
        <button type="button" className="btn btn--sm" onClick={onExit}>
          Menu
        </button>
        <div className="topbar__title">
          <span className="hide-sm">Mode </span>Advisor
        </div>
        <SoundToggle on={sound} onChange={onSoundChange} />
        <button type="button" className="btn btn--sm" onClick={undo} disabled={hist.past.length === 0}>
          Undo
        </button>
        {confirmReset ? (
          <button
            type="button"
            className="btn btn--sm btn--danger"
            onClick={() => {
              commit(emptyAdvisor());
              setActor(0);
              setUnknownActor(false);
              setMode('hand');
              setConfirmReset(false);
              setMessage({ text: 'Catatan advisor dikosongkan.', tone: 'info' });
            }}
          >
            Yakin, kosongkan
          </button>
        ) : (
          <button type="button" className="btn btn--sm btn--danger" onClick={() => setConfirmReset(true)} disabled={state.entries.length === 0 && state.hand.length === 0}>
            Reset
          </button>
        )}
      </header>

      <div className="advisor__col">
        <section className="panel">
          <div className="panel__title">
            <span>{mode === 'hand' ? '1 · Kartu saya' : '2 · Catat langkah'}</span>
            <small>{mode === 'hand' ? `${state.hand.length}/7 kartu` : '● = giliran sekarang'}</small>
          </div>
          <div className="tabs" role="tablist">
            <button type="button" role="tab" aria-selected={mode === 'hand'} className={`tabs__btn${mode === 'hand' ? ' tabs__btn--active' : ''}`} onClick={() => setMode('hand')}>
              Kartu saya
            </button>
            <button type="button" role="tab" aria-selected={mode === 'log'} className={`tabs__btn${mode === 'log' ? ' tabs__btn--active' : ''}`} onClick={() => setMode('log')}>
              Catat langkah
            </button>
          </div>
          <div style={{ height: '0.75rem' }} />

          {mode === 'hand' ? (
            <>
              {renderGrid()}
              <p className="muted" style={{ marginTop: '0.7rem', fontSize: '0.86rem' }}>
                Ketuk kartu yang ada di tangan Anda. Kartu yang sudah tercatat di meja otomatis tidak bisa dipilih.
              </p>
            </>
          ) : (
            <>
              <div className="actor-row">
                {[0, 1, 2, 3].map((seat) => (
                  <button
                    key={seat}
                    type="button"
                    data-testid={`actor-${seat}`}
                    className={`actor${!unknownActor && actor === seat ? ' actor--active' : ''}${state.turn === seat ? ' actor--turn' : ''}`}
                    onClick={() => {
                      setActor(seat);
                      setUnknownActor(false);
                      setPending(null);
                    }}
                  >
                    {ADVISOR_SEAT_NAMES[seat]}
                    <small>{SEAT_ROLE[seat]}</small>
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', margin: '0.6rem 0' }}>
                <button type="button" className="btn btn--sm" onClick={logPass} disabled={blocked}>
                  Pass
                </button>
                <button
                  type="button"
                  className={`chip${unknownActor ? ' chip--active' : ''}`}
                  onClick={() => {
                    setUnknownActor((u) => !u);
                    setPending(null);
                  }}
                >
                  Pemain tidak diketahui (meja awal)
                </button>
              </div>
              {pending && (
                <div className="side-choice" style={{ marginBottom: '0.6rem' }}>
                  <span>
                    <strong>{tileLabel(pending.tile)}</strong> bisa di dua sisi. Ujung meja jadi:
                  </span>
                  {pending.sides.map((side) => {
                    const after = placeTile(table, pending.tile, side);
                    const ends = `${after.leftEnd} | ${after.rightEnd}`;
                    return (
                      <button key={side} type="button" className="btn btn--primary btn--sm" onClick={() => doPlay(effectiveActor, pending.tile, side)}>
                        {side === 'left' ? `◀ Kiri · ${ends}` : `${ends} · Kanan ▶`}
                      </button>
                    );
                  })}
                  <button type="button" className="btn btn--sm" onClick={() => setPending(null)}>
                    Batal
                  </button>
                </div>
              )}
              {renderGrid()}
              <p className="muted" style={{ marginTop: '0.7rem', fontSize: '0.86rem' }}>
                {unknownActor
                  ? 'Mode meja awal: kartu yang dipilih hanya disusun di meja tanpa mengurangi jumlah kartu siapa pun.'
                  : `Ketuk kartu yang dimainkan ${ADVISOR_SEAT_NAMES[effectiveActor ?? 0]}. Hanya kartu yang cocok dengan ujung meja yang bisa dipilih.`}
              </p>
            </>
          )}

          {message && <div className={`notice notice--${message.tone}`} style={{ marginTop: '0.6rem' }}>{message.text}</div>}
        </section>

        <section className="panel">
          <div className="panel__title">
            <span>Meja</span>
            <small>
              {table.chain.length} kartu · {table.passStreak > 0 ? `${table.passStreak} pass berturut-turut` : 'belum ada pass'}
            </small>
          </div>
          <div style={{ height: 170, display: 'flex', marginBottom: '0.75rem' }}>
            <ChainBoard chain={table.chain} maxU={38} emptyText="Belum ada kartu di meja" />
          </div>

          <div className="panel__title" style={{ marginBottom: '0.4rem' }}>
            <span>Giliran sekarang</span>
          </div>
          <div className="actor-row">
            {[0, 1, 2, 3].map((seat) => (
              <button
                key={seat}
                type="button"
                data-testid={`turn-${seat}`}
                className={`actor${state.turn === seat ? ' actor--active' : ''}`}
                onClick={() => {
                  commit(advisorSetTurn(state, seat));
                  // pemain yang dicatat berikutnya mengikuti giliran
                  setActor(seat);
                  setUnknownActor(false);
                  setPending(null);
                }}
              >
                {ADVISOR_SEAT_NAMES[seat]}
                <small>{SEAT_ROLE[seat]}</small>
              </button>
            ))}
          </div>

          <div className="divider" />

          <div className="panel__title" style={{ marginBottom: '0.4rem' }}>
            <span>Jumlah kartu lawan</span>
            <small>sesuaikan bila mulai mencatat di tengah permainan</small>
          </div>
          <div className="counts">
            {[1, 2, 3].map((seat) => (
              <div className="counts__row" key={seat}>
                <span>
                  {ADVISOR_SEAT_NAMES[seat]} <span className="faint">({SEAT_ROLE[seat]})</span>
                </span>
                <span className="stepper">
                  <button type="button" onClick={() => commit(advisorSetSize(state, seat, state.sizes[seat - 1] - 1))} disabled={state.sizes[seat - 1] <= 0} aria-label={`Kurangi kartu ${ADVISOR_SEAT_NAMES[seat]}`}>
                    −
                  </button>
                  <output>{state.sizes[seat - 1]}</output>
                  <button type="button" onClick={() => commit(advisorSetSize(state, seat, state.sizes[seat - 1] + 1))} disabled={state.sizes[seat - 1] >= 7} aria-label={`Tambah kartu ${ADVISOR_SEAT_NAMES[seat]}`}>
                    +
                  </button>
                </span>
              </div>
            ))}
          </div>

          <div style={{ marginTop: '0.7rem' }}>
            {blocked ? (
              <div className="notice notice--warn">Meja macet: 4 pass berturut-turut. Undo untuk melanjutkan.</div>
            ) : report.ok ? (
              <div className="notice notice--ok">
                Total cocok: {table.played.length} di meja + {state.hand.length} di tangan Anda + {state.sizes[0] + state.sizes[1] + state.sizes[2]} di tangan lawan = 28 kartu.
              </div>
            ) : (
              <div className="notice notice--warn">
                {report.problems.join(' ')} Total sekarang: {table.played.length} di meja + {state.hand.length} di tangan Anda + {state.sizes[0] + state.sizes[1] + state.sizes[2]} di tangan lawan ={' '}
                {table.played.length + state.hand.length + state.sizes[0] + state.sizes[1] + state.sizes[2]}.
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="advisor__col">
        <section className="panel">
          <div className="panel__title">
            <span>Rekomendasi</span>
            <small>{state.turn === 0 ? 'giliran Anda' : `giliran ${ADVISOR_SEAT_NAMES[state.turn]}`}</small>
          </div>
          {state.turn !== 0 ? (
            <>
              <p className="muted">
                Rekomendasi muncul otomatis saat giliran Anda. Catat langkah {ADVISOR_SEAT_NAMES[state.turn]} untuk melanjutkan.
              </p>
              {possibleMoves.length > 0 && (
                <p className="muted" style={{ marginTop: '0.5rem', fontSize: '0.86rem' }}>
                  Kemungkinan kartu {ADVISOR_SEAT_NAMES[state.turn]}:{' '}
                  <span className="gold">{possibleMoves.map(tileLabel).join(', ')}</span>
                </p>
              )}
            </>
          ) : state.hand.length === 0 ? (
            <p className="muted">Masukkan kartu Anda terlebih dahulu pada tab &ldquo;Kartu saya&rdquo;.</p>
          ) : loading ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <span className="spinner" />
              <span className="muted">AI Nightmare sedang menghitung…</span>
            </div>
          ) : result ? (
            <>
              {result.status === 'no-move' ? (
                <div className="notice notice--warn">
                  <div>
                    <strong>PASS.</strong> Tidak ada kartu Anda yang cocok dengan ujung meja
                    {table.leftEnd !== null && ` (${table.leftEnd} dan ${table.rightEnd})`}. Mencatat pass ini akan memberi tahu lawan bahwa Anda tidak punya kedua nilai tersebut.
                  </div>
                </div>
              ) : (
                <>
                  {result.status === 'inconsistent' && <div className="notice notice--warn" style={{ marginBottom: '0.6rem' }}>{result.problems.join(' ')} Peringkat di bawah hanya berdasarkan heuristik.</div>}
                  <RecommendationList result={result} belief={belief} names={ADVISOR_SEAT_NAMES} limit={4} />
                  {result.worlds > 0 && (
                    <p className="faint" style={{ marginTop: '0.6rem', fontSize: '0.78rem' }}>
                      Dari {result.worlds} simulasi pembagian kartu lawan yang konsisten dengan kartu yang sudah keluar dan catatan pass.
                    </p>
                  )}
                </>
              )}
            </>
          ) : (
            <p className="muted">Menyiapkan…</p>
          )}
        </section>

        <section className="panel">
          <div className="panel__title">
            <span>Info lawan</span>
            <small>inferensi dari pass</small>
          </div>
          <table className="info-table">
            <thead>
              <tr>
                <th>Pemain</th>
                <th>Kartu</th>
                <th>Tidak punya</th>
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3].map((seat) => {
                const lacking = maskToValues(table.forbid[seat]);
                return (
                  <tr key={seat}>
                    <td>
                      <b>{ADVISOR_SEAT_NAMES[seat]}</b> <span className="faint">{SEAT_ROLE[seat]}</span>
                    </td>
                    <td>{state.sizes[seat - 1]}</td>
                    <td>
                      {lacking.length === 0 ? (
                        <span className="faint">belum ada informasi</span>
                      ) : (
                        <span className="chips">
                          {lacking.map((v) => (
                            <span className="value-chip" key={v}>
                              {v}
                            </span>
                          ))}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="divider" />
          <div className="panel__title" style={{ marginBottom: '0.4rem' }}>
            <span>Sisa kartu belum terlihat</span>
            <small>{unseen.length} kartu</small>
          </div>
          <div className="chips">
            {unseenCounts.map((n, v) => (
              <span className={`value-chip${n === 0 ? ' value-chip--none' : ''}`} key={v} title={`${n} kartu memuat nilai ${v}`}>
                {v}: {n}
              </span>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel__title">
            <span>Riwayat</span>
            <small>{state.entries.length} entri</small>
          </div>
          {state.entries.length === 0 ? (
            <p className="faint">Belum ada langkah yang dicatat.</p>
          ) : (
            <ol className="log">
              {state.entries.map((e, i) => {
                const who = e.seat === null ? 'Meja' : ADVISOR_SEAT_NAMES[e.seat];
                const what = e.kind === 'pass' ? 'PASS' : `${tileLabel(e.tile)} → ${sideLabel(e.side)}`;
                const advice = e.kind === 'play' && e.advice ? e.advice : null;
                return (
                  <li key={i} className={`log__item${e.kind === 'pass' ? ' log__item--pass' : ''}`}>
                    <span className="log__num">{i + 1}</span>
                    <span>
                      <span className="log__who">{who}</span> <span className="log__what">{what}</span>
                    </span>
                    <span className="log__advice">
                      {advice ? `saran ${tileLabel(advice.tile)} ${sideLabel(advice.side)} (${percent(advice.winRate)})` : ''}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
