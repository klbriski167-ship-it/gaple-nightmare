import { TileView } from '../components/TileView';
import { tileId } from '../engine/tiles';
import type { Settings } from '../lib/storage';
import type { GameView } from './GameScreen';

interface HomeProps {
  savedGame: GameView | null;
  settings: Settings;
  offlineReady: boolean;
  onNewGame: () => void;
  onResume: () => void;
  onAdvisor: () => void;
  onHistory: () => void;
  onRules: () => void;
  onTargetChange: (target: number) => void;
}

const TARGETS = [50, 100, 200];

export function HomeScreen({
  savedGame,
  settings,
  offlineReady,
  onNewGame,
  onResume,
  onAdvisor,
  onHistory,
  onRules,
  onTargetChange,
}: HomeProps) {
  return (
    <main className="home">
      <div>
        <div className="hero__tiles" aria-hidden="true">
          <TileView id={tileId(6, 6)} orientation="v" size={30} />
          <TileView id={tileId(3, 5)} orientation="v" size={30} />
          <TileView id={tileId(0, 0)} orientation="v" size={30} />
        </div>
        <h1 className="hero__title">Gaple Nightmare</h1>
        <div className="ornament" aria-hidden="true">
          ◆
        </div>
        <p className="hero__subtitle">Domino Gaple 4 pemain · 3 bot AI Nightmare · Mode Advisor untuk meja sungguhan</p>
      </div>

      <nav className="menu" aria-label="Menu utama">
        {savedGame && (
          <button type="button" className="menu-card menu-card--primary" onClick={onResume}>
            <span className="menu-card__title">Lanjutkan Permainan</span>
            <span className="menu-card__desc">
              Ronde {savedGame.match.round} · skor {savedGame.match.scores[0]}–{savedGame.match.scores[1]} · target {savedGame.match.targetScore}
            </span>
          </button>
        )}

        <button type="button" className={`menu-card${savedGame ? '' : ' menu-card--primary'}`} onClick={onNewGame}>
          <span className="menu-card__title">Main Lawan Bot</span>
          <span className="menu-card__desc">Anda melawan 3 bot Nightmare. Pembagian 7 kartu, tim 2 lawan 2.</span>
        </button>

        <div className="target">
          <span>Target skor:</span>
          {TARGETS.map((t) => (
            <button key={t} type="button" className={`chip${settings.targetScore === t ? ' chip--active' : ''}`} onClick={() => onTargetChange(t)}>
              {t}
            </button>
          ))}
        </div>

        <button type="button" className="menu-card" onClick={onAdvisor}>
          <span className="menu-card__title">Mode Advisor</span>
          <span className="menu-card__desc">Masukkan kartu Anda dan catat langkah di meja nyata — dapatkan rekomendasi kartu terbaik.</span>
        </button>

        <div className="menu-row">
          <button type="button" className="btn" onClick={onHistory}>
            Riwayat
          </button>
          <button type="button" className="btn" onClick={onRules}>
            Aturan
          </button>
        </div>
      </nav>

      <p className="home__footer">
        {offlineReady ? 'Siap dimainkan offline ✓' : 'Berjalan tanpa internet'} · semua data tersimpan di perangkat ini
      </p>
    </main>
  );
}
