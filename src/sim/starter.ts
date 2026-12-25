import { TUNING } from '../tuning';
import { Result, type Pressed } from './press';
import { Rng } from './rng';

const W = TUNING.press.wedges;
/** Shares of sand, water and seed that give each result. */
const SHARES: Record<Result, [number, number, number]> = {
  [Result.Clay]: [0, 0, 0],
  [Result.Glass]: [255, 0, 0],
  [Result.Crystal]: [0, 255, 0],
  [Result.Fern]: [0, 0, 255],
  [Result.Agate]: [128, 127, 0],
  [Result.Amber]: [128, 0, 127],
  [Result.Jade]: [0, 128, 127],
  [Result.Opal]: [85, 85, 85],
};
/** Rare results stay rare, so the player's own first one is special. */
const DRAW = [0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 5, 6];

/** Ready-made layers, so the first Press lands on a tower and not on nothing. */
export function starterLayers(count: number): Pressed[] {
  const rng = new Rng(2026);
  return Array.from({ length: count }, () => {
    const wedges = new Uint8Array(W * 4);
    const results = new Uint8Array(W);
    let w = 0;
    let last = -1;
    while (w < W) {
      let r = DRAW[rng.int(DRAW.length)]!;
      if (r === last) r = Result.Clay;
      last = r;
      const fill = r === Result.Clay ? 20 : 110 + rng.int(146);
      for (let n = 4 + rng.int(9); n > 0 && w < W; n--, w++) {
        results[w] = r;
        wedges.set([...SHARES[r as Result], fill], w * 4);
      }
    }
    return { layer: { v: 1 as const, seed: rng.int(4294967296), wedges }, results };
  });
}
