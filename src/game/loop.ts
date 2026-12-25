import { Grid, type Material } from '../sim/grid';
import { Rng } from '../sim/rng';
import { landBlob, planSky, type Blob } from '../sim/sky';
import { TUNING } from '../tuning';

export type State = 'fall' | 'play';

/** One pour step on its way down from the jar. */
export interface Stream {
  type: Material;
  x: number;
  y: number;
  grains: number;
  step: number;
}

const J = TUNING.jars;

/** One day: everything that decides the layer. Advances only in fixed steps. */
export class Day {
  readonly grid: Grid;
  readonly blobs: Blob[];
  readonly jars = [J.capacity, J.capacity, J.capacity];
  readonly stream: Stream[] = [];
  state: State = 'fall';
  step = 0;
  /** Step at which the first blob leaves the sky. */
  readonly skyOpens = Math.round((TUNING.day.puffMs * TUNING.grid.stepsPerSecond) / 1000);
  /** Blobs landed so far, in landing order. */
  landed = 0;

  private pourType: Material | 0 = 0;
  private pourX = 0;
  private pourY = 0;

  constructor(readonly seed: number) {
    const rng = new Rng(seed);
    this.blobs = planSky(rng);
    this.grid = new Grid(rng);
    for (let i = 0; i < J.flightSteps; i++) {
      this.stream.push({ type: 1, x: 0, y: 0, grains: 0, step: 0 });
    }
  }

  pourAt(type: Material, x: number, y: number): void {
    this.pourType = type;
    this.pourX = x;
    this.pourY = y;
  }

  stopPour(): void {
    this.pourType = 0;
  }

  /** The material leaving a jar right now, or 0. */
  get pouring(): Material | 0 {
    return this.pourType && this.jars[this.pourType - 1]! > 0 ? this.pourType : 0;
  }

  advance(): void {
    const slot = this.stream[this.step % J.flightSteps]!;
    if (slot.grains) this.grid.pour(slot.type, slot.x, slot.y, slot.grains);
    slot.grains = 0;

    for (let m = 1; m <= 3; m++) {
      const left = this.jars[m - 1]!;
      if (m === this.pourType) {
        const n = Math.min(J.grainsPerStep, left);
        this.jars[m - 1] = left - n;
        slot.type = m as Material;
        slot.x = this.pourX;
        slot.y = this.pourY;
        slot.grains = n;
        slot.step = this.step;
      } else {
        this.jars[m - 1] = Math.min(J.capacity, left + J.refillPerStep);
      }
    }

    while (this.landed < this.blobs.length) {
      const b = this.blobs[this.landed]!;
      if (this.step < this.skyOpens + b.landStep) break;
      landBlob(this.grid, b);
      this.landed++;
    }
    if (this.landed === this.blobs.length) this.state = 'play';

    this.grid.step();
    this.step++;
  }
}
