import { describe, expect, it } from 'vitest';
import { HintClock, type Situation } from '../../src/hints';
import { Result, resultsByShare } from '../../src/sim/press';
import { skyOf } from '../../src/sim/sky';
import { TUNING } from '../../src/tuning';

const quiet: Situation = { landed: true, poured: false, pressed: false, touching: false };
/** Seconds until `show` appears, or -1 if it does not within `limit`. */
function until(c: HintClock, show: HintClock['show'], s: Situation, limit = 30): number {
  for (let t = 0; t < limit; t += 0.05) {
    if (c.show === show) return t;
    c.update(0.05, s);
  }
  return -1;
}

describe('hints', () => {
  it('waits for the blobs, pours after 2 s, shows the cord 8 s later', () => {
    const c = new HintClock();
    expect(until(c, 'pour', { ...quiet, landed: false })).toBe(-1);
    expect(until(c, 'pour', quiet)).toBeCloseTo(2, 0);
    until(c, 'none', quiet);
    expect(until(c, 'cord', quiet)).toBeCloseTo(8, 0);
  });

  it('skips the pour hint once the player has poured', () => {
    const c = new HintClock();
    const s = { ...quiet, poured: true };
    expect(until(c, 'pour', s, 6)).toBe(-1);
    expect(until(c, 'cord', s)).toBeGreaterThan(0);
  });

  it('gets out of the way when touched, and never comes back after a press', () => {
    const c = new HintClock();
    until(c, 'pour', quiet);
    c.interrupt();
    expect(c.show).toBe('none');
    expect(until(c, 'pour', { ...quiet, touching: true }, 20)).toBe(-1);
    expect(until(c, 'pour', { ...quiet, pressed: true }, 60)).toBe(-1);
    expect(until(c, 'cord', { ...quiet, pressed: true }, 60)).toBe(-1);
  });
});

describe('sky and chord', () => {
  it('uses all eight skies, always the same one for a seed', () => {
    expect(TUNING.colours.skies.length).toBe(8);
    const seen = new Set(Array.from({ length: 200 }, (_, i) => skyOf(i * 7919)));
    expect(seen.size).toBe(8);
    expect(skyOf(123)).toBe(skyOf(123));
  });

  it('plays one note per result, most common first', () => {
    const r = new Uint8Array(64).fill(Result.Fern);
    r.fill(Result.Opal, 0, 5);
    r.fill(Result.Glass, 5, 25);
    expect(resultsByShare(r)).toEqual([Result.Fern, Result.Glass, Result.Opal]);
  });
});
