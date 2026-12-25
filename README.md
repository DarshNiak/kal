# Kal

A browser game where every real day becomes one layer of your world. Step 1 builds one moment of it: the Press. See [PRD.md](PRD.md).

**Play:** https://darshniak.github.io/kal/

| | Phone | PC |
| --- | --- | --- |
| Choose a jar | Tap it | Click, or 1, 2, 3 |
| Pour | Drag on the island | Left-drag on the island |
| Turn | Drag on the sky | Drag on the sky, or A and D |
| Press | Pull the cord all the way down, let go | Pull the cord, or hold Space |

## Progress

- [x] M1 project and deploy workflow
- [x] M2 simulation, sky blobs, press rules
- [x] M3 top surface, jars, pouring, turning 
- [x] M4 cord, sun, the Press with plain colours, thump
- [x] M5 patterns, tower, reveal (**waiting for the owner: can you point at the edge and say what you poured there?**)
- [ ] M6 sound, vibration, hints, skies
- [ ] M7 speed, reduced motion, debug and playtest modes

## Develop

`npm ci`, then `npm run dev`. Checks: `npm run typecheck`, `npm test`, `npm run e2e`.
`?debug=1&seed=123` fixes the day and adds `window.__kal` with `state()`, `pour()`, `press()` and `seek(ms)`.

## Deploy

`.github/workflows/deploy.yml` checks, builds and publishes `dist/` to the `gh-pages` branch.
One-time setup: **Settings → Pages → Deploy from a branch → `gh-pages` / `(root)`**.
