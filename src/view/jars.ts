import type { Material } from '../sim/grid';
import { TUNING } from '../tuning';

const W = 72;
const HT = 88;
const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

/** Three glass jars with their material moving inside. The fill level is what is left. */
export class JarView {
  selected: Material = 1;
  private readonly jars: { button: HTMLButtonElement; ctx: CanvasRenderingContext2D; level: number; slosh: number }[] = [];
  private readonly colours = [css(TUNING.colours.sand), css(TUNING.colours.water), css(TUNING.colours.seed)];

  constructor(root: HTMLElement) {
    const names = ['Sand', 'Water', 'Seeds']; // for screen readers only
    for (let i = 0; i < 3; i++) {
      const button = document.createElement('button');
      button.className = 'jar';
      button.setAttribute('aria-label', names[i]!);
      const canvas = document.createElement('canvas');
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = W * ratio;
      canvas.height = HT * ratio;
      button.append(canvas);
      root.append(button);
      const ctx = canvas.getContext('2d')!;
      ctx.scale(ratio, ratio);
      this.jars.push({ button, ctx, level: 1, slosh: 0 });
      button.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.select((i + 1) as Material);
      });
      button.addEventListener('click', () => this.select((i + 1) as Material));
    }
    this.select(1);
  }

  select(m: Material): void {
    this.selected = m;
    this.jars.forEach((j, i) => {
      const on = i === m - 1;
      j.button.classList.toggle('on', on);
      j.button.setAttribute('aria-pressed', String(on));
      if (on) j.slosh = 1;
    });
  }

  boxOf(m: Material): DOMRect {
    return this.jars[m - 1]!.button.getBoundingClientRect();
  }

  update(left: readonly number[], pouring: number, time: number, dt: number): void {
    for (let i = 0; i < 3; i++) {
      const j = this.jars[i]!;
      j.level += (left[i]! / TUNING.jars.capacity - j.level) * (1 - Math.exp(-dt * 14));
      j.slosh = Math.max(pouring === i + 1 ? 1 : 0, j.slosh - dt * 1.4);
      this.draw(j.ctx, i, j.level, j.slosh, time);
    }
  }

  private body(c: CanvasRenderingContext2D): void {
    c.beginPath();
    c.moveTo(24, 14);
    c.lineTo(48, 14);
    c.bezierCurveTo(49, 24, 65, 24, 65, 40);
    c.lineTo(65, 68);
    c.quadraticCurveTo(65, 83, 50, 83);
    c.lineTo(22, 83);
    c.quadraticCurveTo(7, 83, 7, 68);
    c.lineTo(7, 40);
    c.bezierCurveTo(7, 24, 23, 24, 24, 14);
    c.closePath();
  }

  private draw(c: CanvasRenderingContext2D, i: number, level: number, slosh: number, time: number): void {
    c.clearRect(0, 0, W, HT);
    this.body(c);
    c.fillStyle = 'rgba(255,255,255,0.42)';
    c.fill();
    c.save();
    c.clip();
    const top = 82 - level * 56;
    if (level > 0.005) {
      c.fillStyle = this.colours[i]!;
      c.beginPath();
      c.moveTo(0, HT);
      for (let x = 0; x <= W; x += 4) {
        const u = (x - W / 2) / (W / 2);
        const y =
          i === 1
            ? Math.sin(x * 0.12 + time * 2.6) * (1.6 + 3 * slosh) + Math.sin(x * 0.21 - time * 3.7) * 1.2
            : i === 0
              ? u * u * 7 - 3 + Math.sin(time * 9 + x) * 0.8 * slosh
              : Math.abs(Math.sin(x * 0.33 + 0.4)) * -3 + Math.sin(time * 14 + x) * slosh;
        c.lineTo(x, top + y);
      }
      c.lineTo(W, HT);
      c.fill();

      for (let k = 0; k < 22; k++) {
        const h = Math.abs(Math.sin(k * 91.7 + i * 7) * 43758.5) % 1;
        const h2 = (h * 137.3) % 1;
        const room = 80 - top;
        if (i === 0) {
          // sand trickles down
          const y = top + 4 + ((h2 * room + time * (3 + 20 * slosh)) % Math.max(1, room));
          c.fillStyle = k & 1 ? 'rgba(160,105,30,0.38)' : 'rgba(255,248,220,0.7)';
          c.fillRect(6 + h * 60, y, 2, 2);
        } else if (i === 1) {
          // bubbles rise
          if (k > 9) break;
          const y = 82 - ((h2 * room + time * (7 + 24 * slosh)) % Math.max(1, room));
          c.strokeStyle = 'rgba(255,255,255,0.8)';
          c.lineWidth = 1.2;
          c.beginPath();
          c.arc(10 + h * 52 + Math.sin(time * 2 + k) * 2, y, 1.5 + h2 * 2.2, 0, 7);
          c.stroke();
        } else {
          // seeds rock
          const y = top + 6 + h2 * room;
          c.fillStyle = k & 1 ? 'rgba(70,40,20,0.55)' : 'rgba(225,175,125,0.75)';
          c.beginPath();
          c.ellipse(8 + h * 56, y, 4.4, 2.7, h * 6 + Math.sin(time * 3 + k) * (0.12 + 0.5 * slosh), 0, 7);
          c.fill();
        }
      }
    }
    c.restore();
    this.body(c);
    c.strokeStyle = 'rgba(255,255,255,0.95)';
    c.lineWidth = 3;
    c.stroke();
    // shine and cork
    c.strokeStyle = 'rgba(255,255,255,0.65)';
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(15, 42);
    c.lineTo(15, 62);
    c.stroke();
    c.fillStyle = '#b98a62';
    c.beginPath();
    c.roundRect(24, 5, 24, 11, 4);
    c.fill();
  }
}
