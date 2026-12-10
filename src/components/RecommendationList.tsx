import type { BeliefState } from '../engine/belief';
import type { Reason } from '../engine/explain';
import type { MoveEvaluation, SearchResult } from '../engine/nightmare';
import { percent, sideLabel, signed } from '../lib/format';
import { TileView } from './TileView';

function roleName(seat: number, names: readonly string[]): string {
  return names[seat] ?? `Kursi ${seat}`;
}

function reasonText(reason: Reason, root: number, names: readonly string[]): { text: string; tone: 'good' | 'bad' | 'neutral' } {
  const partner = (root + 2) & 3;
  switch (reason.kind) {
    case 'win':
      return {
        text: reason.gaple ? 'Menghabiskan tangan — menang langsung (gaple, poin ganda)' : 'Menghabiskan tangan — menang langsung',
        tone: 'good',
      };
    case 'block': {
      const who = reason.seats.map((s) => roleName(s, names)).join(' dan ');
      return { text: `${who} tidak punya ${reason.value} → ujung ${reason.value} tertutup`, tone: 'good' };
    }
    case 'partner-lacks':
      return { text: `${roleName(partner, names)} tidak punya ${reason.value} — hati-hati`, tone: 'bad' };
    case 'partner-chance':
      return { text: `Peluang ${roleName(partner, names)} bisa main di ${reason.value}: ${percent(reason.chance)}`, tone: 'good' };
    case 'opponent-chance':
      return { text: `Peluang lawan bisa main di ${reason.value} hanya ${percent(reason.chance)}`, tone: 'good' };
    case 'pips':
      return { text: `Membuang ${reason.pips} pip`, tone: 'neutral' };
    case 'flex':
      return { text: `Sisa ${reason.left} kartu, ${reason.playable} masih cocok dengan meja`, tone: 'neutral' };
    case 'stuck':
      return { text: 'Setelah ini tidak ada kartu Anda yang cocok dengan meja', tone: 'bad' };
    case 'last-tile':
      return { text: 'Menyisakan 1 kartu', tone: 'neutral' };
    case 'equal-ends':
      return { text: `Membuat kedua ujung meja sama (${reason.value})`, tone: 'neutral' };
  }
}

export function ReasonList({ reasons, root, names }: { reasons: readonly Reason[]; root: number; names: readonly string[] }) {
  return (
    <ul className="reasons">
      {reasons.map((r, i) => {
        const { text, tone } = reasonText(r, root, names);
        return (
          <li key={i} className={tone === 'good' ? 'reason--good' : tone === 'bad' ? 'reason--bad' : undefined}>
            {text}
          </li>
        );
      })}
    </ul>
  );
}

export function RecommendationCard({
  evaluation,
  rank,
  best,
  root,
  names,
  simulated,
}: {
  evaluation: MoveEvaluation;
  rank: number;
  best: boolean;
  root: number;
  names: readonly string[];
  simulated: boolean;
}) {
  const { move, winRate, lossRate, drawRate, mean } = evaluation;
  return (
    <div className={`rec${best ? ' rec--best' : ''}`}>
      <div className="rec__tile">
        <TileView id={move.tile} orientation="v" size={34} playable={best} />
        <span className="rec__side">{sideLabel(move.side)}</span>
      </div>
      <div>
        <div className="rec__head">
          <span className="rec__rank">{best ? 'Terbaik' : `Alternatif ${rank}`}</span>
          {simulated && (
            <span className="rec__stats">
              <span>
                menang <b>{percent(winRate)}</b>
              </span>
              <span>
                poin <b>{signed(mean)}</b>
              </span>
            </span>
          )}
        </div>
        {simulated && (
          <div className="meter" role="img" aria-label={`Menang ${percent(winRate)}, seri ${percent(drawRate)}, kalah ${percent(lossRate)}`}>
            <span className="meter__win" style={{ width: `${winRate * 100}%` }} />
            <span className="meter__draw" style={{ width: `${drawRate * 100}%` }} />
            <span className="meter__loss" style={{ width: `${lossRate * 100}%` }} />
          </div>
        )}
        <ReasonList reasons={evaluation.reasons} root={root} names={names} />
      </div>
    </div>
  );
}

export function RecommendationList({
  result,
  belief,
  names,
  limit = 4,
}: {
  result: SearchResult;
  belief: BeliefState;
  names: readonly string[];
  limit?: number;
}) {
  const simulated = result.worlds > 0;
  return (
    <div className="recommendations">
      {result.moves.slice(0, limit).map((evaluation, i) => (
        <RecommendationCard
          key={`${evaluation.move.tile}-${evaluation.move.side}`}
          evaluation={evaluation}
          rank={i}
          best={i === 0}
          root={belief.seat}
          names={names}
          simulated={simulated}
        />
      ))}
    </div>
  );
}
