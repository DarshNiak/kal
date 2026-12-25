import { describe, expect, it } from 'vitest';
import { Day } from '../../src/game/loop';
import { EMPTY, Grid, H, INSIDE, LAYER, N, PLANT, SAND, SEED, WATER, type Material } from '../../src/sim/grid';
import { pressGrid, Result, wedgeResult } from '../../src/sim/press';
import { Rng } from '../../src/sim/rng';

function playDay(seed: number, pours: [number, Material, number, number][], steps = 240): Day {
  const day = new Day(seed);
  for (let s = 0; s < steps; s++) {
    for (const [at, type, x, y] of pours) if (at === s) day.pourAt(type, x, y);
    if (s === 150) day.stopPour();
    day.advance();
  }
  return day;
}

const POURS: [number, Material, number, number][] = [
  [40, 1, 20, 30],
  [70, 2, 40, 12],
  [100, 3, 45, 44],
];

function column(g: Grid, c: number): number[] {
  return Array.from({ length: H }, (_, z) => g.cells[z * LAYER + c]!);
}

describe('simulation', () => {
  it('gives byte-identical layers for the same seed and input', () => {
    const a = pressGrid(playDay(7, POURS).grid, 7);
    const b = pressGrid(playDay(7, POURS).grid, 7);
    expect(a.layer.wedges).toEqual(b.layer.wedges);
    expect(a.results).toEqual(b.results);
    expect(pressGrid(playDay(8, POURS).grid, 8).layer.wedges).not.toEqual(a.layer.wedges);
  });

  it('never loses a grain', () => {
    for (const seed of [1, 2, 3]) {
      const g = playDay(seed, POURS).grid;
      expect(g.placed).toBeGreaterThan(5000);
      expect(g.count() + g.spilled).toBe(g.placed);
    }
  });

  it('never loses a grain when the island overflows, and leaves the outside empty', () => {
    const rng = new Rng(5);
    const g = new Grid(rng);
    for (let s = 0; s < 3000; s++) {
      g.pour(((s >> 7) % 3 + 1) as Material, rng.int(N), rng.int(N), 33);
      g.step();
    }
    expect(g.spilled).toBeGreaterThan(1000);
    expect(g.count() + g.spilled).toBe(g.placed);
    for (let i = 0; i < g.cells.length; i++) if (!INSIDE[i % LAYER]) expect(g.cells[i]).toBe(EMPTY);
  });

  it('sinks sand through water', () => {
    const g = new Grid(new Rng(1));
    const c = 32 + 32 * N;
    g.pour(WATER, 32, 32, 2000);
    for (let s = 0; s < 200; s++) g.step();
    g.add(SAND, 32, 32);
    for (let s = 0; s < 20; s++) g.step();
    expect(column(g, c)[0]).toBe(SAND);
  });

  it('piles seeds steeper than sand', () => {
    const height = (t: Material) => {
      const g = new Grid(new Rng(1));
      for (let s = 0; s < 60; s++) {
        g.pour(t, 32, 32, 33);
        g.step();
      }
      for (let s = 0; s < 100; s++) g.step();
      return Math.max(...g.pile);
    };
    expect(height(SEED)).toBeGreaterThan(height(SAND) + 2);
    expect(height(WATER)).toBeLessThan(height(SAND) / 2);
  });

  it('sprouts a seed after 30 steps next to water, and the plant stays put', () => {
    const g = new Grid(new Rng(1));
    const c = 32 + 32 * N;
    g.add(SEED, 32, 32);
    g.add(WATER, 33, 32);
    for (let s = 0; s < 29; s++) g.step();
    expect(g.cells[c]).toBe(SEED);
    g.step();
    expect(g.cells[c]).toBe(PLANT);
    for (let s = 0; s < 60; s++) g.step();
    expect(g.cells[c]).toBe(PLANT);
  });

  it('comes to rest', () => {
    const day = playDay(3, [], 600);
    const v = day.grid.version;
    for (let s = 0; s < 30; s++) day.advance();
    expect(day.grid.version).toBe(v);
  });
});

describe('press rules', () => {
  it('finds all eight results, counting shares of exactly 20%', () => {
    expect(wedgeResult(10, 10, 4.9)).toBe(Result.Clay);
    expect(wedgeResult(25, 0, 0)).toBe(Result.Glass);
    expect(wedgeResult(0, 100, 0)).toBe(Result.Crystal);
    expect(wedgeResult(0, 0, 100)).toBe(Result.Fern);
    expect(wedgeResult(80, 20, 0)).toBe(Result.Agate);
    expect(wedgeResult(20, 0, 80)).toBe(Result.Amber);
    expect(wedgeResult(0, 80, 20)).toBe(Result.Jade);
    expect(wedgeResult(60, 20, 20)).toBe(Result.Opal);
    expect(wedgeResult(80.2, 19.8, 0)).toBe(Result.Glass);
    // 0.2 shares that floating point rounds down
    expect(wedgeResult(0.1 * 3 * 100, 0.1 * 100, 0.1 * 100)).toBe(Result.Opal);
  });

  it('gives varied stripes with no pouring, over 20 days', () => {
    const covered = new Array<number>(8).fill(0);
    let different = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { results } = pressGrid(playDay(seed, [], 300).grid, seed);
      const n = new Array<number>(8).fill(0);
      for (const r of results) n[r]!++;
      different += n.filter((k) => k >= 3).length;
      n.forEach((k, i) => (covered[i]! += k));
    }
    const shares = covered.map((k) => k / (20 * 64));
    console.log('different results per stripe', different / 20, 'shares', shares.map((s) => s.toFixed(2)).join(' '));
    expect(different / 20).toBeGreaterThanOrEqual(3);
    expect(Math.max(...shares)).toBeLessThanOrEqual(0.45);
  });

  it('reads a press while grains are still moving, or with nothing there', () => {
    const empty = pressGrid(new Grid(new Rng(1)), 1);
    expect([...empty.results].every((r) => r === Result.Clay)).toBe(true);
    const mid = playDay(4, POURS, 60);
    expect(pressGrid(mid.grid, 4).layer.wedges.length).toBe(256);
  });
});
