import * as THREE from 'three';
import { NOISE } from '../shaders/common';
import { TUNING } from '../tuning';

const C = TUNING.colours;

/** A vertical gradient over slow clouds, in the colours of the day. */
export class SkyView {
  readonly mesh: THREE.Mesh;
  /** Shared with the tower, which fades into the same colour. */
  readonly bottom = { value: new THREE.Color() };
  private readonly uniforms = {
    uTop: { value: new THREE.Color() },
    uMiddle: { value: new THREE.Color() },
    uBottom: this.bottom,
    uTime: { value: 0 },
    uAspect: { value: 1 },
  };
  private readonly from = [0, 1, 2].map(() => new THREE.Color());
  private readonly to = [0, 1, 2].map(() => new THREE.Color());
  private readonly before = [0, 1, 2].map(() => new THREE.Color());

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
        fragmentShader: `
          varying vec2 vUv;
          uniform vec3 uTop, uMiddle, uBottom;
          uniform float uTime, uAspect;
          ${NOISE}
          void main() {
            float y = vUv.y;
            vec3 c = mix(uBottom, uMiddle, smoothstep(0.0, 0.5, y));
            c = mix(c, uTop, smoothstep(0.4, 1.0, y));
            vec2 p = vec2(vUv.x * uAspect * 4.0, y * 9.0);
            float n = vnoise(p + vec2(uTime * 0.03, 0.0)) * 0.6 + vnoise(p * 2.1 + vec2(uTime * 0.05, 4.0)) * 0.4;
            // Paper-like clouds: soft edge, thicker towards the bottom.
            float cloud = smoothstep(0.52, 0.62, n + 0.22 * (1.0 - y) - 0.06);
            c = mix(c, mix(uBottom, vec3(dot(uBottom, vec3(0.34))), 0.35), cloud * mix(0.75, 0.28, y));
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
  }

  /** Colours for a new day. Last night's sunset stays until `update` lets go of it. */
  setDay(sky: number): void {
    const c = C.skies[sky]!;
    for (let i = 0; i < 3; i++) {
      this.before[i]!.copy(this.to[i]!);
      this.from[i]!.set(c[i]!);
      this.to[i]!.set(c[i + 3]!);
    }
  }

  /** `dusk` 0 is day, 1 is sunset; `old` 1 is still last night's sunset. `light` dims everything. */
  update(time: number, aspect: number, dusk: number, old: number, light: number): void {
    const u = this.uniforms;
    u.uTime.value = time;
    u.uAspect.value = aspect;
    this.blend(u.uTop.value, 0, dusk, old, light);
    this.blend(u.uMiddle.value, 1, dusk, old, light);
    this.blend(u.uBottom.value, 2, dusk, old, light);
  }

  private readonly evening = new THREE.Color();
  private blend(out: THREE.Color, i: number, dusk: number, old: number, light: number): void {
    this.evening.lerpColors(this.to[i]!, this.before[i]!, old);
    out.lerpColors(this.from[i]!, this.evening, dusk).multiplyScalar(light);
  }
}
