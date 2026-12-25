import * as THREE from 'three';
import type { Game } from './game/loop';
import type { Material } from './sim/grid';
import { N } from './sim/grid';
import { TUNING } from './tuning';
import type { CameraRig } from './view/camera';
import type { JarView } from './view/jars';
import type { TopView } from './view/top';

const I = TUNING.input;
const CW = TUNING.grid.cellWidth;
const R = TUNING.grid.radius * CW;

/** One finger or the mouse: pour on the island, turn it from the sky. */
export class Input {
  /** Where the pour would land, in metres on the turning island. */
  readonly spot = new THREE.Vector3();
  pouring = false;
  /** The player has poured at least once. */
  hasPoured = false;
  /** The hint's finger, in CSS px, while it is pouring. */
  readonly ghost = { on: false, x: 0, y: 0 };
  /** Island turn in radians. */
  turn = 0;

  private pointer = -1;
  private mode: 'none' | 'pour' | 'turn' = 'none';
  private px = 0;
  private py = 0;
  private offset = 0;
  private lastX = 0;
  private dragged = 0;
  private spin = 0;
  private keyA = false;
  private keyD = false;

  private readonly ray = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly p = new THREE.Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly rig: CameraRig,
    private readonly top: TopView,
    private readonly jars: JarView,
    private readonly game: Game,
  ) {
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.moveTo(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e));
    window.addEventListener('pointerdown', () => game.skip(), true); // before anything else sees the tap
    window.addEventListener('blur', () => this.release());
    window.addEventListener('keydown', (e) => this.key(e, true));
    window.addEventListener('keyup', (e) => this.key(e, false));
    for (const type of ['contextmenu', 'selectstart', 'gesturestart', 'dragstart']) {
      document.addEventListener(type, (e) => e.preventDefault());
    }
    document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  }

  get busy(): boolean {
    return this.mode !== 'none' || this.keyA || this.keyD;
  }

  private down(e: PointerEvent): void {
    if (this.pointer !== -1 || e.button !== 0 || this.game.pressing) return;
    this.pointer = e.pointerId;
    this.canvas.setPointerCapture(e.pointerId);
    this.offset = e.pointerType === 'mouse' ? 0 : I.pourOffsetPx;
    this.px = this.lastX = e.clientX;
    this.py = e.clientY;
    this.dragged = 0;
    this.spin = 0;
    const onIsland = this.aim(0) <= R + I.islandGrabMargin || this.aim(this.offset) <= R + I.islandGrabMargin;
    this.mode = onIsland ? 'pour' : 'turn';
    if (onIsland) this.hasPoured = true;
  }

  private moveTo(e: PointerEvent): void {
    if (e.pointerId !== this.pointer) return;
    if (this.mode === 'turn') this.dragged += e.clientX - this.lastX;
    this.lastX = this.px = e.clientX;
    this.py = e.clientY;
  }

  private up(e: PointerEvent): void {
    if (e.pointerId === this.pointer) this.release();
  }

  release(): void {
    this.pointer = -1;
    this.mode = 'none';
    this.pouring = false;
    this.keyA = this.keyD = false;
  }

  private key(e: KeyboardEvent, on: boolean): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyA') this.keyA = on;
    else if (e.code === 'KeyD') this.keyD = on;
    else if (on && /^(Digit|Numpad)[123]$/.test(e.code)) this.jars.select(Number(e.code.slice(-1)) as Material);
  }

  /** Point `spot` at the ground `up` px above the pointer. Returns the distance from the centre. */
  private aim(up: number): number {
    this.ndc.set((this.px / window.innerWidth) * 2 - 1, 1 - ((this.py - up) / window.innerHeight) * 2);
    this.ray.setFromCamera(this.ndc, this.rig.camera);
    const { origin: o, direction: d } = this.ray.ray;
    const cos = Math.cos(this.turn);
    const sin = Math.sin(this.turn);
    // Walk down the ray from the highest possible pile to the ground.
    for (let y = TUNING.grid.height * TUNING.grid.cellHeight; ; y -= 0.2) {
      const t = (Math.max(0, y) - o.y) / d.y;
      const wx = o.x + d.x * t;
      const wz = o.z + d.z * t;
      this.p.set(wx * cos - wz * sin, Math.max(0, y), wx * sin + wz * cos);
      if (y <= 0 || this.top.heightAt(this.p.x, this.p.z) >= y) break;
    }
    return Math.hypot(this.p.x, this.p.z);
  }

  update(dt: number): void {
    const { day } = this.game;
    if (this.game.pressing) {
      this.spin = this.dragged = 0;
      return;
    }
    const keys = Number(this.keyA) - Number(this.keyD);
    const rad = Math.PI / 180;
    if (this.mode === 'turn') {
      const by = this.dragged / this.rig.islandPx;
      this.dragged = 0;
      this.turn += by;
      if (dt > 0) this.spin += (by / dt - this.spin) * Math.min(1, dt * 18);
    } else if (keys) {
      this.spin = 0;
      this.turn += keys * I.keyTurn * rad * dt;
    } else if (this.mode === 'none') {
      this.spin *= Math.exp(-dt * I.turnGlide);
      this.turn += (this.spin + I.idleTurn * rad) * dt;
    }

    const ghost = this.ghost.on && this.mode === 'none';
    if (ghost) {
      this.px = this.ghost.x;
      this.py = this.ghost.y;
      this.offset = I.pourOffsetPx;
    }
    this.pouring = ghost || this.mode === 'pour';
    if (!this.pouring) {
      day.stopPour();
      return;
    }
    const d = this.aim(this.offset);
    const k = d > R - CW ? (R - CW) / d : 1; // past the edge: pour on the edge
    this.spot.set(this.p.x * k, this.top.heightAt(this.p.x * k, this.p.z * k), this.p.z * k);
    day.pourAt(this.jars.selected, this.spot.x / CW + N / 2 - 0.5, this.spot.z / CW + N / 2 - 0.5);
  }
}
