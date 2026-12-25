import { describe, expect, it } from 'vitest';
import { cordProgress, Game } from '../../src/game/loop';
import { newFrame, pressFrame } from '../../src/game/timeline';

const at = (ms: number) => pressFrame(ms, 6, newFrame());

describe('timeline', () => {
  it('is exactly 2 m thick from 800 ms on', () => {
    for (let ms = 800; ms <= 2400; ms += 7) expect(at(ms).thickness).toBe(2);
  });

  it('stretches 6%, slams to 1.6 m and holds it through the freeze', () => {
    expect(at(0).thickness).toBe(6);
    expect(at(139.9).thickness).toBeCloseTo(6.36, 3);
    for (const ms of [230, 260, 299]) {
      expect(at(ms).thickness).toBeCloseTo(1.6, 6);
      expect(at(ms).frozen).toBe(true);
    }
  });

  it('wobbles twice and never jumps', () => {
    let peaks = 0;
    for (let ms = 301; ms < 800; ms++) {
      const [a, b, c] = [at(ms - 1).thickness, at(ms).thickness, at(ms + 1).thickness];
      expect(Math.abs(b - a)).toBeLessThan(0.02);
      if (b > a && b >= c && b > 2.01) peaks++;
    }
    expect(peaks).toBe(2);
  });

  it('does not depend on what was asked before', () => {
    const f = newFrame();
    pressFrame(2000, 6, f);
    expect(pressFrame(250, 6, f)).toEqual(at(250));
  });
});

describe('cord and loop', () => {
  it('gets heavier as it goes down', () => {
    expect(cordProgress(0)).toBe(0);
    expect(cordProgress(0.1)).toBeGreaterThan(0.095);
    expect(cordProgress(1)).toBeLessThan(0.85);
    expect(cordProgress(1.4)).toBe(1);
  });

  it('springs back when let go early', () => {
    const g = new Game(1);
    g.setPull(0.6);
    g.releasePull();
    expect(g.pressing).toBe(false);
    g.update(175);
    expect(g.pull).toBeGreaterThan(0);
    g.update(176);
    expect(g.pull).toBe(0);
  });

  it('presses at any time, with nothing poured, and starts a fresh day', () => {
    const g = new Game(1);
    g.day.pourAt(1, 32, 32);
    g.day.advance();
    g.setPull(1);
    g.setPull(0.95); // a thumb slipping back a little still counts
    g.releasePull();
    expect(g.state).toBe('press');
    expect(g.day.grid.count()).toBe(33); // the grains in the air were caught
    g.update(1400);
    g.skip();
    expect(g.pressing).toBe(true); // too early to skip
    g.update(150);
    expect(g.state).toBe('pride');
    g.skip();
    expect(g.state).toBe('fall');
    expect(g.layers.length).toBe(1);
    expect(g.day.jars).toEqual([4000, 4000, 4000]);
    expect(g.day.seed).not.toBe(1);
  });
});
