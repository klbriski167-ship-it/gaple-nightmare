import { useEffect, useState } from 'react';
import { AdvisorScreen } from './screens/AdvisorScreen';
import { GameScreen, isGameView, newGame, type GameView } from './screens/GameScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { HomeScreen } from './screens/HomeScreen';
import { RulesScreen } from './screens/RulesScreen';
import { setSoundEnabled, unlockAudio } from './lib/sound';
import { KEYS, load, loadSettings, saveSettings, type Settings } from './lib/storage';

type Screen = 'home' | 'game' | 'advisor' | 'history' | 'rules';

const SCREEN_TITLES: Record<Screen, string> = {
  home: 'Gaple Nightmare',
  game: 'Main Lawan Bot · Gaple Nightmare',
  advisor: 'Mode Advisor · Gaple Nightmare',
  history: 'Riwayat · Gaple Nightmare',
  rules: 'Aturan · Gaple Nightmare',
};

function loadSavedGame(): GameView | null {
  const v = load<unknown>(KEYS.game, null);
  return isGameView(v) ? v : null;
}

export function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [savedGame, setSavedGame] = useState<GameView | null>(loadSavedGame);
  const [game, setGame] = useState<GameView | null>(null);
  const [offlineReady, setOfflineReady] = useState(false);

  useEffect(() => {
    document.title = SCREEN_TITLES[screen];
  }, [screen]);

  useEffect(() => {
    setSoundEnabled(settings.sound);
  }, [settings.sound]);

  // Browser baru mengizinkan suara setelah ada sentuhan atau tombol yang ditekan.
  useEffect(() => {
    const unlock = (): void => unlockAudio();
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    return () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
  }, []);

  useEffect(() => {
    const onReady = (): void => setOfflineReady(true);
    window.addEventListener('gaple:offline-ready', onReady);
    return () => window.removeEventListener('gaple:offline-ready', onReady);
  }, []);

  const updateSettings = (patch: Partial<Settings>): void => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      saveSettings(next);
      return next;
    });
  };

  const setSound = (on: boolean): void => updateSettings({ sound: on });

  const goHome = (): void => {
    setSavedGame(loadSavedGame());
    setScreen('home');
  };

  if (screen === 'game' && game) {
    return <GameScreen initial={game} settings={settings} onExit={goHome} onSoundChange={setSound} />;
  }
  if (screen === 'advisor') return <AdvisorScreen onExit={goHome} sound={settings.sound} onSoundChange={setSound} />;
  if (screen === 'history') return <HistoryScreen onExit={goHome} />;
  if (screen === 'rules') return <RulesScreen onExit={goHome} />;

  return (
    <HomeScreen
      savedGame={savedGame}
      settings={settings}
      offlineReady={offlineReady}
      onNewGame={() => {
        setGame(newGame(settings.targetScore));
        setScreen('game');
      }}
      onResume={() => {
        if (!savedGame) return;
        setGame(savedGame);
        setScreen('game');
      }}
      onAdvisor={() => setScreen('advisor')}
      onHistory={() => setScreen('history')}
      onRules={() => setScreen('rules')}
      onTargetChange={(targetScore) => updateSettings({ targetScore })}
    />
  );
}
