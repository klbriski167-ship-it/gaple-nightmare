import type { Action } from '../engine/round';
import { tileLabel } from '../engine/tiles';
import { sideLabel } from '../lib/format';
import { TileView } from './TileView';

interface MoveLogProps {
  actions: readonly Action[];
  /** Nama kursi 0..3. */
  names: readonly string[];
  /** Batasi tinggi daftar (untuk panel di dalam sheet). */
  scroll?: boolean;
}

/** Riwayat langkah yang merinci siapa memasang kartu apa di sisi mana, dan siapa yang pass. */
export function MoveLog({ actions, names, scroll = false }: MoveLogProps) {
  if (actions.length === 0) return <p className="faint">Belum ada langkah.</p>;

  const plays = [0, 0, 0, 0];
  const passes = [0, 0, 0, 0];
  for (const a of actions) (a.type === 'pass' ? passes : plays)[a.seat]++;

  return (
    <>
      <div className="move-log__summary">
        {names.map((name, seat) => (
          <span key={seat} className={`move-log__chip${seat % 2 === 0 ? ' move-log__chip--team' : ''}`}>
            <b>{name}</b> {plays[seat]} kartu · {passes[seat]} pass
          </span>
        ))}
      </div>
      <ol className={`move-log${scroll ? ' move-log--scroll' : ''}`}>
        {actions.map((a, i) => (
          <li key={i} className={`move-log__item${a.type === 'pass' ? ' move-log__item--pass' : ''}`}>
            <span className="move-log__num">{i + 1}</span>
            <span className={`move-log__who${a.seat % 2 === 0 ? ' move-log__who--team' : ''}`}>{names[a.seat]}</span>
            {a.type === 'pass' ? (
              <span className="badge badge--pass">PASS</span>
            ) : (
              <span className="move-log__move">
                <TileView id={a.tile} orientation="h" size={13} />
                <b>{tileLabel(a.tile)}</b>
                <span className="move-log__side">di ujung {sideLabel(a.side)}</span>
              </span>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}
