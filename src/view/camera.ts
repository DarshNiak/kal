import * as THREE from 'three';
import { TUNING } from '../tuning';

const C = TUNING.camera;
const RAD = Math.PI / 180;
const TAN = Math.tan((C.fov * RAD) / 2);

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(C.fov, 1, 40, 400);
  /** Island radius on screen, in CSS px. */
  islandPx = 1;
  /** Where the sun rests, and its radius, in metres. */
  sunHigh = 40;
  sunSize = 3;
  private distance = 100;

  resize(w: number, h: number, safeTop: number): void {
    const width = Math.min(C.islandWidth * w, C.maxIslandHeight * h);
    this.islandPx = width / 2;
    const radius = TUNING.grid.radius * TUNING.grid.cellWidth + 1; // to the outside of the clay lip
    this.distance = (radius * h) / (width * TAN);
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, 0, (0.5 - C.islandCentre) * h, w, h);
    this.pose(0, 0, 0, 0);

    // Find the height on the island's axis that shows up at the sun's place on screen.
    const up = Math.atan(((C.islandCentre * h - safeTop - TUNING.sun.topPx) / (h / 2)) * TAN);
    const cam = this.camera.position;
    this.sunHigh = cam.y - cam.z * Math.tan(C.pitch * RAD - up);
    const depth = Math.hypot(cam.z, cam.y - this.sunHigh) * Math.cos(up);
    this.sunSize = (TUNING.sun.sizePx / h) * depth * TAN;
  }

  /** From above (0, 0) to the side (1, 0) to backed off (1, 1), plus shake in metres. */
  pose(swing: number, pride: number, shakeX: number, shakeY: number): void {
    const cam = this.camera;
    const mix = (a: number, b: number, c: number): number => {
      const s = a + (b - a) * swing;
      return s + (c - s) * pride;
    };
    const pitch = mix(C.pitch, C.sidePitch, C.sidePitch) * RAD;
    const d = this.distance * mix(1, C.sideZoom, C.prideZoom);
    const y = mix(0, C.sideTarget, C.prideTarget);
    cam.near = d * 0.35;
    cam.far = d * 2;
    cam.position.set(0, y + Math.sin(pitch) * d, Math.cos(pitch) * d);
    cam.lookAt(0, y, 0);
    cam.position.x += shakeX;
    cam.position.y += shakeY;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
}
