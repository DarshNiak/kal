import type { Game } from './game/loop';
import type { Input } from './input';
import { TUNING } from './tuning';
import type { CordView } from './view/cord';
import type { JarView } from './view/jars';

const H = TUNING.hints;

export interface Situation {
  /** The first blobs have all landed. */
  landed: boolean;
  /** The player has poured, or pressed, themselves. */
  poured: boolean;
  pressed: boolean;
  /** Something is being touched right now. */
  touching: boolean;
}

/** Decides which hint to show and when. Knows nothing about the screen. */
export class HintClock {
  show: 'none' | 'pour' | 'cord' = 'none';
  /** Seconds into the hint being shown. */
  t = 0;
  private pourDone = false;
  private wait = 0;
  private calm = 0;

  /** The player did something: get out of the way. */
  interrupt(): void {
    this.calm = 0;
    if (this.show === 'none') return;
    this.show = 'none';
    this.wait = 0;
  }

  update(dt: number, s: Situation): void {
    if (s.pressed) {
      this.show = 'none'; // after the first Press, never again
      return;
    }
    if (s.touching) this.interrupt();
    else this.calm += dt;

    if (s.poured && !this.pourDone) {
      this.pourDone = true;
      this.wait = 0;
      this.show = 'none';
    }
    if (this.show !== 'none') {
      this.t += dt;
      if (this.t < (this.show === 'pour' ? H.pourTime : H.cordTime)) return;
      if (this.show === 'pour') this.pourDone = true;
      this.show = 'none';
      this.wait = 0;
      return;
    }
    if (!s.landed) return;
    this.wait += dt;
    if (this.calm < H.calm || this.wait < (this.pourDone ? H.cordAfter : H.pourAfter)) return;
    this.show = this.pourDone ? 'cord' : 'pour';
    this.t = 0;
  }
}

const part = (t: number, from: number, to: number): number => Math.min(1, Math.max(0, (t - from) / (to - from)));
const ease = (t: number): number => t * t * (3 - 2 * t);

/** A ghost finger that really pours and really pulls, but only halfway. */
export class Hints {
  private readonly clock = new HintClock();
  private shown: HintClock['show'] = 'none';
  private readonly situation: Situation = { landed: false, poured: false, pressed: false, touching: false };
  private startX = 0;
  private startY = 0;

  constructor(
    private readonly finger: HTMLElement,
    private readonly game: Game,
    private readonly input: Input,
    private readonly cord: CordView,
    private readonly jars: JarView,
  ) {
    for (const type of ['pointerdown', 'keydown']) {
      window.addEventListener(
        type,
        () => {
          this.clock.interrupt();
          this.sync(); // let go before the player's own touch is handled
        },
        true,
      );
    }
  }

  update(dt: number): void {
    const { game, input, cord, clock, situation: s } = this;
    s.landed = game.day.landed === game.day.blobs.length;
    s.poured = input.hasPoured;
    s.pressed = game.presses > 0;
    s.touching = input.busy || cord.busy;
    clock.update(dt, s);
    this.sync();
    if (this.shown === 'pour') this.pour(clock.t);
    else if (this.shown === 'cord') this.pull(clock.t);
  }

  /** Clean up after a hint that ended, prepare one that begins. */
  private sync(): void {
    const { show } = this.clock;
    if (show === this.shown) return;
    this.input.ghost.on = false;
    this.cord.wiggle = 0;
    if (this.shown === 'cord') this.game.cancelPull();
    this.shown = show;
    this.finger.style.opacity = '0';
    if (show === 'pour') {
      this.jars.select(1);
      const box = this.jars.boxOf(1);
      this.startX = box.left + box.width / 2;
      this.startY = box.top + box.height * 0.6;
    }
  }

  private place(x: number, y: number, down: boolean, alpha: number): void {
    this.finger.style.opacity = String(alpha * 0.92);
    this.finger.style.transform = `translate3d(${x - 21}px, ${y - 5}px, 0) scale(${down ? 0.9 : 1})`;
  }

  /** Tap the sand jar, move to the island, pour along a short line. */
  private pour(t: number): void {
    const T = H.pourTime;
    const go = ease(part(t, T * 0.2, T * 0.42));
    const draw = ease(part(t, T * 0.42, T * 0.86));
    const w = window.innerWidth;
    const h = window.innerHeight;
    const y = TUNING.camera.islandCentre * h + TUNING.input.pourOffsetPx + 0.03 * h;
    const reach = Math.min(w * 0.2, h * 0.14);
    const x0 = w / 2 - reach;
    const x = this.startX + (x0 - this.startX) * go + 2 * reach * draw;
    const pouring = t > T * 0.42 && t < T * 0.86;
    const tapping = t > T * 0.07 && t < T * 0.16;
    this.place(x, this.startY + (y - this.startY) * go, tapping || pouring, part(t, 0, 0.2) * part(t, T, T - 0.3));
    const { ghost } = this.input;
    ghost.on = pouring;
    ghost.x = x;
    ghost.y = y;
  }

  /** The cord wiggles, then the finger pulls it halfway and lets go. */
  private pull(t: number): void {
    const T = H.cordTime;
    this.cord.wiggle = Math.sin(t * 24) * H.wiggle * (1 - part(t, T * 0.2, T * 0.32));
    const p = ease(part(t, T * 0.38, T * 0.8)) * H.pullTo;
    const letGo = t > T * 0.88;
    if (p > 0 && !letGo) this.game.setPull(p);
    if (letGo) this.game.cancelPull();
    const at = this.cord.place(letGo ? H.pullTo : p);
    this.place(at.x, at.y, p > 0 && !letGo, part(t, T * 0.12, T * 0.3) * part(t, T, T - 0.25));
  }
}
