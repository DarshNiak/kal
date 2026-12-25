import { TUNING } from '../tuning';
import type { Rng } from './rng';

export const EMPTY = 0;
export const SAND = 1;
export const WATER = 2;
export const SEED = 3;
export const PLANT = 4;
export type Material = 1 | 2 | 3;

const G = TUNING.grid;
export const N = G.size;
export const H = G.height;
export const LAYER = N * N;
const LIP = G.lip;
const CHUNK = 4; // must be at least waterReach, so waking the 8 chunks around is enough
const CN = N / CHUNK;

const DX = [1, 1, 0, -1, -1, -1, 0, 1];
const DY = [0, 1, 1, 1, 0, -1, -1, -1];
const OFF = DX.map((dx, i) => dx + DY[i]! * N);

/** 1 for columns that belong to the island disc. */
export const INSIDE = new Uint8Array(LAYER);
/** Distance from the centre and angle of each column. */
export const DIST = new Float32Array(LAYER);
export const ANGLE = new Float32Array(LAYER);
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - N / 2;
    const dy = y + 0.5 - N / 2;
    const c = x + y * N;
    DIST[c] = Math.hypot(dx, dy);
    ANGLE[c] = Math.atan2(dy, dx);
    INSIDE[c] = DIST[c]! <= G.radius ? 1 : 0;
  }
}

/** Grains that left the grid since the view last looked. A full ring drops the oldest. */
export const SPILL_RING = 2048;

export class Grid {
  readonly cells = new Uint8Array(LAYER * H);
  /** Steps a seed has been touching water. */
  private readonly contact = new Uint8Array(LAYER * H);
  /** Height of the solid pile in each column: filled cells counted up from the ground. */
  readonly pile = new Uint8Array(LAYER);
  /** One above the highest filled cell, including grains in the air. */
  readonly top = new Uint8Array(LAYER);

  placed = 0;
  spilled = 0;
  /** Goes up whenever any cell changes. */
  version = 0;

  readonly spillColumn = new Uint16Array(SPILL_RING);
  readonly spillZ = new Uint8Array(SPILL_RING);
  readonly spillType = new Uint8Array(SPILL_RING);

  private active = new Uint8Array(CN * CN);
  private readonly changed = new Uint8Array(CN * CN);
  private tick = 0;

  constructor(private readonly rng: Rng) {}

  step(): void {
    const { cells, active, top } = this;
    const flip = this.tick++ & 3;
    const fx = flip & 1 ? CHUNK * CN - 1 : 0;
    const fy = flip & 2 ? N - 1 : 0;

    let highest = 0;
    for (let c = 0; c < LAYER; c++) if (top[c]! > highest) highest = top[c]!;

    // Every move goes down, or swaps water up into a cell already visited, so
    // going from the bottom up handles each grain once.
    for (let z = 0; z < highest; z++) {
      const base = z * LAYER;
      for (let cy = 0; cy < CN; cy++) {
        for (let cx = 0; cx < CN; cx++) {
          const ch = fx ? CN - 1 - cx : cx;
          const cv = fy ? CN - 1 - cy : cy;
          if (!active[ch + cv * CN]) continue;
          for (let ly = 0; ly < CHUNK; ly++) {
            const y = fy ? cv * CHUNK + CHUNK - 1 - ly : cv * CHUNK + ly;
            for (let lx = 0; lx < CHUNK; lx++) {
              const x = fx ? ch * CHUNK + CHUNK - 1 - lx : ch * CHUNK + lx;
              const c = x + y * N;
              const t = cells[base + c]!;
              if (t === EMPTY || t === PLANT) continue;
              if (t === WATER) this.stepWater(c, z);
              else if (!this.stepSolid(c, z, t) && t === SEED) this.stepSprout(c, z);
            }
          }
        }
      }
    }
    this.refresh();
  }

  private stepSolid(c: number, z: number, t: number): boolean {
    if (z === 0) return false;
    const { cells } = this;
    const i = z * LAYER + c;
    const below = cells[i - LAYER]!;
    if (below === EMPTY) {
      this.move(i, i - LAYER, c, c);
      return true;
    }
    if (below === WATER) {
      cells[i] = WATER;
      cells[i - LAYER] = t;
      this.contact[i - LAYER] = this.contact[i]!;
      this.contact[i] = 0;
      this.mark(c);
      return true;
    }
    const drop = t === SEED ? 2 : 1; // seeds need two open levels: steeper piles
    if (z < drop) return false;
    const start = this.rng.int(8);
    for (let k = 0; k < 8; k++) {
      const off = OFF[(start + k) & 7]!;
      const nc = c + off;
      if (!INSIDE[nc]) {
        if (z - drop >= LIP) {
          this.spill(i, c, z);
          return true;
        }
        continue;
      }
      const n = i + off;
      if (cells[n] !== EMPTY || cells[n - LAYER] !== EMPTY) continue;
      if (drop === 2 && cells[n - 2 * LAYER] !== EMPTY) continue;
      this.move(i, n - LAYER, c, nc);
      return true;
    }
    return false;
  }

  private stepWater(c: number, z: number): void {
    if (z === 0) return;
    const { cells } = this;
    const i = z * LAYER + c;
    if (cells[i - LAYER] === EMPTY) {
      this.move(i, i - LAYER, c, c);
      return;
    }
    const start = this.rng.int(8);
    let blocked = 0;
    for (let d = 1; d <= G.waterReach && blocked !== 255; d++) {
      for (let k = 0; k < 8; k++) {
        const dir = (start + k) & 7;
        if (blocked & (1 << dir)) continue;
        const off = OFF[dir]! * d;
        const nc = c + off;
        if (!INSIDE[nc]) {
          if (z >= LIP) {
            this.spill(i, c, z);
            return;
          }
          blocked |= 1 << dir;
          continue;
        }
        const n = i + off;
        if (cells[n] !== EMPTY) {
          blocked |= 1 << dir;
          continue;
        }
        if (cells[n - LAYER] === EMPTY) {
          this.move(i, n - LAYER, c, nc);
          return;
        }
      }
    }
  }

  private stepSprout(c: number, z: number): void {
    const { cells, contact } = this;
    const i = z * LAYER + c;
    const wet =
      cells[i + 1] === WATER ||
      cells[i - 1] === WATER ||
      cells[i + N] === WATER ||
      cells[i - N] === WATER ||
      (z + 1 < H && cells[i + LAYER] === WATER) ||
      (z > 0 && cells[i - LAYER] === WATER);
    if (!wet) {
      contact[i] = 0;
      return;
    }
    this.mark(c);
    if (++contact[i]! >= G.sproutSteps) {
      cells[i] = PLANT;
      contact[i] = 0;
    }
  }

  private move(from: number, to: number, cFrom: number, cTo: number): void {
    this.cells[to] = this.cells[from]!;
    this.cells[from] = EMPTY;
    this.contact[to] = this.contact[from]!;
    this.contact[from] = 0;
    this.mark(cFrom);
    this.mark(cTo);
  }

  private spill(i: number, c: number, z: number): void {
    this.logSpill(c, z, this.cells[i]!);
    this.cells[i] = EMPTY;
    this.contact[i] = 0;
    this.mark(c);
  }

  private logSpill(c: number, z: number, type: number): void {
    const s = this.spilled++ % SPILL_RING;
    this.spillColumn[s] = c;
    this.spillZ[s] = z;
    this.spillType[s] = type;
  }

  private mark(c: number): void {
    this.changed[((c & (N - 1)) >> 2) + (c >> 8) * CN] = 1;
  }

  /** Re-measure changed columns and wake them and their neighbours for the next step. */
  private refresh(): void {
    const { active, changed } = this;
    active.fill(0);
    let any = false;
    for (let cy = 0; cy < CN; cy++) {
      for (let cx = 0; cx < CN; cx++) {
        const k = cx + cy * CN;
        if (!changed[k]) continue;
        changed[k] = 0;
        any = true;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const ax = cx + dx;
            const ay = cy + dy;
            if (ax >= 0 && ay >= 0 && ax < CN && ay < CN) active[ax + ay * CN] = 1;
          }
        }
        for (let y = cy * CHUNK; y < (cy + 1) * CHUNK; y++) {
          for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) this.measure(x + y * N);
        }
      }
    }
    if (any) this.version++;
  }

  private measure(c: number): void {
    const { cells } = this;
    let p = 0;
    while (p < H && cells[p * LAYER + c] !== EMPTY) p++;
    let t = H;
    while (t > p && cells[(t - 1) * LAYER + c] === EMPTY) t--;
    this.pile[c] = p;
    this.top[c] = t;
  }

  /**
   * Put one grain on top of the pile at a column. Where the pile is too high the
   * grain rolls outwards, over the edge if need be. It always ends up somewhere.
   */
  add(type: number, x: number, y: number): void {
    this.placed++;
    const mid = N / 2;
    let px = x;
    let py = y;
    let ux = x + 0.5 - mid;
    let uy = y + 0.5 - mid;
    const len = Math.hypot(ux, uy);
    if (len < 1) {
      const a = this.rng.next() * Math.PI * 2;
      ux = Math.cos(a);
      uy = Math.sin(a);
    } else {
      ux /= len;
      uy /= len;
    }
    for (;;) {
      const ix = Math.round(px);
      const iy = Math.round(py);
      const out = ix < 0 || iy < 0 || ix >= N || iy >= N;
      const c = out ? 0 : ix + iy * N;
      if (out || !INSIDE[c]) {
        const ex = Math.min(N - 1, Math.max(0, ix));
        const ey = Math.min(N - 1, Math.max(0, iy));
        this.logSpill(ex + ey * N, LIP, type);
        return;
      }
      const z = this.pile[c]!;
      if (z <= H - G.topMargin) {
        this.cells[z * LAYER + c] = type;
        this.contact[z * LAYER + c] = 0;
        this.measure(c);
        this.changed[(ix >> 2) + (iy >> 2) * CN] = 1;
        this.active[(ix >> 2) + (iy >> 2) * CN] = 1;
        return;
      }
      px += ux;
      py += uy;
    }
  }

  /** Scatter grains over the pour area. */
  pour(type: Material, x: number, y: number, grains: number): void {
    const w = TUNING.jars.pourWidth;
    const half = (w - 1) / 2;
    for (let g = 0; g < grains; g++) {
      this.add(type, Math.round(x) + this.rng.int(w) - half, Math.round(y) + this.rng.int(w) - half);
    }
  }

  /** Tell the view that cells changed outside a step. */
  touch(): void {
    this.version++;
  }

  count(): number {
    let n = 0;
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i]) n++;
    return n;
  }
}
