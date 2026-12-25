import { TUNING } from '../tuning';
import { ANGLE, DIST, EMPTY, H, INSIDE, LAYER, SAND, WATER, type Grid } from './grid';

export interface LayerV1 {
  v: 1;
  seed: number; // 32-bit, drives pattern detail and sky colours
  wedges: Uint8Array; // 64 × 4 bytes: sand, water, seed shares (0–255), fill (0–255)
}

export enum Result {
  Clay,
  Glass,
  Crystal,
  Fern,
  Agate,
  Amber,
  Jade,
  Opal,
}

/** Index: 1 for sand + 2 for water + 4 for seeds. */
const BY_MASK = [
  Result.Clay,
  Result.Glass,
  Result.Crystal,
  Result.Agate,
  Result.Fern,
  Result.Amber,
  Result.Jade,
  Result.Opal,
];

/** What one wedge becomes, from its exact weighted totals. */
export function wedgeResult(sand: number, water: number, seed: number): Result {
  const P = TUNING.press;
  const total = sand + water + seed;
  if (total < P.minTotal) return Result.Clay;
  const least = P.present - P.epsilon;
  let mask = 0;
  if (sand / total >= least) mask |= 1;
  if (water / total >= least) mask |= 2;
  if (seed / total >= least) mask |= 4;
  return BY_MASK[mask]!;
}

const W = TUNING.press.wedges;
const WEDGE = new Uint8Array(LAYER);
for (let c = 0; c < LAYER; c++) {
  WEDGE[c] = Math.floor(((ANGLE[c]! + Math.PI) / (Math.PI * 2)) * W) % W;
}

export interface Pressed {
  layer: LayerV1;
  /** One Result per wedge, worked out before the shares are rounded to bytes. */
  results: Uint8Array;
}

export function pressGrid(grid: Grid, seed: number): Pressed {
  const totals = new Float64Array(W * 3);
  for (let c = 0; c < LAYER; c++) {
    if (!INSIDE[c]) continue;
    const weight = DIST[c]! / TUNING.grid.radius;
    const w = WEDGE[c]! * 3;
    for (let z = 0; z < H; z++) {
      const t = grid.cells[z * LAYER + c]!;
      if (t === EMPTY) continue;
      totals[w + (t === SAND ? 0 : t === WATER ? 1 : 2)]! += weight; // plants count as seeds
    }
  }
  const wedges = new Uint8Array(W * 4);
  const results = new Uint8Array(W);
  for (let w = 0; w < W; w++) {
    const sand = totals[w * 3]!;
    const water = totals[w * 3 + 1]!;
    const seeds = totals[w * 3 + 2]!;
    const total = sand + water + seeds;
    results[w] = wedgeResult(sand, water, seeds);
    if (total === 0) continue;
    wedges[w * 4] = Math.round((sand / total) * 255);
    wedges[w * 4 + 1] = Math.round((water / total) * 255);
    wedges[w * 4 + 2] = Math.round((seeds / total) * 255);
    wedges[w * 4 + 3] = Math.round(Math.min(1, total / TUNING.press.fullTotal) * 255);
  }
  return { layer: { v: 1, seed: seed >>> 0, wedges }, results };
}

/** The results in a stripe, most common first. */
export function resultsByShare(results: Uint8Array): Result[] {
  const count = new Array<number>(8).fill(0);
  for (const r of results) count[r]!++;
  return count
    .map((_, r) => r as Result)
    .filter((r) => count[r]! > 0)
    .sort((a, b) => count[b]! - count[a]! || a - b);
}
