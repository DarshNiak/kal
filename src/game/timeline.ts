import { TUNING } from '../tuning';

const S = TUNING.slam;

/** Everything the Press shows at one moment. */
export interface PressFrame {
  /** Clay plus material, in metres. */
  thickness: number;
  /** 0 = untouched, 1 = flat. */
  squash: number;
  /** Extra width of the clay while it is thin. */
  bulge: number;
  /** Multiplies all light. */
  light: number;
  /** 0 = sun hovering, 1 = sun flat on the clay. */
  sunDrop: number;
  sunFade: number;
  /** Camera shake in metres. */
  shakeX: number;
  shakeY: number;
  /** Camera: above → side → backed off. */
  swing: number;
  pride: number;
  /** Progress of the Reveal and of the shine running down the tower. */
  reveal: number;
  shine: number;
  /** 0 = sunset light, 1 = clear light on the new edge. */
  clear: number;
  /** Nothing may move. */
  frozen: boolean;
}

export const newFrame = (): PressFrame => ({
  thickness: 0,
  squash: 0,
  bulge: 0,
  light: 1,
  sunDrop: 0,
  sunFade: 0,
  shakeX: 0,
  shakeY: 0,
  swing: 0,
  pride: 0,
  reveal: 0,
  shine: 0,
  clear: 0,
  frozen: false,
});

const part = (t: number, from: number, to: number): number => Math.min(1, Math.max(0, (t - from) / (to - from)));
const ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * The Press as a pure function of time. `full` is the height before it starts:
 * the clay bed plus the highest pile. Writes into `out`, so a frame allocates nothing.
 */
export function pressFrame(ms: number, full: number, out: PressFrame): PressFrame {
  const stretched = full * (1 + S.stretch);
  const breath = part(ms, 0, S.breathEnd);
  const slam = part(ms, S.breathEnd, S.slamEnd) ** S.slamPower;

  if (ms < S.breathEnd) {
    out.thickness = full * (1 + S.stretch * Math.sin((breath * Math.PI) / 2));
  } else if (ms < S.slamEnd) {
    out.thickness = stretched + (S.squashTo - stretched) * slam;
  } else if (ms < S.freezeEnd) {
    out.thickness = S.squashTo;
  } else if (ms < S.bounceEnd) {
    const u = part(ms, S.freezeEnd, S.bounceEnd);
    out.thickness =
      S.finalThickness + (S.squashTo - S.finalThickness) * Math.cos(u * Math.PI * 2 * S.wobbles) * (1 - u) ** 2;
  } else {
    out.thickness = S.finalThickness;
  }

  out.squash = slam;
  out.bulge = (slam * S.bulge * (S.finalThickness - out.thickness)) / (S.finalThickness - S.squashTo);
  if (ms < S.slamEnd) out.bulge = slam * S.bulge;
  out.light = 1 - S.dim * breath * (1 - part(ms, S.freezeEnd, S.revealStart));
  out.sunDrop = slam;
  out.sunFade = ease(part(ms, S.freezeEnd, S.revealStart + 200));

  const since = ms - S.freezeEnd;
  const shake = since >= 0 && since < S.shakeMs ? S.shake * (1 - since / S.shakeMs) ** 2 : 0;
  out.shakeX = shake * 0.55 * Math.sin(since * 0.11);
  out.shakeY = -shake * Math.cos(since * 0.085);

  out.swing = ease(part(ms, S.freezeEnd, S.swingEnd));
  out.pride = ease(part(ms, S.revealEnd, S.prideEnd - 150));
  out.reveal = part(ms, S.revealStart, S.revealEnd);
  out.shine = part(ms, S.revealEnd, S.prideEnd);
  out.clear = ease(part(ms, S.revealStart, S.swingEnd));
  out.frozen = ms >= S.slamEnd && ms < S.freezeEnd;
  return out;
}
