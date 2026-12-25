import type { Game } from '../game/loop';
import { cordProgress } from '../game/loop';
import { TUNING } from '../tuning';

const C = TUNING.cord;

/** The rope at the right edge that brings the sun down. */
export class CordView {
  private readonly handle: HTMLElement;
  private readonly rope: HTMLElement;
  /** Sideways swing in px, for the hint. */
  wiggle = 0;
  private pointer = -1;
  private startY = 0;
  private space = false;
  private hold = 0;
  private shown = 0;

  constructor(root: HTMLElement, private readonly game: Game) {
    this.handle = root.querySelector('#handle')!;
    this.rope = root.querySelector('#rope')!;
    const h = this.handle;
    h.addEventListener('pointerdown', (e) => {
      if (this.pointer !== -1 || this.space || e.button !== 0 || game.pressing) return;
      this.pointer = e.pointerId;
      this.startY = e.clientY;
      h.setPointerCapture(e.pointerId);
      game.setPull(0);
    });
    h.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.pointer) return;
      game.setPull(cordProgress((e.clientY - this.startY) / (window.innerHeight * C.travel)));
    });
    h.addEventListener('pointerup', (e) => {
      if (e.pointerId !== this.pointer) return;
      this.pointer = -1;
      game.releasePull();
    });
    h.addEventListener('pointercancel', (e) => {
      if (e.pointerId === this.pointer) this.cancel();
    });
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Space') return;
      e.preventDefault();
      if (e.repeat) return;
      if (game.pressing) game.skip();
      else if (this.pointer === -1) {
        this.space = true;
        this.hold = 0;
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code !== 'Space') return;
      e.preventDefault();
      if (!this.space) return;
      this.space = false;
      game.releasePull();
    });
    window.addEventListener('blur', () => this.cancel());
  }

  get busy(): boolean {
    return this.pointer !== -1 || this.space;
  }

  /** Where the middle of the handle is on screen for a given pull. */
  place(pull: number): { x: number; y: number } {
    const box = this.handle.parentElement!.getBoundingClientRect();
    this.at.x = box.left + 32;
    this.at.y = window.innerHeight * (C.startHeight + pull * C.travel);
    return this.at;
  }
  private readonly at = { x: 0, y: 0 };

  cancel(): void {
    this.pointer = -1;
    this.space = false;
    this.game.cancelPull();
  }

  update(dt: number): void {
    const { game } = this;
    if (this.space) {
      this.hold += dt / C.holdSeconds;
      game.setPull(this.hold);
    }
    // During the Press the light stays low, but the handle flies back up.
    const want = game.pressing ? 0 : game.pull;
    this.shown = game.pressing ? this.shown * Math.exp(-dt * 14) : want;
    const y = window.innerHeight * (C.startHeight + this.shown * C.travel);
    this.handle.style.transform = `translate3d(${this.wiggle}px, ${y - 32}px, 0) scale(${game.armed ? 1.12 : 1})`;
    this.rope.style.transform = `skewX(${Math.atan(this.wiggle / y)}rad) scaleY(${(y - 24) / 100})`;
  }
}
