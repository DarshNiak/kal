# Kal

A browser game where every real day becomes one layer of your world. Step 1 builds one moment of it: the Press. See [PRD.md](PRD.md).

**Play:** https://darshniak.github.io/kal/

| | Phone | PC |
| --- | --- | --- |
| Choose a jar | Tap it | Click, or 1, 2, 3 |
| Pour | Drag on the island | Left-drag on the island |
| Turn | Drag on the sky | Drag on the sky, or A and D |

## Progress

- [x] M1 project and deploy workflow
- [x] M2 simulation, sky blobs, press rules
- [x] M3 top surface, jars, pouring, turning (**waiting for the owner's verdict on feel**)
- [ ] M4 cord, sun, the Press
- [ ] M5 patterns, tower, reveal
- [ ] M6 sound, vibration, hints, skies
- [ ] M7 speed, reduced motion, debug and playtest modes

Until M4 brings the Press and a new day, jars refill by themselves when not pouring (`jars.refillPerStep` in `src/tuning.ts`).

## Develop

`npm ci`, then `npm run dev`. Checks: `npm run typecheck`, `npm test`, `npm run e2e`.
`?debug=1&seed=123` fixes the day and adds `window.__kal`.

## Deploy

`.github/workflows/deploy.yml` checks, builds and publishes `dist/` to the `gh-pages` branch.
One-time setup: **Settings → Pages → Deploy from a branch → `gh-pages` / `(root)`**.
