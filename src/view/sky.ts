import * as THREE from 'three';
import { NOISE } from '../shaders/common';
import { TUNING } from '../tuning';

/** A vertical gradient over slow clouds. One palette for now; all eight arrive in M6. */
export class SkyView {
  readonly mesh: THREE.Mesh;
  private readonly uniforms = {
    uTop: { value: new THREE.Color(TUNING.colours.skyTop) },
    uMiddle: { value: new THREE.Color(TUNING.colours.skyMiddle) },
    uBottom: { value: new THREE.Color(TUNING.colours.skyBottom) },
    uTime: { value: 0 },
    uAspect: { value: 1 },
  };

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
            c = mix(c, mix(uBottom, vec3(1.0), 0.35), cloud * mix(0.75, 0.28, y));
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
  }

  update(time: number, aspect: number): void {
    this.uniforms.uTime.value = time;
    this.uniforms.uAspect.value = aspect;
  }
}
