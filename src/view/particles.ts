import * as THREE from 'three';
import type { Day } from '../game/loop';
import { EMPTY, LAYER, N, SEED, SPILL_RING, WATER } from '../sim/grid';
import { Rng } from '../sim/rng';
import { TUNING } from '../tuning';
import { Beads, roundPebble } from './beads';

const G = TUNING.grid;
const L = TUNING.look;
const S = TUNING.sky;
const J = TUNING.jars;
const POOL = L.particles;
const DUST = 5;

export const toMetres = (cell: number): number => (cell + 0.5 - N / 2) * G.cellWidth;

/** Everything that flies: the pour, sky blobs, loose grains, and grains going over the edge. */
export class ParticleView {
  /** Things that fly free. */
  readonly group = new THREE.Group();
  /** Grains that belong to the pile, and are squashed with it. */
  readonly pile = new THREE.Group();
  private readonly loosened = new Beads(roundPebble(0), L.maxBeads);
  private readonly flying = new Beads(roundPebble(0), POOL);
  private beads = this.loosened;
  private readonly balls = new Beads(roundPebble(3), S.order.length);
  private readonly colours = [
    new THREE.Color(TUNING.colours.clay),
    new THREE.Color(TUNING.colours.sand),
    new THREE.Color(TUNING.colours.water),
    new THREE.Color(TUNING.colours.seed),
    new THREE.Color(TUNING.colours.plant),
    new THREE.Color(TUNING.colours.dustPale),
  ];

  // Particle pool
  private readonly p = new Float32Array(POOL * 3);
  private readonly v = new Float32Array(POOL * 3);
  private readonly life = new Float32Array(POOL);
  private readonly weight = new Float32Array(POOL);
  private readonly size = new Float32Array(POOL);
  private readonly kind = new Uint8Array(POOL);
  private next = 0;

  private readonly rng = new Rng(0xbead); // looks only, never the simulation
  private spillSeen = 0;
  private landedSeen = 0;

  constructor() {
    this.loosened.mesh.castShadow = this.flying.mesh.castShadow = this.balls.mesh.castShadow = true;
    this.group.add(this.flying.mesh, this.balls.mesh);
    this.pile.add(this.loosened.mesh);
  }

  reset(): void {
    this.spillSeen = this.landedSeen = 0;
  }

  /** A ring of dust shoots out from the edge at height y. */
  burst(y: number): void {
    const r = G.radius * G.cellWidth + 0.5;
    for (let k = 0; k < TUNING.slam.dust; k++) {
      const a = ((k + this.rng.next()) / TUNING.slam.dust) * Math.PI * 2;
      const v = this.rng.range(7, 17);
      this.spawn(DUST, Math.cos(a) * r, y + this.rng.range(-0.7, 0.7), Math.sin(a) * r, Math.cos(a) * v, this.rng.range(0.5, 5), Math.sin(a) * v, this.rng.range(0.45, 0.95), this.rng.range(0.25, 0.75), 0.25);
    }
  }

  private spawn(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, weight = 1): void {
    const i = this.next;
    this.next = (i + 1) % POOL;
    this.kind[i] = kind;
    this.p[i * 3] = x;
    this.p[i * 3 + 1] = y;
    this.p[i * 3 + 2] = z;
    this.v[i * 3] = vx;
    this.v[i * 3 + 1] = vy;
    this.v[i * 3 + 2] = vz;
    this.life[i] = life;
    this.size[i] = size;
    this.weight[i] = weight;
  }

  update(day: Day, alpha: number, dt: number, heightAt: (x: number, z: number) => number): void {
    this.spills(day);
    this.landings(day);
    this.beads = this.flying;
    this.beads.begin();
    this.pool(dt);
    this.beads.end();
    this.beads = this.loosened;
    this.beads.begin();
    this.stream(day, alpha, heightAt);
    this.loose(day, alpha);
    this.beads.end();
    this.blobs(day, alpha, heightAt);
  }

  /** One grain, shaped by material so colour is not the only difference. */
  private grain(kind: number, x: number, y: number, z: number, size: number, speed: number, h: number): void {
    const c = this.colours[kind]!;
    const tint = 0.88 + 0.24 * h;
    if (kind === WATER) this.beads.push(x, y, z, size * 0.85, size * (1.1 + speed), size * 0.85, c, tint + 0.08);
    else if (kind === SEED) this.beads.push(x, y, z, size * 1.35, size * 0.9, size * 0.85, c, tint, h * 6.28);
    else this.beads.push(x, y, z, size, size * (1 + speed * 0.4), size, c, tint);
  }

  private stream(day: Day, alpha: number, heightAt: (x: number, z: number) => number): void {
    const spread = ((J.pourWidth - 1) / 2) * G.cellWidth;
    for (const s of day.stream) {
      if (!s.grains) continue;
      const cx = toMetres(s.x);
      const cz = toMetres(s.y);
      const base = heightAt(cx, cz);
      const n = Math.ceil((L.beadsPerPourStep * s.grains) / J.grainsPerStep);
      for (let k = 0; k < n; k++) {
        const h1 = fract(Math.sin(s.step * 12.9898 + k * 78.233) * 43758.5453);
        const h2 = fract(h1 * 97.31 + k * 0.618);
        const h3 = fract(h2 * 57.77 + 0.37);
        const t = (day.step - 1 - s.step + alpha + h3) / J.flightSteps;
        if (t < 0 || t > 1) continue;
        const a = h1 * Math.PI * 2;
        const r = Math.sqrt(h2) * spread * (0.3 + 0.7 * t);
        const y = base + L.streamHeight * (1 - t * (0.35 + 0.65 * t));
        this.grain(s.type, cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, 0.2 + 0.09 * h3, 0.3 + 0.7 * t, h2);
      }
    }
  }

  /** Grains in the grid with air under them. */
  private loose(day: Day, alpha: number): void {
    const { cells, pile, top } = day.grid;
    for (let c = 0; c < LAYER; c++) {
      if (top[c] === pile[c]) continue;
      for (let z = pile[c]!; z < top[c]!; z++) {
        const t = cells[z * LAYER + c]!;
        if (t === EMPTY) continue;
        if (this.beads.full) return;
        const y = (z + 1 - alpha) * G.cellHeight;
        this.grain(t, toMetres(c % N), y, toMetres(Math.floor(c / N)), 0.24, 0.3, fract(c * 0.618 + z * 0.37));
      }
    }
  }

  private spills(day: Day): void {
    const g = day.grid;
    let from = Math.max(this.spillSeen, g.spilled - SPILL_RING);
    // A very big spill would only recycle the pool; look at the newest part.
    from = Math.max(from, g.spilled - POOL);
    for (let s = from; s < g.spilled; s++) {
      if (s % L.spillEvery) continue;
      const i = s % SPILL_RING;
      const c = g.spillColumn[i]!;
      const x = toMetres(c % N);
      const z = toMetres(Math.floor(c / N));
      const d = Math.hypot(x, z) || 1;
      const out = (G.radius * G.cellWidth + 0.9) / d;
      const push = this.rng.range(1.2, 2.6);
      const water = g.spillType[i] === WATER;
      this.spawn(
        g.spillType[i]!,
        x * out + this.rng.range(-0.25, 0.25),
        g.spillZ[i]! * G.cellHeight + 0.35,
        z * out + this.rng.range(-0.25, 0.25),
        (x / d) * push,
        water ? 0 : this.rng.range(0, 2),
        (z / d) * push,
        1.5,
        water ? this.rng.range(0.28, 0.42) : this.rng.range(0.2, 0.32),
      );
    }
    this.spillSeen = g.spilled;
  }

  /** A crown of bits when a blob lands. */
  private landings(day: Day): void {
    for (; this.landedSeen < day.landed; this.landedSeen++) {
      const b = day.blobs[this.landedSeen]!;
      const r = b.radius * G.cellWidth;
      for (let k = 0; k < 26; k++) {
        const a = (k / 26) * Math.PI * 2 + this.rng.range(-0.1, 0.1);
        const v = this.rng.range(2.5, 6);
        this.spawn(
          b.type,
          toMetres(b.x) + Math.cos(a) * r,
          this.rng.range(0.4, 1.4),
          toMetres(b.y) + Math.sin(a) * r,
          Math.cos(a) * v,
          this.rng.range(4, 9),
          Math.sin(a) * v,
          this.rng.range(0.45, 0.75),
          this.rng.range(0.2, 0.42),
        );
      }
    }
  }

  private pool(dt: number): void {
    const { p, v, life } = this;
    for (let i = 0; i < POOL; i++) {
      if (life[i]! <= 0) continue;
      life[i]! -= dt;
      const j = i * 3;
      v[j + 1]! -= L.gravity * this.weight[i]! * dt;
      if (this.kind[i] === DUST) {
        const drag = Math.exp(-dt * 4);
        v[j]! *= drag;
        v[j + 2]! *= drag;
      }
      p[j]! += v[j]! * dt;
      p[j + 1]! += v[j + 1]! * dt;
      p[j + 2]! += v[j + 2]! * dt;
      const size = this.size[i]! * Math.min(1, Math.max(0, life[i]!) * 5);
      this.grain(this.kind[i]!, p[j]!, p[j + 1]!, p[j + 2]!, size, Math.min(1.2, Math.abs(v[j + 1]!) * 0.06), fract(i * 0.618));
    }
  }

  private blobs(day: Day, alpha: number, heightAt: (x: number, z: number) => number): void {
    this.balls.begin();
    for (let i = day.landed; i < day.blobs.length; i++) {
      const b = day.blobs[i]!;
      const t = (day.step - 1 + alpha - day.skyOpens - b.startStep) / S.flightSteps;
      if (t < 0) continue;
      const x = toMetres(b.x);
      const z = toMetres(b.y);
      const f = Math.min(1, t);
      const r = b.radius * G.cellWidth * Math.min(1, f * 5);
      const stretch = 1 + 0.35 * f;
      const wobble = 1 + 0.06 * Math.sin(t * 22 + i);
      const y = heightAt(x, z) + r * 0.6 + S.dropFrom * (1 - f * f);
      this.balls.push(x, y, z, (r / Math.sqrt(stretch)) * wobble, r * stretch * 0.75, r / Math.sqrt(stretch) / wobble, this.colours[b.type]!);
    }
    this.balls.end();
  }
}

function fract(x: number): number {
  return x - Math.floor(x);
}
