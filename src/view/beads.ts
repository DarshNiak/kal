import * as THREE from 'three';

/** Many small soft shapes in one draw call, rewritten every frame without allocating. */
export class Beads {
  readonly mesh: THREE.InstancedMesh;
  private readonly m: Float32Array;
  private readonly c: Float32Array;
  private n = 0;

  constructor(geometry: THREE.BufferGeometry, readonly max: number, material?: THREE.Material) {
    this.mesh = new THREE.InstancedMesh(geometry, material ?? new THREE.MeshLambertMaterial(), max);
    this.m = this.mesh.instanceMatrix.array as Float32Array;
    this.c = new Float32Array(max * 3);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(this.c, 3);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  begin(): void {
    this.n = 0;
  }

  get full(): boolean {
    return this.n >= this.max;
  }

  /** Scale (sx, sy, sz), then turn by `spin` around the upright axis, then move to (x, y, z). */
  push(x: number, y: number, z: number, sx: number, sy: number, sz: number, colour: THREE.Color, tint = 1, spin = 0): void {
    if (this.n >= this.max) return;
    const { m, c } = this;
    const i = this.n * 16;
    const cos = Math.cos(spin);
    const sin = Math.sin(spin);
    m[i] = cos * sx;
    m[i + 1] = 0;
    m[i + 2] = -sin * sx;
    m[i + 3] = 0;
    m[i + 4] = 0;
    m[i + 5] = sy;
    m[i + 6] = 0;
    m[i + 7] = 0;
    m[i + 8] = sin * sz;
    m[i + 9] = 0;
    m[i + 10] = cos * sz;
    m[i + 11] = 0;
    m[i + 12] = x;
    m[i + 13] = y;
    m[i + 14] = z;
    m[i + 15] = 1;
    const j = this.n * 3;
    c[j] = colour.r * tint;
    c[j + 1] = colour.g * tint;
    c[j + 2] = colour.b * tint;
    this.n++;
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

/** A sphere of only 20 faces, with round shading. */
export function roundPebble(detail: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  g.setAttribute('normal', g.getAttribute('position').clone());
  g.deleteAttribute('uv');
  return g;
}
