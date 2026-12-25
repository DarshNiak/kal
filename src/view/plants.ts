import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { INSIDE, LAYER, N, PLANT, type Grid } from '../sim/grid';
import { TUNING } from '../tuning';
import { Beads, roundPebble } from './beads';
import { toMetres } from './particles';

const L = TUNING.look;

function part(g: THREE.BufferGeometry, colour: number, scale: [number, number, number], at: [number, number, number], tilt = 0): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  out.scale(...scale);
  if (tilt) out.rotateZ(tilt);
  out.translate(...at);
  const c = new THREE.Color(colour);
  const n = out.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return out;
}

const stem = (): THREE.BufferGeometry => new THREE.CylinderGeometry(0.7, 1, 1, 4, 1, true);
const lump = (): THREE.BufferGeometry => roundPebble(0);

/** Three simple clay shapes, about 1 m high: sprout, bush, bud. */
const SHAPES = [
  [
    part(stem(), 0x5f8a45, [0.06, 0.55, 0.06], [0, 0.27, 0]),
    part(lump(), 0x86b85a, [0.32, 0.1, 0.17], [0.27, 0.62, 0], 0.5),
    part(lump(), 0x76a94f, [0.32, 0.1, 0.17], [-0.27, 0.62, 0], -0.5),
  ],
  [
    part(lump(), 0x5f9148, [0.38, 0.36, 0.38], [0.12, 0.28, 0.08]),
    part(lump(), 0x74a553, [0.3, 0.3, 0.3], [-0.2, 0.24, -0.06]),
    part(lump(), 0x8cbb62, [0.24, 0.24, 0.24], [0, 0.55, -0.05]),
  ],
  [
    part(stem(), 0x5f8a45, [0.055, 0.75, 0.055], [0, 0.37, 0]),
    part(lump(), 0xe58b74, [0.2, 0.27, 0.2], [0, 0.88, 0]),
    part(lump(), 0x76a94f, [0.26, 0.08, 0.14], [0.2, 0.3, 0], 0.6),
  ],
];

export class PlantView {
  readonly group = new THREE.Group();
  private readonly shapes: Beads[];
  private readonly born = new Float32Array(LAYER).fill(-1);
  private readonly white = new THREE.Color(1, 1, 1);

  constructor() {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.shapes = SHAPES.map((parts) => new Beads(mergeGeometries(parts), L.maxPlants, material));
    for (const s of this.shapes) {
      s.mesh.castShadow = s.mesh.receiveShadow = true;
      this.group.add(s.mesh);
    }
  }

  reset(): void {
    this.born.fill(-1);
  }

  update(grid: Grid, time: number, heightAt: (x: number, z: number) => number, squash: number): void {
    for (const s of this.shapes) s.begin();
    let shown = 0;
    for (let c = 0; c < LAYER; c++) {
      if (!INSIDE[c]) continue;
      const p = grid.pile[c]!;
      if (p === 0 || grid.cells[(p - 1) * LAYER + c] !== PLANT) {
        this.born[c] = -1;
        continue;
      }
      const h = Math.abs(Math.sin(c * 127.1) * 43758.5453) % 1;
      if (h > L.plantShare || shown >= L.maxPlants) continue;
      shown++;
      if (this.born[c]! < 0) this.born[c] = time + h * 0.35;
      const t = time - this.born[c]!;
      if (t <= 0) continue;
      const pop = 1 - Math.exp(-L.popDamping * t) * Math.cos(L.popSpeed * t);
      const h2 = (h * 131.7) % 1;
      const size = 0.95 + 0.6 * h2;
      const x = toMetres(c % N) + (h2 - 0.5) * 0.4;
      const z = toMetres(Math.floor(c / N)) + (((h * 57.3) % 1) - 0.5) * 0.4;
      const sway = 1 + 0.03 * Math.sin(time * 2 + h * 40);
      const wide = size * Math.min(1, t * 6) * (2 - pop) * sway * (1 + 0.9 * squash); // pressed plants spread out
      this.shapes[Math.floor(h2 * 2.999)]!.push(x, heightAt(x, z) - 0.05, z, wide, size * pop, wide, this.white, 0.9 + 0.2 * h2, h * 60);
    }
    for (const s of this.shapes) s.end();
  }
}
