/**
 * Penyimpanan lokal (localStorage). Semua data permainan disimpan di perangkat
 * sehingga aplikasi tetap berjalan penuh tanpa internet.
 */

import type { Action } from '../engine/round';
import type { ScoreOutcome } from '../engine/scoring';

const PREFIX = 'gaple-nightmare:';

export const KEYS = {
  history: 'history',
  advisor: 'advisor',
  game: 'game',
  settings: 'settings',
} as const;

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function save<T>(key: string, value: T): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Penyimpanan penuh atau diblokir: abaikan, permainan tetap berjalan.
  }
}

export function remove(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // abaikan
  }
}

/** Satu ronde yang sudah selesai, untuk layar Riwayat. */
export interface HistoryRecord {
  id: string;
  finishedAt: number;
  round: number;
  seed: number;
  starter: number;
  actions: Action[];
  result: ScoreOutcome;
  scoresAfter: [number, number];
  targetScore: number;
}

const MAX_HISTORY = 100;

export function loadHistory(): HistoryRecord[] {
  const list = load<HistoryRecord[]>(KEYS.history, []);
  return Array.isArray(list) ? list : [];
}

export function appendHistory(record: HistoryRecord): HistoryRecord[] {
  const list = [record, ...loadHistory().filter((r) => r.id !== record.id)].slice(0, MAX_HISTORY);
  save(KEYS.history, list);
  return list;
}

export function clearHistory(): void {
  remove(KEYS.history);
}

export interface Settings {
  targetScore: number;
  fastBots: boolean;
  /** Efek suara kartu (dibuat dengan Web Audio, tanpa berkas audio). */
  sound: boolean;
}

export const DEFAULT_SETTINGS: Settings = { targetScore: 100, fastBots: false, sound: true };

export function loadSettings(): Settings {
  return { ...DEFAULT_SETTINGS, ...load<Partial<Settings>>(KEYS.settings, {}) };
}

export function saveSettings(settings: Settings): void {
  save(KEYS.settings, settings);
}
