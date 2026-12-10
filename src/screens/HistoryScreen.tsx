import { useState } from 'react';
import { GAME_SEAT_NAMES, actionLabel, formatDateTime } from '../lib/format';
import { clearHistory, loadHistory, type HistoryRecord } from '../lib/storage';

function titleOf(r: HistoryRecord): string {
  if (r.result.winnerTeam === null) return 'Seri';
  return r.result.winnerTeam === 0 ? 'Tim Anda menang' : 'Tim Lawan menang';
}

function detailOf(r: HistoryRecord): string {
  if (r.result.reason === 'domino') {
    return `${r.result.gaple ? 'Gaple' : 'Domino'} oleh ${GAME_SEAT_NAMES[r.result.winnerSeat!]} · +${r.result.points} poin`;
  }
  if (r.result.winnerTeam === null) return 'Meja macet · tanpa poin';
  return `Meja macet · +${r.result.points} poin`;
}

export function HistoryScreen({ onExit }: { onExit: () => void }) {
  const [records, setRecords] = useState<HistoryRecord[]>(loadHistory);
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  return (
    <div className="page">
      <header className="topbar" style={{ padding: '0.6rem 0' }}>
        <button type="button" className="btn btn--sm" onClick={onExit}>
          Menu
        </button>
        <div className="topbar__title">Riwayat Permainan</div>
        {records.length > 0 &&
          (confirm ? (
            <button
              type="button"
              className="btn btn--sm btn--danger"
              onClick={() => {
                clearHistory();
                setRecords([]);
                setConfirm(false);
              }}
            >
              Yakin, hapus
            </button>
          ) : (
            <button type="button" className="btn btn--sm btn--danger" onClick={() => setConfirm(true)}>
              Hapus
            </button>
          ))}
      </header>

      {records.length === 0 ? (
        <section className="panel">
          <p className="muted">Belum ada ronde yang selesai. Riwayat akan terisi otomatis setelah Anda menyelesaikan ronde melawan bot.</p>
        </section>
      ) : (
        records.map((r) => {
          const expanded = open === r.id;
          return (
            <section className="history-item" key={r.id}>
              <div className="history-item__head">
                <span className="history-item__title">
                  Ronde {r.round} · {titleOf(r)}
                </span>
                <span className="history-item__meta">{formatDateTime(r.finishedAt)}</span>
              </div>
              <p className="history-item__result">
                {detailOf(r)} · skor <b>{r.scoresAfter[0]}–{r.scoresAfter[1]}</b> (target {r.targetScore})
              </p>
              <div>
                <button type="button" className="btn btn--sm" onClick={() => setOpen(expanded ? null : r.id)} aria-expanded={expanded}>
                  {expanded ? 'Tutup langkah' : `Lihat ${r.actions.length} langkah`}
                </button>
              </div>
              {expanded && (
                <ol className="log">
                  {r.actions.map((a, i) => (
                    <li key={i} className={`log__item${a.type === 'pass' ? ' log__item--pass' : ''}`}>
                      <span className="log__num">{i + 1}</span>
                      <span>
                        <span className="log__who">{GAME_SEAT_NAMES[a.seat]}</span> <span className="log__what">{actionLabel(a)}</span>
                      </span>
                      <span />
                    </li>
                  ))}
                </ol>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
