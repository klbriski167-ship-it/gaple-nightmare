import { useState } from 'react';
import { MoveLog } from '../components/MoveLog';
import { GAME_SEAT_NAMES, formatDateTime } from '../lib/format';
import { clearHistory, loadHistory, type HistoryRecord } from '../lib/storage';

function titleOf(r: HistoryRecord): string {
  if (r.result.winnerTeam === null) return 'Seri';
  return r.result.winnerTeam === 0 ? 'Tim Aku menang' : 'Tim Lawan menang';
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
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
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
          const expanded = !closed.has(r.id);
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
                <button
                  type="button"
                  className="btn btn--sm"
                  aria-expanded={expanded}
                  onClick={() =>
                    setClosed((prev) => {
                      const next = new Set(prev);
                      if (next.has(r.id)) next.delete(r.id);
                      else next.add(r.id);
                      return next;
                    })
                  }
                >
                  {expanded ? 'Sembunyikan langkah' : `Tampilkan ${r.actions.length} langkah`}
                </button>
              </div>
              {expanded && <MoveLog actions={r.actions} names={GAME_SEAT_NAMES} />}
            </section>
          );
        })
      )}
    </div>
  );
}
