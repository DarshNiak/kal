import type { Day } from './game/loop';
import type { Material } from './sim/grid';
import { pressGrid } from './sim/press';

/** Loaded only with ?debug=1. The sliders, press() and seek() arrive with later milestones. */
export function installDebug(day: Day, renderer: { info: { render: { calls: number; triangles: number } } }): void {
  Object.assign(window, {
    __kal: {
      state: () => ({
        state: day.state,
        seed: day.seed,
        step: day.step,
        jars: [...day.jars],
        placed: day.grid.placed,
        spilled: day.grid.spilled,
        grains: day.grid.count(),
        results: [...pressGrid(day.grid, day.seed).results],
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      }),
      pour: (m: Material, x: number, y: number, grains: number) => day.grid.pour(m, x, y, grains),
    },
  });
}
