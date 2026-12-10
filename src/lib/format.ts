/** Pemformatan teks UI (Bahasa Indonesia). */

import type { MoveSide } from '../engine/board';
import type { Action } from '../engine/round';
import { tileLabel } from '../engine/tiles';

export const GAME_SEAT_NAMES = ['Anda', 'Bot Kanan', 'Bot Seberang', 'Bot Kiri'] as const;
export const ADVISOR_SEAT_NAMES = ['Saya', 'Kanan', 'Seberang', 'Kiri'] as const;

export function sideLabel(side: MoveSide): string {
  return side === 'left' ? 'kiri' : side === 'right' ? 'kanan' : 'buka';
}

export function actionLabel(action: Action): string {
  if (action.type === 'pass') return 'PASS';
  return `${tileLabel(action.tile)} → ${sideLabel(action.side)}`;
}

export function percent(x: number): string {
  return `${Math.round(x * 100)}%`;
}

export function signed(x: number, digits = 1): string {
  const s = x.toFixed(digits);
  return x > 0 ? `+${s}` : s;
}

export function formatDateTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

export function plural(n: number, word: string): string {
  return `${n} ${word}`;
}
