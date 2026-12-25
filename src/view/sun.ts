import * as THREE from 'three';
import type { PressFrame } from '../game/timeline';
import { TUNING } from '../tuning';

const U = TUNING.sun;

/** The sun hangs on the line straight above the island, so the cord can bring it down on top. */
export class SunView {
  readonly group = new THREE.Group();
  private readonly ball: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly halo: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly day = new THREE.Color(TUNING.colours.sun);
  private readonly dusk = new THREE.Color(TUNING.colours.sunDusk);

  constructor() {
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshBasicMaterial({ transparent: true }));
    this.ball.material.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBall; varying vec3 vFacing;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBall = position; vFacing = normalize(normalMatrix * normal);');
      // Pale and bright in the middle, warm at the rim, as a ball and as a disc.
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBall; varying vec3 vFacing;')
        .replace(
          '#include <color_fragment>',
          `float rim = 1.0 - max(0.0, normalize(vFacing + vec3(0.25, -0.35, 0.0)).z);
          rim = max(rim, 0.8 * dot(vBall.xz, vBall.xz) * step(0.0, vBall.y));
          diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(1.0, 0.9, 0.62), 0.55), diffuseColor.rgb * vec3(1.0, 0.72, 0.5), smoothstep(0.05, 0.95, rim));`,
        );
    };
    this.ball.renderOrder = 4;
    this.halo = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uColour: { value: new THREE.Color() }, uLevel: { value: 1 } },
        vertexShader: 'varying vec2 v; void main() { v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'varying vec2 v; uniform vec3 uColour; uniform float uLevel; void main() { float a = max(0.0, 1.0 - length(v)); gl_FragColor = vec4(uColour, a * a * uLevel); }',
      }),
    );
    this.halo.renderOrder = 3;
    this.group.add(this.halo, this.ball);
  }

  /**
   * `high` is the resting height and `size` the resting radius, in metres; `ground` is where a
   * dropping sun lands; `rise` goes 0 to 1 as the sun comes up on a new day.
   */
  update(high: number, size: number, pull: number, ground: number, rise: number, f: PressFrame | null, camera: THREE.Camera): void {
    const drop = f ? f.sunDrop : 0;
    const hover = high + (U.hoverAt - high) * pull;
    const y = hover + (ground + U.discHeight * 0.5 - hover) * drop;
    const r = size * (1 + (U.pulledScale - 1) * pull) * rise;
    const wide = r + (U.discRadius - r) * drop;
    this.ball.position.y = this.halo.position.y = y;
    this.ball.scale.set(wide, r + (U.discHeight - r) * drop, wide);
    this.ball.material.color.lerpColors(this.day, this.dusk, pull * 0.8);
    // See-through once it is a disc, so everything can be seen going flat under it.
    this.ball.material.opacity = (1 - (1 - U.discOpacity) * drop) * (1 - (f ? f.sunFade : 0));
    this.ball.visible = rise > 0.01 && this.ball.material.opacity > 0.01;
    this.halo.visible = this.ball.visible && drop < 0.9;
    this.halo.quaternion.copy(camera.quaternion);
    this.halo.scale.setScalar(r * 2.7);
    this.halo.material.uniforms.uColour!.value.copy(this.ball.material.color);
    this.halo.material.uniforms.uLevel!.value = 0.55 * (1 - drop);
  }
}
