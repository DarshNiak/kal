# Kal, step 1: The Press

Kal is a browser game where every real day becomes one layer of your world. This step builds only one moment of it: squashing a day into a glowing stripe. Nothing else in the game matters until this feels great.

- **Platform:** phone browser in portrait first, PC second
- **Hosting:** GitHub Pages, static files only, no server
- **Input:** one thumb on a phone, mouse and keyboard on PC

## 1. Goal and pass test

A person who gets the phone with no instructions pours some material, pulls the sun down, sees their stripe appear, and wants to do it again.

**Pass:** at least 4 of 5 testers press a second time without being asked. Section 15 has the test script.

## 2. Not in this step

Do not build any of these, even as a stub or a menu item:

- Character, digging, caves, gliding, islands
- Saving, accounts, multiplayer, sharing
- Real-day limit: here, every press starts a new "day" at once
- Score, counter, collection, unlocks, text tutorial

Score and collection are left out on purpose. They would make people press again for the wrong reason and spoil the test.

## 3. The loop (30 to 60 seconds)

1. Soft clay puffs up on top of the tower, like dough rising.
2. Six blobs fall from the sky: two of sand, two of water, two of seeds. They land with a plop, slide, flow and sprout.
3. The player pours more from three jars.
4. The player pulls the cord. The sun comes down with it.
5. The Press: slam, freeze, bounce, and the cut edge lights up with a pattern made from what was poured where.
6. The camera shows the tower, one stripe taller. A new day starts by itself.

The player can press at any time, even with nothing poured or while grains are still moving. Never make them wait.

## 4. Screen and controls

Design for 390 × 844 first. Respect safe areas (`env(safe-area-inset-*)`). Block page scroll, pull-to-refresh, pinch zoom, text selection and the long-press menu.

| Area | Position | Size |
| --- | --- | --- |
| Sun | Top centre | 72 px across |
| Island | Centre at 45% of screen height | 86% of screen width |
| Three jars | Bottom, left 75% of width | At least 64 × 64 px each |
| Cord handle | Right edge, starts at 58% of height | 64 px round handle |

No words on screen. Jars show their material moving inside, and the amount left is the fill level.

| Action | Phone | PC |
| --- | --- | --- |
| Choose a jar | Tap it | Click, or keys 1, 2, 3 |
| Pour | Drag on the island | Left-drag on the island |
| Turn the island | Drag on empty sky | Drag on empty sky, or A and D |
| Press | Pull the cord down | Pull the cord, or hold Space |

- The pour point sits 56 px above the finger, so the finger does not hide it. On PC it sits at the pointer.
- When nobody touches the screen, the island turns at 2° a second.
- **Cord:** a full pull is 26% of screen height. The sun, the sky colour and the shadows follow the thumb exactly. Resistance grows as it gets lower: thumb movement × (1 − 0.45 × progress).
- At 100% it gives a soft click and a 10 ms vibration, and the island trembles by 1 to 2 cm. Letting go now starts the Press. Letting go earlier springs everything back in 350 ms.
- Holding Space fills the pull in 0.9 s. Release at full to press.

**Teaching without words:** 2 s after the first blobs land, a ghost finger pours once from the sand jar. If there is no press 8 s after that, the cord wiggles and the ghost finger pulls it halfway. Stop each hint for good once the player has done that action. After the first press, never show a hint again.

## 5. The material simulation

A falling-sand grid in 3D, kept separate from all drawing code.

- Grid 64 × 64 × 32, one byte per cell. A cell is 0.5 m wide and 0.25 m high.
- The island is a disc with a radius of 30 cells around the grid centre.
- Cell types: 0 empty, 1 sand, 2 water, 3 seed, 4 plant.
- Fixed step of 30 per second, separate from the frame rate. At most 2 steps per frame, then drop the backlog.
- All randomness comes from one seeded generator (mulberry32). The same seed and the same input must give the same result.

Go through cells from the bottom up. For each cell:

| Material | Rule |
| --- | --- |
| Sand | Fall if the cell below is empty. Swap with water below. Otherwise slide to a random neighbour (8 directions) that is open at this level and one level down. |
| Seed | Same as sand, but it needs two open levels, so it makes steeper piles. |
| Water | Fall if the cell below is empty. Otherwise look up to 4 cells out in each direction and move to the first place it can drop. |
| Seed next to water | After 30 steps of contact (1 s) it becomes a plant, which never moves. Draw it popping up with a springy scale. |

- The rim has a lip 3 cells high. Anything that crosses the edge above the lip leaves the grid and is drawn as falling grains or a small waterfall.
- Do not add a grain where the pile is within 4 cells of the top. Let it roll off to the side.

**Sky blobs:** six per day in the order sand, water, seed, sand, water, seed. Place them around the disc at roughly equal angles, with up to 30% random shift and a random starting angle. Distance from the centre is 35% to 80% of the radius. Each blob is 5 to 7 cells in radius and twice as many cells high as its radius. Drop them 250 ms apart.

**Jars:** each holds 4,000 grains a day and pours 33 grains per step over a 5 × 5 cell area. Jars refill each new day.

## 6. The Press

This is the most important section. Time 0 is when the player lets go of the cord.

| Time (ms) | Name | What happens |
| --- | --- | --- |
| 0 to 140 | Breath | Everything stretches up by 6%. Sound fades to almost nothing. Light dims 15%. |
| 140 to 230 | Slam | The sun flattens into a glowing disc and drops. Clay and materials squash from full height to 1.6 m, starting slow and ending fast. |
| 230 to 300 | Freeze | All movement stops for 70 ms. The thump starts at 230. The phone vibrates for 45 ms. |
| 300 to 800 | Bounce | Thickness springs from 1.6 m to exactly 2 m with two visible wobbles. Camera shake starts at 0.4 m and fades in 250 ms. A ring of dust bursts from the edge. |
| 300 to 1,200 | Swing | The camera moves from above (50° down) to the side (8° down), looking at the new edge. |
| 600 to 1,500 | Reveal | The sun's light pours into the edge. It starts white-hot at the front, sweeps round both sides, and cools into the pattern. The chord plays. |
| 1,500 to 2,200 | Pride | The camera backs off to show up to 8 layers. One soft shine runs down the tower. |
| 2,200 | New day | Clay puffs up over 600 ms, blobs fall, the camera returns over 700 ms. The player has control from 2,200. |

- A tap any time after 1,500 jumps to the new day.
- The clay bed is 3 m thick before the Press. It is only drawn, not simulated. Materials sit on top of it.
- Every finished layer is exactly 2 m thick, whatever was poured.
- Plants must visibly flatten during the slam. Do not just hide them.
- Drive the whole sequence from one clock value, so a test can jump to any millisecond.

## 7. From pour to pattern

What you pour, and where, decides the stripe. A player should be able to look at the edge and think "that is where I put the water".

1. Cut the disc into 64 equal wedges around the centre.
2. In each wedge, add up the grains of each material. A grain counts more near the edge: weight = distance from centre ÷ radius. Plants count as seeds.
3. If the total is below 25, the wedge is plain clay.
4. Otherwise, a material is "present" if it makes up at least 20% of the wedge (allow 0.000001 for rounding). Look up the result:

| Present | Result | Look |
| --- | --- | --- |
| (too little) | Plain clay | Warm beige `#D9C7B0`, faint speckle |
| Sand | Glass | Pale gold `#F2D9A0`, clear streaks, bright rim light |
| Water | Crystal | Ice blue `#9BD8F0`, sharp facets |
| Seeds | Fern | Green `#5E8C4A`, dark leaf prints |
| Sand + water | Agate | Flowing bands: cream `#F5E6C8`, gold `#E0A94F`, teal `#3E9AA5` |
| Sand + seeds | Amber | Honey `#E8962E`, inner glow, dark specks |
| Water + seeds | Jade | `#3FA796` with pale veins |
| All three | Opal | Milky `#EDE7F6`, colours shift with the viewing angle |

5. Blend neighbouring wedges over the middle 30% where they meet, with a wavy line. No straight vertical cuts.
6. More material in a wedge makes its pattern richer and brighter: fill = total ÷ 200, limited to 1.

**The saved form of a layer** is small on purpose, because later steps must store thousands:

```ts
interface LayerV1 {
  v: 1;
  seed: number;          // 32-bit, drives pattern detail and sky colours
  wedges: Uint8Array;    // 64 × 4 bytes: sand, water, seed shares (0–255), fill (0–255)
}
```

Calculate the result from the exact shares, before rounding them to bytes. Keep it in memory next to the layer.

## 8. Drawing

**Style:** soft clay and cut paper. Rounded shapes, matte surfaces, warm light. No photo textures and no image files: every pattern comes from shader maths.

- **Top surface:** one mesh from the highest filled cell in each column, lightly smoothed. Blend colours between materials. Fake the soft shadow in corners from height differences.
- **Water:** its own mesh, see-through, with a gentle moving highlight.
- **Plants:** three simple clay shapes, instanced.
- **Tower:** one cylinder mesh and one draw call for all layers. Store results in a 64-wide texture with one row per layer: red = result number, green = fill, blue = layer seed. The shader finds its row from height ÷ 2 m. Use nearest filtering.
- Allow 2,048 layers. That texture is 512 KB. Start with 12 ready-made layers so the first press lands on a tower, not on nothing.
- **Shape of the edge:** push the cylinder surface in and out by up to 6 cm and round each layer's lip, so stripes look like stacked cushions.
- **Glow:** newest layer brightness goes 0 → 2.5 → 0.25 during the Reveal. Older layers stay at 0.08. Use cheap additive sprites for bloom. Do not use a full-screen bloom pass.
- **Light:** the sun is one directional light with one 1,024 px shadow map covering only the top. Add a sky and ground fill light.
- **Sky:** a vertical gradient over slow clouds. Eight palettes, chosen by the day's seed. Pulling the cord moves it to sunset. The tower fades into clouds below.

Use the WebGL 2 renderer in Three.js. Do not use WebGPU in this step.

## 9. Sound and vibration

Make every sound with Web Audio. No audio files. Start audio on the first touch.

| Moment | Sound |
| --- | --- |
| Sand, water, seeds pouring | Filtered noise, soft bubbling, small wooden ticks |
| Blob lands | Round plop, pitch varies by ±15% |
| Cord pull | Low creak that rises with progress, then a click at 100% |
| Breath | Everything drops to 5% volume in 120 ms |
| Slam | Sine falling from 110 to 45 Hz in 250 ms, plus a short low noise burst |
| Reveal | One note per result in the stripe, most common first, 90 ms apart |
| New day | Soft airy puff |

- Notes come from C major pentatonic, so any mix sounds good. Clay C3, glass G4, crystal E5, fern A3, agate D4, amber E4, jade G3, opal C5 with a long shimmer.
- Pass everything through a limiter. Add a mute button (icon only, top left, 44 px).
- `navigator.vibrate` does not exist in Safari on iPhone. Check for it and carry on without it. The thump must feel strong without vibration.

## 10. Speed limits

Test phone: a mid-range Android phone about five years old, in portrait.

| Item | Limit |
| --- | --- |
| Frame rate | 30 or more always, 60 on recent phones |
| Draw calls | 60 |
| Triangles | 120,000 |
| Simulation step on the test phone | 4 ms |
| Total download, compressed | 1.5 MB |
| Time to first pour on 4G | 3 s |

- Limit device pixel ratio to 2. If the average frame takes over 22 ms for one second, lower it by 0.25, down to 1.
- Skip columns where nothing moved in the last step. If the step still takes over 4 ms, move the simulation to a Web Worker.
- Create no objects inside the frame loop. Reuse particles from a pool of 400.
- Pause everything when the tab is hidden. On return, continue without a jump.

## 11. Comfort and safety

- Never flash the whole screen white. The bright light stays on the edge, and no area flashes more than once per press.
- With `prefers-reduced-motion`: no shake, no freeze, no wobble. The camera fades between views.
- Tell materials apart by movement and shape as well as colour.
- No analytics, cookies, external requests or fonts from other sites. Nothing leaves the device.

## 12. Code

Vite, TypeScript (strict), Three.js, Vitest, Playwright. No UI framework or physics library. On 25 December 2026 the current versions were three 0.188.0, vite 8.4.6, typescript 7.1.2, vitest 5.1.2, @playwright/test 1.66.1 and lil-gui 0.21.0. Pin exact versions.

```
src/
  main.ts            start-up and frame loop
  tuning.ts          every number in this document, in one object
  sim/grid.ts        cells, step rules (no Three.js imports)
  sim/sky.ts         blobs and day seed
  sim/press.ts       wedges → LayerV1 and results (no Three.js imports)
  game/loop.ts       states: fall, play, pull, press, pride
  game/timeline.ts   Press sequence as a pure function of time
  view/              top, water, plants, tower, sky, particles, camera
  shaders/           tower and top surface
  input.ts   audio.ts   haptics.ts   hints.ts   debug.ts
tests/               Vitest unit tests, Playwright smoke test
.github/workflows/deploy.yml
```

- `tuning.ts` is the only place for numbers that affect feel. No such numbers elsewhere.
- Set `base: './'` in Vite so the game works from any repository name.
- `deploy.yml` runs type check, unit tests and build, then publishes to GitHub Pages on each push to `main`.

**Debug tools,** loaded only with `?debug=1`:

- Live sliders for `tuning.ts`, with a "copy as JSON" button
- Frame time, draw calls, simulation time, press count
- "Press again" button that replays the last Press with the same layer
- `?seed=123` for a fixed day, and `window.__kal` with `state()`, `pour(material, x, y, grains)`, `press()` and `seek(ms)`

**Playtest mode,** `?playtest=1`: holding the top-right corner for 3 s shows the number of presses and the time of each. It is kept in memory only.

## 13. Automatic tests

Vitest:

- Same seed and same inputs give byte-identical layers.
- Grains are never lost: placed = in the grid + spilled over the edge.
- Each of the 8 results appears for a hand-made wedge, including shares of exactly 20%.
- Over 20 seeded days with no pouring, stripes average at least 3 different results (each covering 3 or more wedges), and no result covers more than 45% of all wedges.
- The timeline returns exactly 2 m thickness at 800 ms and later.

Playwright at 390 × 844:

- The page loads with no console errors and no requests to other sites.
- Pour, pull the cord by touch, and the tower gains exactly one layer.
- Letting go at 60% of the pull does not press.
- Save screenshots at 0, 230, 700, 1,200 and 2,000 ms using `seek`.

## 14. Milestones

Work in this order. Commit after each one. At every **STOP**, deploy, give the owner the link, and wait. Only a person holding a phone can judge feel.

| # | Build | Done when |
| --- | --- | --- |
| M1 | Project, empty scene, deploy workflow | The live page opens on a phone |
| M2 | Simulation, sky blobs, press rules | All simulation tests pass |
| M3 | Top surface, jars, pouring, turning. **STOP** | Pouring feels nice for a minute with no goal |
| M4 | Cord, sun, full Press with plain colours, thump. **STOP** | The owner presses at least 10 times and says the hit feels heavy |
| M5 | All 8 patterns, tower, reveal, pride shot. **STOP** | The owner can point at the edge and say what they poured there |
| M6 | All sounds, vibration, hints, sky palettes | Someone new completes a press with no help |
| M7 | Speed limits, reduced motion, debug and playtest modes. **STOP** | Section 10 is met on the test phone and all tests pass |

If M4 does not feel heavy, tune in this order before adding anything: a longer Breath, a lower and louder thump, a longer Freeze, then more squash.

## 15. Playtest script

Five people, one at a time, on a phone with sound on. On an iPhone, turn silent mode off, or the thump will not play. Include at least one child and one person who does not play games.

1. Open the page with `?playtest=1`. Hand over the phone and say only: "Have a play."
2. Stay quiet for 3 minutes. Do not help or react.
3. Note their face at the first slam, what they say, and when they stop.
4. Ask one question: "What do you think that was?"
5. Hold the top-right corner and write down the number of presses.

| Result | Meaning | Next |
| --- | --- | --- |
| 4 or 5 people press again | Pass | Start step 2: digging into past layers |
| 2 or 3 people | Close | Tune only the Press, then test five new people |
| 0 or 1 person | The idea is not working yet | Rethink the Press before building more |

## 16. How sure these numbers are

**Tested in a simulation** of the section 5 and 7 rules, 20 to 25 days for each way of playing:

- With no pouring, a stripe has about 5 different results, and 27% of it is plain clay.
- With all three jars used, it has about 6 different results, and plain clay drops to 2–5%.
- Opal covers about 3–4% of a stripe with ordinary pouring. It never showed with no pouring. Aiming all three jars at one spot made a visible opal in 5 of 20 tries.
- One simulation step took about 1.4 ms on a server processor. Phones will be slower, so measure it in M7.

**Not tested:** all timings, colours, sounds, camera angles and speed limits. They are starting points. Expect to change them in `tuning.ts`.
