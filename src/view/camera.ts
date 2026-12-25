import * as THREE from 'three';
import { TUNING } from '../tuning';

const C = TUNING.camera;

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(C.fov, 1, 40, 400);
  /** Island radius on screen, in CSS px. */
  islandPx = 1;

  resize(w: number, h: number): void {
    const cam = this.camera;
    const width = Math.min(C.islandWidth * w, C.maxIslandHeight * h);
    this.islandPx = width / 2;
    const radius = TUNING.grid.radius * TUNING.grid.cellWidth + 1; // to the outside of the clay lip
    const tan = Math.tan((C.fov * Math.PI) / 360);
    const distance = (radius * h) / (width * tan);
    const pitch = (C.pitch * Math.PI) / 180;
    cam.aspect = w / h;
    cam.near = distance * 0.4;
    cam.far = distance * 1.8;
    cam.position.set(0, Math.sin(pitch) * distance, Math.cos(pitch) * distance);
    cam.lookAt(0, 0, 0);
    cam.setViewOffset(w, h, 0, (0.5 - C.islandCentre) * h, w, h);
  }
}
