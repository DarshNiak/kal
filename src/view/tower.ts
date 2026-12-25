import * as THREE from 'three';
import type { PressFrame } from '../game/timeline';
import { BLOOM_FRAGMENT, BLOOM_VERTEX, LAYER_DATA, RELIEF, STRIPE } from '../shaders/tower';
import type { Pressed } from '../sim/press';
import { TUNING } from '../tuning';
import type { SkyView } from './sky';

const R = TUNING.grid.radius * TUNING.grid.cellWidth;
const L = TUNING.look;
const S = TUNING.slam;
const T = L.bedThickness;
const D = L.layerThickness;
const LIP = TUNING.grid.lip * TUNING.grid.cellHeight;
const WEDGES = TUNING.press.wedges;

/** Outline of one finished layer: radius, height. */
const CUSHION: [number, number][] = [
  [R - 0.05, 0],
  [R + 0.2, 0.12],
  [R + 0.3, 0.4],
  [R + 0.36, 1],
  [R + 0.3, 1.6],
  [R + 0.2, 1.88],
  [R - 0.05, 2],
];

/** The soft clay bed, and the same number of points for its pressed shape. */
const BED: [number, number][] = [
  [R - 1.2, 0],
  [R + 0.4, 0.05],
  [R + 0.95, 0.6],
  [R + 1.1, T * 0.5],
  [R + 1.02, T - 0.25],
  [R + 0.9, T + LIP * 0.55],
  [R + 0.6, T + LIP * 0.95],
  [R + 0.32, T + LIP],
  [R + 0.05, T + LIP * 0.8],
  [R - 0.08, T + LIP * 0.35],
  [R - 0.25, T - 0.05],
];
const PRESSED: [number, number][] = [
  [R - 1.2, 0],
  ...CUSHION.map(([r, y]): [number, number] => [r, (y / D) * T]),
  [R - 0.1, T - 0.02],
  [R - 0.2, T - 0.03],
  [R - 0.3, T - 0.04],
];

function lathe(points: [number, number][]): THREE.LatheGeometry {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 96);
}

/** The clay bed being played on and pressed, and the tower of finished layers under it. */
export class TowerView {
  readonly group = new THREE.Group();
  readonly bed: THREE.Mesh;
  private readonly data = new Uint8Array(WEDGES * L.maxLayers * 4);
  private readonly texture: THREE.DataTexture;
  private readonly bloom: THREE.Mesh;
  private count = 0;
  private readonly u;

  constructor(sky: SkyView) {
    this.texture = new THREE.DataTexture(this.data, WEDGES, L.maxLayers, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.u = {
      uLayers: { value: this.texture },
      uRows: { value: L.maxLayers },
      uResults: { value: TUNING.colours.results.map((c) => new THREE.Color(c)) },
      uAgate: { value: TUNING.colours.agate.map((c) => new THREE.Color(c)) },
      uCloud: sky.bottom,
      uCount: { value: 0 },
      uReveal: { value: 0 },
      uShine: { value: -1 },
      uFront: { value: 0 },
      uSquash: { value: 0 },
    };

    const bedShape = lathe(BED);
    const flat = lathe(PRESSED);
    bedShape.morphAttributes.position = [flat.getAttribute('position') as THREE.BufferAttribute];
    bedShape.morphAttributes.normal = [flat.getAttribute('normal') as THREE.BufferAttribute];
    this.bed = new THREE.Mesh(bedShape, this.clay(true));
    this.bed.castShadow = this.bed.receiveShadow = true;
    this.bed.frustumCulled = false;

    // A fixed window of layers under the bed. Slot 0 is the newest; older ones only change rows.
    const profile: [number, number][] = [];
    for (let i = L.towerLayers - 1; i >= 0; i--) for (const [r, y] of CUSHION) profile.push([r, y - (i + 1) * D]);
    const tower = new THREE.Mesh(lathe(profile), this.clay(false));
    tower.receiveShadow = true;
    tower.frustumCulled = false;
    tower.renderOrder = 1; // it melts into the sky, so it comes after everything solid
    this.bloom = this.makeBloom();
    this.group.add(this.bed, tower, this.bloom);
  }

  private makeBloom(): THREE.Mesh {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const n = S.bloomSprites;
    g.setAttribute('aAngle', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * Math.PI * 2 - Math.PI), 1));
    g.instanceCount = n;
    const mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: BLOOM_VERTEX,
        fragmentShader: BLOOM_FRAGMENT,
        uniforms: {
          ...this.u,
          uSweep: { value: S.sweep },
          uRadius: { value: R + 0.9 },
          uSize: { value: S.bloomSize },
          uLevel: { value: S.bloomLevel },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    mesh.position.y = D / 2;
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    return mesh;
  }

  private clay(bed: boolean): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ color: TUNING.colours.clay, roughness: 0.9, transparent: !bed });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      const thick = (bed ? T : D).toFixed(2);
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vAt;
          uniform float uCount;
          ${bed ? 'uniform float uSquash;' : ''}
          ${LAYER_DATA}`,
        )
        .replace(
          '#include <morphtarget_vertex>',
          `#include <morphtarget_vertex>
          vAt = transformed;
          {
            float slot = ${bed ? '-1.0' : `clamp(floor(-vAt.y / ${thick}), 0.0, ${(L.towerLayers - 1).toFixed(1)})`};
            float h = vAt.y / ${thick} + ${bed ? '0.0' : 'slot + 1.0'};
            float out_ = lump(max(0.0, uCount - 1.0 - slot), atan(vAt.z, vAt.x), h) * ${L.edgeBulge.toFixed(3)} ${bed ? '* uSquash' : ''};
            transformed.xz *= 1.0 + out_ / max(1.0, length(vAt.xz));
          }`,
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vAt;
          uniform vec3 uCloud;
          uniform float uCount, uReveal, uShine, uFront;
          ${LAYER_DATA}${STRIPE}`,
        )
        .replace(
          '#include <color_fragment>',
          `float angle = atan(vAt.z, vAt.x);
          vec3 facingN = normalize(vNormal);
          float facing = clamp(dot(facingN, normalize(vViewPosition)), 0.0, 1.0);
          float glow = 0.0, relief = 0.0, gloss = 0.0;
          vec3 hot = vec3(0.0);
          ${
            bed
              ? `float h = clamp(vAt.y / ${thick}, 0.0, 1.0);
          diffuseColor.rgb = clayLook(diffuseColor.rgb, vec2((angle / 6.2831853 + 0.5) * AROUND, vAt.y)).c;
          // The light enters at the front and runs round both sides to the back.
          float away = abs(mod(angle - uFront + 9.42477796, 6.2831853) - 3.14159265) / 3.14159265;
          float lit = (uReveal - away * ${S.sweep.toFixed(3)}) / ${(1 - S.sweep).toFixed(3)};
          if (lit > 0.0) {
            Look k = stripe(uCount, angle, h, facing, facingN.x);
            float cool = clamp(lit, 0.0, 1.0);
            float on = smoothstep(0.0, 0.06, lit);
            diffuseColor.rgb = mix(diffuseColor.rgb, k.c, on);
            gloss = k.gloss * on;
            relief = k.relief * on;
            glow = on * mix(${S.glowPeak.toFixed(2)}, ${S.glowNewest.toFixed(2)}, smoothstep(0.05, 1.0, cool));
            hot = mix(vec3(1.0, 0.86, 0.6), k.c, smoothstep(0.05, 0.7, cool)) * glow * (1.0 + k.light);
            hot += k.c * k.light * 0.35 * on;
          }`
              : `float slot = clamp(floor(-vAt.y / ${thick}), 0.0, ${(L.towerLayers - 1).toFixed(1)});
          float h = clamp(vAt.y / ${thick} + slot + 1.0, 0.0, 1.0);
          Look k = stripe(max(0.0, uCount - 1.0 - slot), angle, h, facing, facingN.x);
          diffuseColor.rgb = k.c;
          gloss = k.gloss;
          relief = k.relief;
          glow = slot < 0.5 ? ${S.glowNewest.toFixed(2)} : ${S.glowOld.toFixed(2)};
          hot = k.c * (glow * (1.0 + k.light) + k.light * (slot < 0.5 ? 0.35 : 0.18));`
          }
          float seam = smoothstep(0.0, 0.09, h) * smoothstep(1.0, 0.91, h);
          float shut = ${bed ? 'mix(1.0, 0.62 + 0.38 * seam, step(0.001, uReveal))' : '0.62 + 0.38 * seam'};
          diffuseColor.rgb *= shut;
          hot *= shut;
          // One soft shine runs down the tower.
          float depth = ${bed ? `(1.0 - h) * ${D.toFixed(1)}` : `${D.toFixed(1)} - vAt.y`};
          hot += vec3(1.0, 0.9, 0.7) * (0.35 + 0.3 * gloss) * exp(-pow((depth - uShine) / 1.3, 2.0));`,
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.32, gloss);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${RELIEF}`)
        .replace(
          '#include <opaque_fragment>',
          `outgoingLight += hot;
          ${
            bed
              ? ''
              : `float gone = smoothstep(9.0, ${(L.towerLayers * D - 1).toFixed(1)}, -vAt.y);
          outgoingLight = mix(outgoingLight, uCloud, gone);
          diffuseColor.a = 1.0 - gone * gone;`
          }
          #include <opaque_fragment>`,
        );
    };
    m.customProgramCacheKey = () => `tower${bed}`;
    return m;
  }

  private write(row: number, p: Pressed): void {
    // The oldest row is recycled if someone ever presses more than maxLayers times.
    const at = (row % L.maxLayers) * WEDGES * 4;
    for (let w = 0; w < WEDGES; w++) {
      this.data[at + w * 4] = p.results[w]!;
      this.data[at + w * 4 + 1] = p.layer.wedges[w * 4 + 3]!;
      this.data[at + w * 4 + 2] = p.layer.seed & 255;
      this.data[at + w * 4 + 3] = 255;
    }
    this.texture.needsUpdate = true;
  }

  /** Put the layer being pressed in the next row; the clay bed shows it. */
  preview(p: Pressed): void {
    this.write(this.count, p);
  }

  /** The pressed layer joins the tower. */
  add(p: Pressed): void {
    this.write(this.count, p);
    this.count++;
    this.u.uCount.value = this.count;
  }

  /** `height` is the bed's thickness, `lift` how far the tower still has to sink for the new day. */
  update(height: number, squash: number, wide: number, lift: number, turn: number, f: PressFrame | null): void {
    this.group.position.y = -T + lift;
    this.bed.scale.set(wide, Math.max(0.01, height / T), wide);
    this.bed.morphTargetInfluences![0] = squash;
    this.u.uSquash.value = squash;
    this.bloom.visible = !!f && f.reveal > 0 && f.reveal < 1;
    this.u.uReveal.value = f ? f.reveal : 0;
    this.u.uShine.value = f && f.shine > 0 ? -3 + f.shine * (L.towerLayers * D + 3) : -99;
    this.u.uFront.value = Math.atan2(Math.cos(turn), -Math.sin(turn)); // towards the camera
  }
}
