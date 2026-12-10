/**
 * Tata letak rantai kartu di meja.
 *
 * Rantai digambar mendatar, lalu "berbelok" ke baris berikutnya bila terlalu panjang
 * (boustrophedon: baris genap kiri→kanan, baris ganjil kanan→kiri) sehingga kartu
 * tetap tersambung secara visual. Kartu kembar digambar tegak (melintang).
 */

import type { ChainTile } from '../engine/board';
import { isDouble } from '../engine/tiles';

export interface PlacedTile {
  /** Indeks dalam rantai (0 = ujung kiri). */
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  vertical: boolean;
}

export interface Connector {
  x: number;
  y1: number;
  y2: number;
}

export interface ChainLayout {
  /** Ukuran sisi pendek kartu (px). */
  u: number;
  tiles: PlacedTile[];
  connectors: Connector[];
  width: number;
  height: number;
}

export interface LayoutOptions {
  maxU?: number;
  minU?: number;
}

function build(chain: readonly ChainTile[], u: number, availW: number): ChainLayout {
  const gap = Math.max(1, Math.round(u * 0.06));
  const rowGap = Math.max(4, Math.round(u * 0.5));

  const rows: { items: { index: number; width: number; vertical: boolean }[]; width: number; height: number }[] = [];
  let current = { items: [] as { index: number; width: number; vertical: boolean }[], width: 0, height: u };
  for (let i = 0; i < chain.length; i++) {
    const vertical = isDouble(chain[i].id);
    const width = (vertical ? u : 2 * u) + gap;
    if (current.items.length > 0 && current.width + width - gap > availW) {
      rows.push(current);
      current = { items: [], width: 0, height: u };
    }
    current.items.push({ index: i, width, vertical });
    current.width += width;
    if (vertical) current.height = 2 * u;
  }
  if (current.items.length > 0) rows.push(current);

  const blockWidth = rows.reduce((m, r) => Math.max(m, r.width - gap), 0);
  const tiles: PlacedTile[] = [];
  const connectors: Connector[] = [];
  let y = 0;
  const centers: number[] = [];

  rows.forEach((row, r) => {
    const reversed = r % 2 === 1;
    let x = reversed ? blockWidth - (row.width - gap) : 0;
    const rowTop = y;
    centers.push(rowTop + row.height / 2);
    for (const item of row.items) {
      const w = item.width - gap;
      const h = item.vertical ? 2 * u : u;
      tiles.push({
        index: item.index,
        x,
        y: rowTop + (row.height - h) / 2,
        width: w,
        height: h,
        vertical: item.vertical,
      });
      x += item.width;
    }
    y += row.height + rowGap;
  });

  for (let r = 0; r + 1 < rows.length; r++) {
    const atRight = r % 2 === 0;
    connectors.push({
      x: atRight ? blockWidth - gap / 2 : gap / 2,
      y1: centers[r],
      y2: centers[r + 1],
    });
  }

  return { u, tiles, connectors, width: blockWidth, height: Math.max(0, y - rowGap) };
}

/** Pilih ukuran kartu terbesar yang membuat rantai muat di area yang tersedia. */
export function layoutChain(chain: readonly ChainTile[], availW: number, availH: number, options: LayoutOptions = {}): ChainLayout {
  const maxU = options.maxU ?? 46;
  const minU = options.minU ?? 12;
  if (chain.length === 0) return { u: maxU, tiles: [], connectors: [], width: 0, height: 0 };

  let best: ChainLayout | null = null;
  for (let u = maxU; u >= minU; u -= 2) {
    const layout = build(chain, u, availW);
    best = layout;
    if (layout.height <= availH && layout.width <= availW) break;
  }
  return best!;
}
