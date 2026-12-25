import * as THREE from 'three';
import { NOISE } from '../shaders/common';
import { Rng } from '../sim/rng';
import { TUNING } from '../tuning';

const R = TUNING.grid.radius * TUNING.grid.cellWidth;
const L = TUNING.look;

function lathe(points: [number, number][]): THREE.LatheGeometry {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 96);
}

function clay(fade: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: TUNING.colours.clay, roughness: 0.95, vertexColors: fade });
  m.onBeforeCompile = (s) => {
    s.uniforms.uCloud = { value: new THREE.Color(TUNING.colours.skyBottom) };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;\nuniform vec3 uCloud;\n' + NOISE)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 wrap = vec2(atan(vAt.z, vAt.x) * 15.0, vAt.y);
        diffuseColor.rgb *= 0.95 + 0.08 * vnoise(wrap * 0.8);
        diffuseColor.rgb *= 1.0 - 0.08 * smoothstep(0.93, 0.99, hash21(floor(wrap * 7.0)));`,
      )
      .replace(
        '#include <opaque_fragment>',
        fade
          ? `outgoingLight = mix(outgoingLight, uCloud, smoothstep(6.0, ${(L.towerLayers * L.layerThickness).toFixed(1)}, -vAt.y));
             #include <opaque_fragment>`
          : '#include <opaque_fragment>',
      );
  };
  m.customProgramCacheKey = () => `clay${fade}`;
  return m;
}

/**
 * The clay bed with its raised lip, and the tower under it.
 * M3 stand-in: plain clay cushions. The patterned stripes arrive in M4 and M5.
 */
export class TowerView {
  readonly group = new THREE.Group();
  readonly bed: THREE.Mesh;

  constructor() {
    const T = L.bedThickness;
    const lip = TUNING.grid.lip * TUNING.grid.cellHeight;
    // Origin at the bottom of the bed, so it can puff up from there.
    this.bed = new THREE.Mesh(
      lathe([
        [R - 1.2, 0],
        [R + 0.4, 0.05],
        [R + 0.95, 0.6],
        [R + 1.1, T * 0.5],
        [R + 1.02, T - 0.25],
        [R + 0.9, T + lip * 0.55],
        [R + 0.6, T + lip * 0.95],
        [R + 0.32, T + lip],
        [R + 0.05, T + lip * 0.8],
        [R - 0.08, T + lip * 0.35],
        [R - 0.25, T - 0.05],
      ]),
      clay(false),
    );
    this.bed.castShadow = this.bed.receiveShadow = true;

    const d = L.layerThickness;
    const profile: [number, number][] = [];
    const tones: number[] = [];
    const rng = new Rng(12);
    for (let i = L.towerLayers - 1; i >= 0; i--) {
      const y = -(i + 1) * d;
      const tone = rng.range(0.86, 1.04);
      for (const [inset, up] of [[0.35, 0], [0.1, 0.12], [0, 0.4], [-0.06, 1], [0, 1.6], [0.1, 1.88], [0.35, 2]] as const) {
        profile.push([R + 0.3 - inset, y + (up * d) / 2]);
        tones.push(inset > 0.3 ? tone * 0.72 : tone); // fake shade in the seam
      }
    }
    const g = lathe(profile);
    const n = g.getAttribute('position').count;
    const colour = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colour.fill(tones[i % tones.length]!, i * 3, i * 3 + 3);
    g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    const tower = new THREE.Mesh(g, clay(true));
    tower.position.y = -T;
    tower.receiveShadow = true;
    this.bed.position.y = -T;
    this.group.add(this.bed, tower);
  }
}
