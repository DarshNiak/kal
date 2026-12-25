import * as THREE from 'three';
import { TOP_FRAGMENT_PARS, TOP_VERTEX_PARS, SOLID_COLOUR, SOLID_NORMAL, SOLID_POSITION, WATER_COLOUR, WATER_NORMAL, WATER_POSITION } from '../shaders/top';
import { NOISE } from '../shaders/common';
import { DIST, H, INSIDE, LAYER, N, PLANT, SAND, SEED, WATER, type Grid } from '../sim/grid';
import { TUNING } from '../tuning';

const CW = TUNING.grid.cellWidth;
const CH = TUNING.grid.cellHeight;
const R = TUNING.grid.radius * CW;
const half = THREE.DataUtils.toHalfFloat;

/** Columns just outside the disc copy the nearest column inside, so the edge samples cleanly. */
const RIM_TO: number[] = [];
const RIM_FROM: number[] = [];
for (let c = 0; c < LAYER; c++) {
  if (INSIDE[c] || DIST[c]! > TUNING.grid.radius + 3) continue;
  const k = (TUNING.grid.radius - 0.8) / DIST[c]!;
  const x = Math.round(((c % N) + 0.5 - N / 2) * k + N / 2 - 0.5);
  const y = Math.round((Math.floor(c / N) + 0.5 - N / 2) * k + N / 2 - 0.5);
  RIM_TO.push(c);
  RIM_FROM.push(x + y * N);
}

function fillRim(a: Float32Array): void {
  for (let i = 0; i < RIM_TO.length; i++) a[RIM_TO[i]!] = a[RIM_FROM[i]!]!;
}

const KERNEL = [1, 2, 1, 2, 4, 2, 1, 2, 1];
function smooth(src: Float32Array, tmp: Float32Array): void {
  for (let y = 1; y < N - 1; y++) {
    for (let x = 1; x < N - 1; x++) {
      const c = x + y * N;
      if (!INSIDE[c]) {
        tmp[c] = 0;
        continue;
      }
      let sum = 0;
      let weight = 0;
      for (let k = 0; k < 9; k++) {
        const n = c + (k % 3) - 1 + (((k / 3) | 0) - 1) * N;
        if (!INSIDE[n]) continue;
        sum += src[n]! * KERNEL[k]!;
        weight += KERNEL[k]!;
      }
      tmp[c] = sum / weight;
    }
  }
  src.set(tmp);
}

/** Mean over a (2r+1)² square, using running sums. Works on the whole square grid. */
function boxBlur(src: Float32Array, dst: Float32Array, tmp: Float32Array, r: number): void {
  const w = 2 * r + 1;
  for (let pass = 0; pass < 2; pass++) {
    const from = pass ? tmp : src;
    const to = pass ? dst : tmp;
    const along = pass ? N : 1;
    const across = pass ? 1 : N;
    for (let line = 0; line < N; line++) {
      const start = line * across;
      let sum = 0;
      for (let k = -r; k < N; k++) {
        if (k + r < N) sum += from[start + (k + r) * along]!;
        if (k - r - 1 >= 0) sum -= from[start + (k - r - 1) * along]!;
        if (k >= 0) to[start + k * along] = sum / w;
      }
    }
  }
}

function discGeometry(): THREE.BufferGeometry {
  const seg = 144;
  const rings = 42;
  const pos: number[] = [0, 0, 0];
  const index: number[] = [];
  for (let r = 1; r <= rings; r++) {
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const d = (r / rings) * R;
      pos.push(Math.cos(a) * d, 0, Math.sin(a) * d);
    }
  }
  for (let s = 0; s < seg; s++) index.push(0, 1 + ((s + 1) % seg), 1 + s);
  for (let r = 1; r < rings; r++) {
    const a = 1 + (r - 1) * seg;
    const b = a + seg;
    for (let s = 0; s < seg; s++) {
      const t = (s + 1) % seg;
      index.push(a + s, a + t, b + s, a + t, b + t, b + s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(index);
  return g;
}

/** The land and the water on it, drawn from the grid. */
export class TopView {
  readonly group = new THREE.Group();
  /** Drawn height of the land or water in metres, per column. */
  readonly surface = new Float32Array(LAYER);

  private readonly solidTo = new Float32Array(LAYER);
  private readonly waterTo = new Float32Array(LAYER);
  private readonly mixTo = [0, 1, 2, 3].map(() => new Float32Array(LAYER));
  private readonly solid = new Float32Array(LAYER);
  private readonly water = new Float32Array(LAYER);
  private readonly mix = [0, 1, 2, 3].map(() => new Float32Array(LAYER));
  private readonly wide = new Float32Array(LAYER);
  private readonly tmp = new Float32Array(LAYER);
  private readonly isWater = new Uint8Array(LAYER);

  private readonly heightData = new Uint16Array(LAYER * 4);
  private readonly slopeData = new Uint16Array(LAYER * 4);
  private readonly mixData = new Uint8Array(LAYER * 4);
  private readonly heights = this.texture(this.heightData, THREE.HalfFloatType);
  private readonly slopes = this.texture(this.slopeData, THREE.HalfFloatType);
  private readonly mixes = this.texture(this.mixData, THREE.UnsignedByteType);

  private readonly time = { value: 0 };
  private seen = -1;
  private settled = false;

  constructor() {
    const C = TUNING.colours;
    const uniforms = {
      uHeights: { value: this.heights },
      uSlopes: { value: this.slopes },
      uMix: { value: this.mixes },
      uSpan: { value: N * CW },
      uTime: this.time,
      uOcclusion: { value: TUNING.look.occlusion },
      uClay: { value: new THREE.Color(C.clay) },
      uSand: { value: new THREE.Color(C.sand) },
      uSeed: { value: new THREE.Color(C.seed) },
      uPlant: { value: new THREE.Color(C.plant) },
      uWater: { value: new THREE.Color(C.water) },
    };
    const patch = (m: THREE.Material, normal: string, position: string, colour: string): void => {
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, uniforms);
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\n' + TOP_VERTEX_PARS)
          .replace('#include <beginnormal_vertex>', normal)
          .replace('#include <begin_vertex>', position);
        if (colour) {
          s.fragmentShader = s.fragmentShader
            .replace('#include <common>', '#include <common>\n' + TOP_FRAGMENT_PARS + NOISE)
            .replace('#include <color_fragment>', colour);
        }
      };
      m.customProgramCacheKey = () => normal + position + colour;
    };

    const geometry = discGeometry();
    const landMaterial = new THREE.MeshStandardMaterial({ roughness: 0.95 });
    patch(landMaterial, SOLID_NORMAL, SOLID_POSITION, SOLID_COLOUR);
    const land = new THREE.Mesh(geometry, landMaterial);
    const depth = new THREE.MeshDepthMaterial();
    patch(depth, SOLID_NORMAL, SOLID_POSITION, '');
    land.customDepthMaterial = depth;
    land.castShadow = land.receiveShadow = true;
    land.frustumCulled = false;

    const waterMaterial = new THREE.MeshStandardMaterial({ roughness: 0.22, transparent: true, depthWrite: false });
    patch(waterMaterial, WATER_NORMAL, WATER_POSITION, WATER_COLOUR);
    const sea = new THREE.Mesh(geometry, waterMaterial);
    sea.receiveShadow = true;
    sea.frustumCulled = false;
    sea.renderOrder = 2;
    this.group.add(land, sea);
  }

  /** A new day: the ground is flat at once, while the old colours melt away. */
  reset(): void {
    this.solid.fill(0);
    this.water.fill(-CH);
    this.surface.fill(0);
    this.seen = -1;
  }

  private texture(data: Uint16Array | Uint8Array, type: THREE.TextureDataType): THREE.DataTexture {
    const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, N, N, THREE.RGBAFormat, type);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }

  update(grid: Grid, dt: number, time: number): void {
    this.time.value = time;
    if (grid.version !== this.seen) {
      this.seen = grid.version;
      this.settled = false;
      this.measure(grid);
    }
    if (this.settled) return;

    const k = 1 - Math.exp(-dt * TUNING.look.surfaceEase);
    let worst = this.ease(this.solid, this.solidTo, k);
    worst = Math.max(worst, this.ease(this.water, this.waterTo, k));
    for (let m = 0; m < 4; m++) worst = Math.max(worst, this.ease(this.mix[m]!, this.mixTo[m]!, k));
    if (worst < 0.002) this.settled = true;
    this.upload();
  }

  private ease(a: Float32Array, to: Float32Array, k: number): number {
    let worst = 0;
    for (let c = 0; c < LAYER; c++) {
      const d = to[c]! - a[c]!;
      a[c]! += d * k;
      if (d > worst) worst = d;
      else if (-d > worst) worst = -d;
    }
    return worst;
  }

  /** Read targets from the grid. */
  private measure(grid: Grid): void {
    const { solidTo, waterTo, mixTo, isWater, tmp } = this;
    for (let c = 0; c < LAYER; c++) {
      if (!INSIDE[c]) continue;
      const p = grid.pile[c]!;
      let z = p;
      while (z > 0 && grid.cells[(z - 1) * LAYER + c] === WATER) z--;
      const t = z > 0 ? grid.cells[(z - 1) * LAYER + c]! : 0;
      isWater[c] = p > z ? 1 : 0;
      solidTo[c] = z * CH;
      waterTo[c] = p * CH;
      mixTo[0]![c] = t === SAND ? 1 : 0;
      mixTo[1]![c] = t === SEED ? 1 : 0;
      mixTo[2]![c] = t === PLANT ? 1 : 0;
      mixTo[3]![c] = isWater[c]!;
    }
    // Carry the water level a little way under the shore, so land and water
    // cross in a smooth line and not in steps.
    for (let c = 0; c < LAYER; c++) {
      if (!INSIDE[c] || isWater[c]) continue;
      let sum = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const o = c + dx + dy * N;
          if (isWater[o]) {
            sum += waterTo[o]!;
            n++;
          }
        }
      }
      tmp[c] = n ? Math.min(sum / n, solidTo[c]! - CH * 0.3) : solidTo[c]! - CH;
    }
    for (let c = 0; c < LAYER; c++) if (INSIDE[c] && !isWater[c]) waterTo[c] = tmp[c]!;

    for (let i = 0; i < TUNING.look.smoothPasses; i++) smooth(solidTo, tmp);
    smooth(waterTo, tmp);
    for (let m = 0; m < 4; m++) smooth(mixTo[m]!, tmp);
    fillRim(solidTo);
    fillRim(waterTo);
    for (let m = 0; m < 4; m++) fillRim(mixTo[m]!);
  }

  private upload(): void {
    const { solid, water, mix, wide, tmp, heightData, slopeData, mixData, surface } = this;
    boxBlur(solid, wide, tmp, 3);
    const s = 1 / (2 * CW);
    for (let c = N + 1; c < LAYER - N - 1; c++) {
      if (DIST[c]! > TUNING.grid.radius + 2) continue;
      const i = c * 4;
      const h = solid[c]!;
      const w = water[c]!;
      const depth = Math.max(0, w - h);
      surface[c] = Math.max(h, w);
      heightData[i] = half(h);
      heightData[i + 1] = half(w);
      heightData[i + 2] = half(depth);
      // Near the edge the blur sees the empty outside, so fade it out there.
      const trust = Math.min(1, Math.max(0, (TUNING.grid.radius - DIST[c]!) / 4));
      heightData[i + 3] = half(Math.min(1, Math.max(0, (wide[c]! - h) * 0.9)) * trust);
      slopeData[i] = half((solid[c - 1]! - solid[c + 1]!) * s);
      slopeData[i + 1] = half((solid[c - N]! - solid[c + N]!) * s);
      slopeData[i + 2] = half((water[c - 1]! - water[c + 1]!) * s);
      slopeData[i + 3] = half((water[c - N]! - water[c + N]!) * s);
      for (let m = 0; m < 4; m++) mixData[i + m] = mix[m]![c]! * 255;
    }
    this.heights.needsUpdate = this.slopes.needsUpdate = this.mixes.needsUpdate = true;
  }

  /** Height in metres at a place on the island, in metres from its centre. */
  heightAt(x: number, z: number): number {
    const gx = Math.floor(x / CW + N / 2);
    const gy = Math.floor(z / CW + N / 2);
    if (gx < 0 || gy < 0 || gx >= N || gy >= N) return 0;
    const c = gx + gy * N;
    return INSIDE[c] ? Math.min(this.surface[c]!, H * CH) : 0;
  }
}
