import type { CSSProperties } from 'react';
import { TILE_A, TILE_B, tileLabel } from '../engine/tiles';

/** Posisi titik (sel 0..8, baris-major) untuk tiap jumlah pip. */
const PIP_CELLS: readonly (readonly number[])[] = [
  [],
  [4],
  [0, 8],
  [0, 4, 8],
  [0, 2, 6, 8],
  [0, 2, 4, 6, 8],
  [0, 2, 3, 5, 6, 8],
];

function Half({ value }: { value: number }) {
  const on = PIP_CELLS[value] ?? [];
  return (
    <span className="tile__half">
      {Array.from({ length: 9 }, (_, i) => (
        <span className="tile__cell" key={i}>
          {on.includes(i) && <span className="tile__pip" />}
        </span>
      ))}
    </span>
  );
}

export interface TileViewProps {
  id: number;
  /** 'h' = mendatar (2u x u), 'v' = tegak (u x 2u). */
  orientation?: 'h' | 'v';
  /** Nilai pip berurutan: kiri→kanan untuk 'h', atas→bawah untuk 'v'. Default a, b. */
  values?: readonly [number, number];
  /** Ukuran sisi pendek (px). */
  size?: number;
  faceDown?: boolean;
  dim?: boolean;
  playable?: boolean;
  selected?: boolean;
  fresh?: boolean;
  shake?: boolean;
  onClick?: () => void;
  title?: string;
  className?: string;
}

export function TileView({
  id,
  orientation = 'v',
  values,
  size,
  faceDown = false,
  dim = false,
  playable = false,
  selected = false,
  fresh = false,
  shake = false,
  onClick,
  title,
  className = '',
}: TileViewProps) {
  const a = values ? values[0] : TILE_A[id];
  const b = values ? values[1] : TILE_B[id];
  const label = tileLabel(id);
  const style = size !== undefined ? ({ '--u': `${size}px` } as CSSProperties) : undefined;
  const classes = [
    'tile',
    orientation === 'h' ? 'tile--h' : 'tile--v',
    faceDown && 'tile--back',
    dim && 'tile--dim',
    playable && 'tile--playable',
    selected && 'tile--selected',
    fresh && 'tile--fresh',
    shake && 'tile--shake',
    onClick && 'tile--interactive',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = faceDown ? null : (
    <>
      <Half value={a} />
      <span className="tile__divider" />
      <Half value={b} />
    </>
  );

  if (onClick) {
    return (
      <button type="button" className={classes} style={style} onClick={onClick} title={title ?? `Kartu ${label}`} aria-label={`Kartu ${label}`}>
        {content}
      </button>
    );
  }
  return (
    <span className={classes} style={style} title={title ?? (faceDown ? undefined : `Kartu ${label}`)} role="img" aria-label={faceDown ? 'Kartu tertutup' : `Kartu ${label}`}>
      {content}
    </span>
  );
}
