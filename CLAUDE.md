# PLONK

Roguelike score-attack game on a pachinko-style board with a half-twist. TypeScript, three.js, Vite.

- Game rules: `docs/Mobius_Plonk_Game_Design.pdf` (GDD), amended by `docs/design-log.md` (the log wins).
  Code organisation: `docs/architecture.md`.
  Read the architecture doc before adding a module or moving code between layers.
- `prototype/` is a frozen reference. Port from it; don't edit it.

## Commands

- `npm run check`: typecheck, lint, format check, tests. Run before committing.
- `npm run balance`: opening-drop table from the core simulation (`--cabinet`, `--seeds`, `--span7`).
- `npm run build`, `npm run dev`, `npm test`, `npm run format`.
- npm 11 is required (npm 10 cannot install this dependency tree).

## Rules that keep drops deterministic

- `src/core` is pure: no DOM, no three, no host globals, no `Math.random`, no clock reads, no
  `Math.sin`/`cos`/`pow`/`hypot`/`exp` (ESLint enforces this). Use `+ - * /` and `Math.sqrt`.
  `src/meta` (the Mint) follows the same rules and imports only `core`.
- Gameplay randomness only from `deriveSeed` streams in `core/rng.ts`. Previews and practice shots
  never use a real drop's stream. Effects randomness lives in `render`.
- The multiplier is integer thousandths; all rounding goes through `core/fixed.ts` (half up).
- Presentation consumes `DropResult` (`core/events.ts`) and never feeds back into the simulation.
- A change that alters outcomes for the same seed bumps `RULES_VERSION` and updates golden tests on
  purpose.
- Numbers belong in `core/content/*.ts`, not in rule handlers.
