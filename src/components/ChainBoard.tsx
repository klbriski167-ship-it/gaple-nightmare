import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ChainTile } from '../engine/board';
import { layoutChain } from '../lib/layout';
import { TileView } from './TileView';

interface ChainBoardProps {
  chain: readonly ChainTile[];
  /** Tandai kartu terakhir yang dimainkan. */
  highlightLast?: boolean;
  maxU?: number;
  minU?: number;
  emptyText?: string;
}

/** Meja: rantai kartu yang otomatis menyesuaikan ukuran dengan area yang tersedia. */
export function ChainBoard({ chain, highlightLast = true, maxU = 46, minU = 12, emptyText = 'Meja kosong' }: ChainBoardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 320, h: 160 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (): void => {
      const rect = el.getBoundingClientRect();
      setSize({ w: Math.max(120, rect.width), h: Math.max(60, rect.height) });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const layout = useMemo(() => layoutChain(chain, size.w - 12, size.h - 12, { maxU, minU }), [chain, size.w, size.h, maxU, minU]);

  const lastIndex = chain.length - 1;
  return (
    <div className="table">
      <div className="table__body" ref={ref}>
        {chain.length === 0 ? (
          <div className="table__empty">{emptyText}</div>
        ) : (
        <div className="chain" style={{ width: layout.width, height: layout.height }}>
          {layout.connectors.map((c, i) => (
            <span
              key={`c${i}`}
              className="chain__connector"
              style={{ left: c.x, top: Math.min(c.y1, c.y2), height: Math.abs(c.y2 - c.y1) }}
            />
          ))}
          {layout.tiles.map((t) => {
            const tile = chain[t.index];
            return (
              <div
                key={`t${t.index}-${tile.id}`}
                className={`chain__tile${highlightLast && t.index === lastIndex ? ' chain__tile--last' : ''}`}
                style={{ left: t.x, top: t.y }}
              >
                <TileView
                  id={tile.id}
                  orientation={t.vertical ? 'v' : 'h'}
                  values={[tile.left, tile.right]}
                  size={layout.u}
                  fresh={highlightLast && t.index === lastIndex}
                />
              </div>
            );
          })}
        </div>
        )}
      </div>
      {chain.length > 0 && (
        <div className="ends">
          <span className="end-badge">
            kiri <b>{chain[0].left}</b>
          </span>
          <span className="end-badge">
            kanan <b>{chain[lastIndex].right}</b>
          </span>
        </div>
      )}
    </div>
  );
}
