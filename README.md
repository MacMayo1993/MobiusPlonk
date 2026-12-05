# PLONK

A pachinko-style game on a board with a half-twist. Drop a cobalt chip through a bank of pegs,
send it over the rim, and catch it on the other side with its vermilion face showing. At home in
the Mint, chips drop on their own and pay brass; merge them from Bronze up to Möbius. Then take
on a Contract: build the machine between rounds and beat ten rising quotas. Contract clears bank seals for the Mint’s seal shop. Buy permanent disc stamps, equip finishes or run the hopper with double discs for two hours.

Built with TypeScript, three.js and Vite. Portrait mobile first; the browser build is the
playtest surface.

<img src="docs/screenshot.jpg" alt="The Mint on a phone: chips with tier-coloured bezels drop through brass posts on a milky glass board with the cobalt and vermilion band behind it, over a rack of chips, the chute keys and the Buy chip, Merge, Upgrades and Contract keys" width="440">

## Status

Milestones 1 and 2 in progress. Drops are fully simulated and play back in three.js: the seam,
all parts and relics, both bin rows, and the round rules. Flipped (vermilion) chips fall upward
and land in the top row. The board is a slab of glass, so the two-toned Möbius band and its
tunnel are always in view behind it; when a chip goes through a rail in a Contract, a ghost
rides the band round the back until the chip returns flipped.

The game opens on a title screen and goes to the Mint, an idle and merge home screen: an
auto-hopper drops chips of nine tiers on the board, each drop pays brass, two chips of a tier
merge into the next, and brass buys chips, rack slots and upgrades for the Mint only (Contracts
start level). The whole Contract is playable from the Mint: ten rounds with a workshop between
them (free draft pick, relics and parts to buy, reroll, undo, peg placement including the
two-socket Stitch Pair), a win or a loss, then Endless. Saves, settings, records, pause, help
with a parts and relics codex, and synthesised sound are in. Brass earned while away, stamping
a Contract's board into the Mint, and a prestige reset are next. See
[docs/architecture.md](docs/architecture.md#9-build-order-gdd-12) for the build order and
[docs/design-log.md](docs/design-log.md) for decisions since the design document.

## Getting started

### Playtest in a browser

Open [PLONK on GitHub Pages](https://macmayo1993.github.io/MobiusPlonk/).
Add `?seed=123` to replay the same starting contract on another device.

For the first deployment, select **GitHub Actions** under **Settings → Pages → Build and deployment → Source**.
Each push to `main` publishes the game after CI passes. To publish the current version again, go to
**Actions → CI → Run workflow**, select `main`, and run it. The deployment job links to the live game.

### Run locally

Requires Node 22.18+ and npm 11 (Node 24 ships with it; on Node 22 run `npm i -g npm@11`).

```sh
npm ci
npm run dev          # http://localhost:5173  (add ?seed=123 to fix the next new Contract)
```

Pick a chute with the buttons or arrow keys; Space or the Drop button launches, and skips a
drop in progress. In the workshop, tap a card to take or buy it, then tap a glowing peg (or
use the arrow keys and Enter, or the socket list) to install a part. Escape pauses.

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
tools/         Node scripts over core (balance sweeps)
src/render/    three.js scene, drop playback, effects, placement picking
src/ui/        DOM HUD, workshop, menus and dialogs
src/audio/     synthesised sound driven by drop events
src/platform/  browser storage
src/app/       entry point, controller, settings, records, wiring
prototype/     the original single-file prototype and its baseline harness
docs/          design document and architecture
```

## Docs

- [Game design document (v0.1)](docs/Mobius_Plonk_Game_Design.pdf)
- [Design log](docs/design-log.md): decisions since the design document
- [Architecture](docs/architecture.md)
