import { useCallback, useEffect, useMemo, useState } from 'react';
import { beliefFromRound } from '../engine/belief';
import { placeTile, sideChoices } from '../engine/board';
import { chooseMoveAsync } from '../engine/bots';
import { completeRound, createMatch, startRound, type MatchState } from '../engine/match';
import { runNightmareAsync, type SearchResult } from '../engine/nightmare';
import { randomSeed } from '../engine/rng';
import { legalMoves, replayRound, type Action, type RoundSetup } from '../engine/round';
import type { ScoreOutcome } from '../engine/scoring';
import { tileLabel } from '../engine/tiles';
import { ChainBoard } from '../components/ChainBoard';
import { MoveLog } from '../components/MoveLog';
import { RecommendationList } from '../components/RecommendationList';
import { Sheet } from '../components/Sheet';
import { SoundToggle } from '../components/SoundToggle';
import { TileView } from '../components/TileView';
import { GAME_SEAT_NAMES, actionLabel, sideLabel } from '../lib/format';
import { playBlockedSound, playTileSound } from '../lib/sound';
import { KEYS, appendHistory, remove, save, type Settings } from '../lib/storage';
import { useMedia } from '../lib/useMedia';

export interface GameView {
  match: MatchState;
  setup: RoundSetup;
  seed: number;
  actions: Action[];
}

export function newGame(targetScore: number): GameView {
  const started = startRound(createMatch({ targetScore }), randomSeed());
  return { match: started.match, setup: started.setup, seed: started.seed, actions: [] };
}

/** Validasi ringan data permainan yang tersimpan di localStorage. */
export function isGameView(value: unknown): value is GameView {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<GameView>;
  if (!v.match || !v.setup || !Array.isArray(v.actions)) return false;
  if (!Array.isArray(v.setup.hands) || v.setup.hands.length !== 4) return false;
  if (v.setup.hands.some((h) => !Array.isArray(h) || h.length !== 7)) return false;
  if (typeof v.setup.starter !== 'number' || typeof v.seed !== 'number') return false;
  return v.match.status === 'playing';
}

const SEAT_CLASS = ['', 'seat--right', 'seat--top', 'seat--left'];

/** Ikon siluet pemain (SVG sebaris, tanpa aset eksternal). */
function AvatarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="8.2" r="4.1" />
      <path d="M3.8 20.6c0-4.3 3.7-7.1 8.2-7.1s8.2 2.8 8.2 7.1z" />
    </svg>
  );
}

function ResultTable({ result }: { result: ScoreOutcome }) {
  const teamName = (team: number): string => (team === 0 ? 'Tim Aku' : 'Tim Lawan');
  return (
    <>
      <div className="result-banner">
        <h2>
          {result.reason === 'domino'
            ? result.gaple
              ? 'Gaple!'
              : 'Domino!'
            : result.winnerTeam === null
              ? 'Meja macet — seri'
              : 'Meja macet'}
        </h2>
        <p>
          {result.reason === 'domino'
            ? `${GAME_SEAT_NAMES[result.winnerSeat!]} menghabiskan tangan.`
            : result.winnerTeam === null
              ? 'Kedua tim memiliki sisa pip yang sama.'
              : `${teamName(result.winnerTeam)} menang dengan sisa pip lebih kecil.`}
        </p>
        <p className="gold" style={{ marginTop: '0.5rem', fontSize: '1.15rem', fontWeight: 800 }}>
          {result.winnerTeam === null ? 'Tanpa poin' : `+${result.points} poin untuk ${teamName(result.winnerTeam)}`}
        </p>
      </div>
      <table className="pips-table">
        <thead>
          <tr>
            <th>Pemain</th>
            <th>Tim</th>
            <th>Sisa pip</th>
          </tr>
        </thead>
        <tbody>
          {result.pips.map((pips, seat) => (
            <tr key={seat}>
              <td className={result.winnerSeat === seat ? 'win' : undefined}>
                {GAME_SEAT_NAMES[seat]}
                {result.winnerSeat === seat ? ' ★' : ''}
              </td>
              <td>{seat % 2 === 0 ? 'Aku' : 'Lawan'}</td>
              <td>{pips}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

interface GameScreenProps {
  initial: GameView;
  settings: Settings;
  onExit: () => void;
  onSoundChange: (on: boolean) => void;
}

export function GameScreen({ initial, settings, onExit, onSoundChange }: GameScreenProps) {
  const [view, setView] = useState<GameView>(initial);
  const [pending, setPending] = useState<number | null>(null);
  const [thinking, setThinking] = useState<number | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [hint, setHint] = useState<SearchResult | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [matchOver, setMatchOver] = useState<MatchState | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const bigTable = useMedia('(orientation: landscape) and (min-height: 560px)');

  const round = useMemo(() => replayRound(view.setup, view.actions), [view.setup, view.actions]);
  const lastAction = view.actions[view.actions.length - 1] ?? null;
  const myTurn = round.status === 'playing' && round.turn === 0;
  const myMoves = useMemo(() => (myTurn ? legalMoves(round, 0) : []), [round, myTurn]);
  const playable = useMemo(() => new Set(myMoves.map((m) => m.tile)), [myMoves]);

  const lastBySeat = useMemo(() => {
    const out: (Action | null)[] = [null, null, null, null];
    for (const a of view.actions) out[a.seat] = a;
    return out;
  }, [view.actions]);

  const canUndo = useMemo(() => view.actions.some((a) => a.seat === 0), [view.actions]);

  const dispatch = useCallback((action: Action) => {
    if (action.type === 'play') playTileSound();
    setView((v) => ({ ...v, actions: [...v.actions, action] }));
    setPending(null);
    setHint(null);
  }, []);

  // Simpan otomatis setiap perubahan agar permainan bisa dilanjutkan kapan saja.
  useEffect(() => {
    if (matchOver) remove(KEYS.game);
    else save(KEYS.game, view);
  }, [view, matchOver]);

  // Giliran bot (dan pass otomatis pemain bila tidak ada langkah).
  useEffect(() => {
    if (round.status !== 'playing') return;
    const seat = round.turn;

    if (seat === 0) {
      if (legalMoves(round, 0).length > 0) return;
      const timer = window.setTimeout(() => dispatch({ type: 'pass', seat: 0 }), 1300);
      return () => window.clearTimeout(timer);
    }

    let cancelled = false;
    const delay = settings.fastBots ? 120 : 420;
    const timer = window.setTimeout(() => {
      void (async () => {
        setThinking(seat);
        const seed = (view.seed ^ Math.imul(seat + 1, 0x9e3779b1) ^ Math.imul(round.actions.length + 1, 0x85ebca6b)) >>> 0;
        const move = await chooseMoveAsync(round, seat, 'nightmare', {
          seed,
          nightmare: settings.fastBots ? { timeBudgetMs: 160, minWorlds: 120 } : { timeBudgetMs: 450, minWorlds: 300 },
        });
        if (cancelled) return;
        setThinking(null);
        dispatch(move ? { type: 'play', seat, tile: move.tile, side: move.side } : { type: 'pass', seat });
      })();
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [round, dispatch, view.seed, settings.fastBots]);

  const onTileClick = (tile: number): void => {
    if (!myTurn || thinking !== null) return;
    const options = sideChoices(round, tile);
    if (options.length === 0) {
      playBlockedSound();
      setShake(tile);
      window.setTimeout(() => setShake((s) => (s === tile ? null : s)), 320);
      return;
    }
    if (options.length === 1) {
      dispatch({ type: 'play', seat: 0, tile, side: options[0] });
    } else {
      setPending(tile);
    }
  };

  const undo = (): void => {
    let idx = -1;
    for (let i = view.actions.length - 1; i >= 0; i--) {
      if (view.actions[i].seat === 0) {
        idx = i;
        break;
      }
    }
    if (idx < 0) return;
    setView((v) => ({ ...v, actions: v.actions.slice(0, idx) }));
    setPending(null);
    setHint(null);
  };

  const nextRound = (): void => {
    const finished = completeRound(view.match, round, view.seed);
    const summary = finished.history[finished.history.length - 1];
    appendHistory({
      id: `${summary.round}-${view.seed}`,
      finishedAt: Date.now(),
      round: summary.round,
      seed: view.seed,
      starter: summary.starter,
      actions: summary.actions,
      result: summary.result,
      scoresAfter: summary.scoresAfter,
      targetScore: view.match.targetScore,
    });
    if (finished.status === 'finished') {
      setMatchOver(finished);
      return;
    }
    const started = startRound(finished, randomSeed());
    setView({ match: started.match, setup: started.setup, seed: started.seed, actions: [] });
  };

  const askHint = (): void => {
    setHintLoading(true);
    void (async () => {
      const seed = (view.seed ^ Math.imul(round.actions.length + 1, 0x27d4eb2f)) >>> 0;
      const result = await runNightmareAsync(beliefFromRound(round, 0), { seed, timeBudgetMs: 800, minWorlds: 400 });
      setHint(result);
      setHintLoading(false);
    })();
  };

  const displayedScores = useMemo(() => {
    if (round.status === 'finished') return completeRound(view.match, round, view.seed).scores;
    return view.match.scores;
  }, [view.match, round, view.seed]);

  const pendingSides = pending !== null ? sideChoices(round, pending) : [];

  let status: React.ReactNode;
  if (round.status === 'finished') {
    status = <span>Ronde selesai</span>;
  } else if (pending !== null && pendingSides.length > 1) {
    status = (
      <div className="side-choice">
        <span>
          Mainkan <strong>{tileLabel(pending)}</strong>. Ujung meja jadi:
        </span>
        {pendingSides.map((side) => {
          const after = placeTile(round, pending, side);
          const ends = `${after.leftEnd} | ${after.rightEnd}`;
          return (
            <button key={side} type="button" className="btn btn--primary btn--sm" onClick={() => dispatch({ type: 'play', seat: 0, tile: pending, side })}>
              {side === 'left' ? `◀ Kiri · ${ends}` : `${ends} · Kanan ▶`}
            </button>
          );
        })}
        <button type="button" className="btn btn--sm" onClick={() => setPending(null)}>
          Batal
        </button>
      </div>
    );
  } else if (thinking !== null) {
    status = (
      <span>
        <strong>{GAME_SEAT_NAMES[thinking]}</strong> sedang berpikir
        <span className="dots" />
      </span>
    );
  } else if (myTurn && myMoves.length === 0) {
    status = <span>Tidak ada kartu yang cocok dengan meja — Aku PASS</span>;
  } else if (myTurn) {
    status = (
      <span>
        <strong>Giliran Aku</strong> — {round.forcedOpening !== null ? `buka dengan ${tileLabel(round.forcedOpening)}` : 'pilih kartu, pasang di ujung kiri atau kanan'}
      </span>
    );
  } else {
    status = <span>Menunggu {GAME_SEAT_NAMES[round.turn]}…</span>;
  }

  return (
    <div className="game">
      <header className="topbar">
        <button type="button" className="btn btn--sm" onClick={onExit}>
          Menu
        </button>
        <div className="topbar__title">
          Ronde {view.match.round}
          <span className="hide-sm"> · Target {view.match.targetScore}</span>
        </div>
        <SoundToggle on={settings.sound} onChange={onSoundChange} />
        <div className="scoreboard" aria-label={`Skor: tim Aku ${displayedScores[0]}, tim lawan ${displayedScores[1]}`}>
          <span className="scoreboard__pill">
            <b>{displayedScores[0]}</b>
            <span className="vs">–</span>
            <b>{displayedScores[1]}</b>
          </span>
          <div className="scoreboard__grid">
            {[2, 1, 0, 3].map((seat) => (
              <span key={seat} className={`scoreboard__cell${seat % 2 === 0 ? ' scoreboard__cell--team' : ''}`}>
                {GAME_SEAT_NAMES[seat]}: <b>{displayedScores[seat % 2]}</b>
              </span>
            ))}
          </div>
        </div>
      </header>

      <section className="seats">
        {[3, 2, 1].map((seat) => {
          const last = lastBySeat[seat];
          const active = round.status === 'playing' && round.turn === seat;
          return (
            <div key={seat} className={`seat ${SEAT_CLASS[seat]}${active ? ' seat--active' : ''}`}>
              <div className="seat__badge">
                <span className="avatar">
                  <AvatarIcon />
                </span>
                {thinking === seat && <span className="badge badge--think">pikir</span>}
                <span className="seat__id">
                  <span className="seat__name">
                    {GAME_SEAT_NAMES[seat]}
                    <span className="seat__count">{round.hands[seat].length}</span>
                  </span>
                  <span className="seat__role">{seat === 2 ? 'Partner' : 'Lawan'}</span>
                </span>
              </div>
              <div className="seat__tiles" aria-label={`${round.hands[seat].length} kartu`}>
                {round.hands[seat].map((t) => (
                  <TileView key={t} id={t} faceDown orientation="v" />
                ))}
                {round.hands[seat].length === 0 && <span className="badge badge--you">habis</span>}
              </div>
              <div className="seat__last">
                {last ? (
                  last.type === 'pass' ? (
                    <span className="badge badge--pass">pass</span>
                  ) : (
                    <>
                      <TileView id={last.tile} orientation="h" size={13} />
                      <span>{sideLabel(last.side)}</span>
                    </>
                  )
                ) : (
                  <span className="faint">belum main</span>
                )}
              </div>
            </div>
          );
        })}
      </section>

      <ChainBoard chain={round.chain} maxU={bigTable ? 60 : 46} />

      <section className="me">
        <div className="status">
          {status}
          {lastAction && round.status === 'playing' && (
            <span className="status__last">
              Terakhir: {GAME_SEAT_NAMES[lastAction.seat]} {actionLabel(lastAction)}
            </span>
          )}
        </div>
        <div className="me__row">
          <div className={`me__badge${myTurn ? ' me__badge--active' : ''}`}>
            <span className="avatar">
              <AvatarIcon />
            </span>
            <span className="me__name">
              Aku
              <span className="me__count">{round.hands[0].length}</span>
            </span>
          </div>
          <div className="hand" aria-label="Kartu Aku">
          {round.hands[0].length === 0 ? (
            <span className="hand__empty">Tangan Aku kosong</span>
          ) : (
            round.hands[0].map((tile) => (
              <TileView
                key={tile}
                id={tile}
                orientation="v"
                playable={myTurn && playable.has(tile)}
                dim={myTurn && !playable.has(tile)}
                selected={pending === tile}
                shake={shake === tile}
                onClick={() => onTileClick(tile)}
              />
            ))
          )}
          </div>
        </div>
      </section>

      <footer className="actions">
        <div className="actions__group actions__group--left">
          <button type="button" className="btn btn--sm" onClick={undo} disabled={!canUndo || thinking !== null}>
            Undo
          </button>
          <button type="button" className="btn btn--sm" onClick={askHint} disabled={!myTurn || myMoves.length === 0 || hintLoading}>
            {hintLoading ? 'Menghitung…' : 'Saran AI'}
          </button>
        </div>
        <div className="actions__group actions__group--right">
          <button type="button" className="btn btn--sm" onClick={() => setShowHistory(true)}>
            Riwayat ({view.actions.length})
          </button>
          <button
            type="button"
            className={`btn btn--sm${confirmRestart ? ' btn--danger' : ''}`}
            onClick={() => {
              if (!confirmRestart) {
                setConfirmRestart(true);
                window.setTimeout(() => setConfirmRestart(false), 3000);
                return;
              }
              setConfirmRestart(false);
              setMatchOver(null);
              setView(newGame(view.match.targetScore));
            }}
          >
            {confirmRestart ? (
              <>
                Yakin?<span className="hide-short"> Ketuk lagi</span>
              </>
            ) : (
              <>
                Ulangi<span className="hide-short"> dari awal</span>
              </>
            )}
          </button>
        </div>
      </footer>

      {round.status === 'finished' && round.result && !matchOver && (
        <Sheet
          title={`Ronde ${view.match.round} selesai`}
          onClose={undefined}
          actions={
            <>
              <button type="button" className="btn" onClick={undo} disabled={!canUndo}>
                Undo langkah terakhir
              </button>
              <button type="button" className="btn btn--primary" onClick={nextRound}>
                {completeRound(view.match, round, view.seed).status === 'finished' ? 'Lihat hasil pertandingan' : 'Ronde berikutnya'}
              </button>
            </>
          }
        >
          <ResultTable result={round.result} />
        </Sheet>
      )}

      {matchOver && (
        <Sheet
          title={matchOver.winnerTeam === 0 ? 'Pertandingan dimenangkan Tim Anda!' : matchOver.winnerTeam === 1 ? 'Tim Lawan menang' : 'Pertandingan seri'}
          subtitle={`Skor akhir ${matchOver.scores[0]} – ${matchOver.scores[1]} (target ${matchOver.targetScore})`}
          actions={
            <>
              <button type="button" className="btn" onClick={onExit}>
                Menu utama
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  setMatchOver(null);
                  setView(newGame(matchOver.targetScore));
                }}
              >
                Main lagi
              </button>
            </>
          }
        >
          <ResultTable result={matchOver.history[matchOver.history.length - 1].result} />
          <p className="muted">{matchOver.history.length} ronde dimainkan.</p>
        </Sheet>
      )}

      {hint && (
        <Sheet
          title="Saran AI Nightmare"
          subtitle={`Dihitung dari ${hint.worlds} simulasi dunia yang konsisten dengan kartu yang sudah keluar dan catatan pass.`}
          onClose={() => setHint(null)}
          actions={
            <button type="button" className="btn btn--primary" onClick={() => setHint(null)}>
              Tutup
            </button>
          }
        >
          <RecommendationList result={hint} belief={beliefFromRound(round, 0)} names={GAME_SEAT_NAMES} limit={3} />
        </Sheet>
      )}

      {showHistory && (
        <Sheet title="Riwayat permainan" onClose={() => setShowHistory(false)} wide actions={<button type="button" className="btn btn--primary" onClick={() => setShowHistory(false)}>Tutup</button>}>
          <div>
            <div className="panel__title">
              <span>Ronde {view.match.round} (berjalan)</span>
              <small>{view.actions.length} langkah</small>
            </div>
            <MoveLog actions={view.actions} names={GAME_SEAT_NAMES} scroll />
          </div>
          {[...view.match.history].reverse().map((h) => (
            <div key={h.round}>
              <div className="panel__title">
                <span>
                  Ronde {h.round} · {h.result.winnerTeam === null ? 'Seri' : h.result.winnerTeam === 0 ? 'Tim Aku menang' : 'Tim Lawan menang'}
                </span>
                <small>
                  skor {h.scoresAfter[0]}–{h.scoresAfter[1]}
                </small>
              </div>
              <MoveLog actions={h.actions} names={GAME_SEAT_NAMES} scroll />
            </div>
          ))}
        </Sheet>
      )}
    </div>
  );
}
