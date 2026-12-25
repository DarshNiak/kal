import type { Game } from './game/loop';
import type { PressFrame } from './game/timeline';
import type { Material } from './sim/grid';

/** Loaded only with ?debug=1. The sliders and the replay button arrive in M7. */
export function installDebug(
  game: Game,
  frame: PressFrame,
  renderer: { info: { render: { calls: number; triangles: number } } },
): void {
  Object.assign(window, {
    __kal: {
      state: () => ({
        state: game.state,
        seed: game.day.seed,
        step: game.day.step,
        clock: game.clock,
        pull: game.pull,
        presses: game.presses,
        layers: game.layers.length,
        thickness: frame.thickness,
        jars: [...game.day.jars],
        placed: game.day.grid.placed,
        spilled: game.day.grid.spilled,
        grains: game.day.grid.count(),
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      }),
      pour: (m: Material, x: number, y: number, grains: number) => game.day.grid.pour(m, x, y, grains),
      press: () => game.press(),
      /** Show the Press at one moment and hold it there. seek(-1) lets it run on. */
      seek: (ms: number) => {
        if (ms < 0) {
          game.held = false;
          return;
        }
        if (!game.pressing) game.press();
        game.held = true;
        game.clock = ms;
      },
    },
  });
}
