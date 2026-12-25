import { Grid, type Material } from '../sim/grid';
import { pressGrid, type Pressed } from '../sim/press';
import { Rng } from '../sim/rng';
import { landBlob, planSky, type Blob } from '../sim/sky';
import { TUNING } from '../tuning';

export type State = 'fall' | 'play' | 'pull' | 'press' | 'pride';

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
      if (m === this.pourType) {
        const left = this.jars[m - 1]!;
        const n = Math.min(J.grainsPerStep, left);
        this.jars[m - 1] = left - n;
        slot.type = m as Material;
        slot.x = this.pourX;
        slot.y = this.pourY;
        slot.grains = n;
        slot.step = this.step;
      }
    }

    while (this.landed < this.blobs.length) {
      const b = this.blobs[this.landed]!;
      if (this.step < this.skyOpens + b.landStep) break;
      landBlob(this.grid, b);
      this.landed++;
    }

    this.grid.step();
    this.step++;
  }

  /** Land everything already on its way, so nothing the player poured is left out of the Press. */
  finish(): void {
    this.stopPour();
    for (const s of this.stream) {
      if (s.grains) this.grid.pour(s.type, s.x, s.y, s.grains);
      s.grains = 0;
    }
    while (this.landed < this.blobs.length && this.step >= this.skyOpens + this.blobs[this.landed]!.startStep) {
      landBlob(this.grid, this.blobs[this.landed]!);
      this.landed++;
    }
    this.grid.touch();
  }
}

/** Moments the outside world (sound, vibration, dust) reacts to. */
export interface GameEvents {
  armed?(): void;
  press?(): void;
  impact?(): void;
  burst?(): void;
  newDay?(): void;
}

const S = TUNING.slam;

/** The whole loop: fall, play, pull, press, pride, and round again. */
export class Game {
  day: Day;
  /** Finished layers, oldest first. */
  readonly layers: Pressed[] = [];
  presses = 0;
  /** 0 to 1: how far the cord is down. */
  pull = 0;
  armed = false;
  /** ms since the Press began, or -1. */
  clock = -1;
  /** The layer being pressed. */
  current: Pressed | null = null;
  /** ms since this day began. */
  dayTime = 0;
  /** Debug: hold the clock still. */
  held = false;

  private holding = false;
  private springFrom = 0;
  private springTime = 0;

  constructor(seed: number, private readonly on: GameEvents = {}) {
    this.day = new Day(seed);
  }

  get state(): State {
    if (this.clock >= S.revealEnd) return 'pride';
    if (this.clock >= 0) return 'press';
    if (this.holding) return 'pull';
    return this.day.landed < this.day.blobs.length ? 'fall' : 'play';
  }

  get pressing(): boolean {
    return this.clock >= 0;
  }

  setPull(p: number): void {
    if (this.pressing) return;
    this.holding = true;
    this.pull = Math.min(1, Math.max(0, p));
    if (this.pull >= 1 && !this.armed) {
      this.armed = true;
      this.on.armed?.();
    } else if (this.pull < TUNING.cord.keepArmed) {
      this.armed = false;
    }
  }

  releasePull(): void {
    if (!this.holding || this.pressing) return;
    this.holding = false;
    if (this.armed) this.press();
    else this.springBack();
  }

  /** Let go without pressing, for example when the tab is hidden. */
  cancelPull(): void {
    if (!this.holding) return;
    this.holding = false;
    this.springBack();
  }

  private springBack(): void {
    this.armed = false;
    this.springFrom = this.pull;
    this.springTime = 0;
  }

  press(): void {
    if (this.pressing) return;
    this.holding = this.armed = false;
    this.pull = 1;
    this.day.finish();
    this.current = pressGrid(this.day.grid, this.day.seed);
    this.presses++;
    this.clock = 0;
    this.on.press?.();
  }

  /** A tap after the Reveal goes straight to the new day. */
  skip(): void {
    if (this.clock >= S.revealEnd) this.newDay();
  }

  private newDay(): void {
    this.layers.push(this.current!);
    this.current = null;
    this.clock = -1;
    this.pull = 0;
    this.springFrom = 0;
    this.dayTime = 0;
    this.held = false;
    const next = Math.floor(new Rng(this.day.seed).next() * 4294967296);
    this.day = new Day(next);
    this.on.newDay?.();
  }

  /** Advance everything that is not the simulation. */
  update(ms: number): void {
    if (this.pressing) {
      if (this.held) return;
      const before = this.clock;
      this.clock += ms;
      if (before < S.slamEnd && this.clock >= S.slamEnd) this.on.impact?.();
      if (before < S.freezeEnd && this.clock >= S.freezeEnd) this.on.burst?.();
      if (this.clock >= S.prideEnd) this.newDay();
      return;
    }
    this.dayTime += ms;
    if (!this.holding && this.pull > 0) {
      this.springTime += ms;
      const t = Math.min(1, this.springTime / TUNING.cord.springBackMs);
      this.pull = t >= 1 ? 0 : Math.max(0, this.springFrom * (1 - t) ** 2 * (1 + 2 * t));
    }
  }
}

/** Thumb travel (as a share of the full pull) to cord progress: each bit moves less than the last. */
export function cordProgress(thumb: number): number {
  const r = TUNING.cord.resistance;
  return Math.min(1, Math.max(0, (1 - Math.exp(-r * thumb)) / r));
}
