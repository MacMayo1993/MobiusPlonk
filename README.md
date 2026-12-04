# Möbius Plonk

A roguelike score-attack game played on a pachinko-style board with a half-twist. Drop a cobalt
disc through a bank of pegs, send it over the rim, and catch it on the other side with its
vermilion face showing. Build the machine between rounds; beat five rising quotas.

Built with TypeScript, three.js and Vite. Portrait mobile first; the browser build is the
playtest surface.

<img src="docs/skeleton-phone.png" alt="The starting cabinet in the walking skeleton" width="260">

## Status

Walking skeleton. The starting cabinet renders, the HUD is in place and the chute selector
works. Scoring, the seeded generator and all content tables are in `src/core` with tests. The
drop simulation is next; see the build order in [docs/architecture.md](docs/architecture.md#9-build-order-milestone-1-prove-the-twist).

## Getting started

Requires Node 22.18+ and npm 11 (Node 24 ships with it; on Node 22 run `npm i -g npm@11`).

```sh
npm ci
npm run dev          # http://localhost:5173
```

| Script                       | Does                                                                |
| ---------------------------- | ------------------------------------------------------------------- |
| `npm run dev`                | Dev server with hot reload                                          |
| `npm run build`              | Production build in `dist/`                                         |
| `npm run check`              | Typecheck, lint, format check and tests (what CI runs, minus build) |
| `npm test`                   | Unit tests (Vitest)                                                 |
| `npm run format`             | Format with Prettier                                                |
| `npm run prototype:baseline` | Replay the original prototype and print the GDD §2 table            |

## Layout

```
src/core/      rules, simulation, content, run state; pure and deterministic
src/render/    three.js scene and drop playback
src/ui/        DOM HUD and menus
src/app/       entry point, store, wiring
prototype/     the original single-file prototype and its baseline harness
docs/          design document and architecture
```

## Docs

- [Game design document (v0.1)](docs/Mobius_Plonk_Game_Design.pdf)
- [Architecture](docs/architecture.md)
