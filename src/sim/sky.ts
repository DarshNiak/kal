import { TUNING } from '../tuning';
import { N, type Grid, type Material } from './grid';
import { Rng } from './rng';

export interface Blob {
  type: Material;
  /** Centre, in cells. */
  x: number;
  y: number;
  /** Cells. The blob is twice as many cells high. */
  radius: number;
  /** Steps after the sky opens. */
  startStep: number;
  landStep: number;
}

export function planSky(rng: Rng): Blob[] {
  const S = TUNING.sky;
  const count = S.order.length;
  const gap = (Math.PI * 2) / count;
  const start = rng.next() * Math.PI * 2;
  return S.order.map((type, i) => {
    const a = start + gap * (i + rng.range(-S.angleJitter, S.angleJitter));
    const d = rng.range(S.minDistance, S.maxDistance) * TUNING.grid.radius;
    const startStep = Math.round((i * S.gapMs * TUNING.grid.stepsPerSecond) / 1000);
    return {
      type: type as Material,
      x: N / 2 - 0.5 + Math.cos(a) * d,
      y: N / 2 - 0.5 + Math.sin(a) * d,
      radius: rng.range(S.minRadius, S.maxRadius),
      startStep,
      landStep: startStep + S.flightSteps,
    };
  });
}

/** Turn a landing blob into grains: an egg as wide as it is high in cells, set on the pile. */
export function landBlob(grid: Grid, b: Blob): void {
  const r = b.radius;
  for (let y = Math.floor(b.y - r); y <= Math.ceil(b.y + r); y++) {
    for (let x = Math.floor(b.x - r); x <= Math.ceil(b.x + r); x++) {
      const d2 = (x - b.x) ** 2 + (y - b.y) ** 2;
      if (d2 >= r * r) continue;
      const cells = Math.round(2 * Math.sqrt(r * r - d2));
      for (let k = 0; k < cells; k++) grid.add(b.type, x, y);
    }
  }
}

/** Which sky a day has. Depends on the seed alone, so a saved layer can show it again. */
export function skyOf(seed: number): number {
  return new Rng(seed ^ 0x5ca1ab1e).int(TUNING.colours.skies.length);
}
