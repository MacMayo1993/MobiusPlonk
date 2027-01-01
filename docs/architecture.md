# PLONK: internal architecture

Version 0.1, written alongside the walking skeleton. The design document
([Mobius_Plonk_Game_Design.pdf](Mobius_Plonk_Game_Design.pdf), cited below as GDD §n) decides
what the game does, as amended by [design-log.md](design-log.md). This file decides how the
code is organised. A change that breaks one of
the rules here updates this file in the same pull request.

## 1. What the architecture has to deliver

| Requirement                                                                                 | Source      | What it forces                                                        |
| ------------------------------------------------------------------------------------------- | ----------- | --------------------------------------------------------------------- |
| Same seed, board, launch and per-tick steering give the same ledger at all frame rates      | GDD §11     | Fixed simulation ticks, seeded randomness, no frame time in the rules |
| Audio, particles and 2× playback never draw from gameplay randomness                        | GDD §2, §11 | A separate effects RNG; presentation cannot feed back into the rules  |
| Killing the app mid-drop replays the committed launch once, with nothing lost or duplicated | GDD §11     | Launches are journaled immediately and results committed once         |
| The end-of-drop strip names what fired and reconstructs every term                          | GDD §3, §4  | A ledger of scoring events with running totals                        |
| Night Mint calibration: 24 fixed-seed drops per blueprint, off the render thread            | GDD §7, §11 | The simulation runs headless (Node, Web Worker)                       |
| Balance work: 1,000-seed sweeps per chute                                                   | GDD §2, §12 | Same, plus a command-line runner                                      |
| Keyboard and screen-reader access, reduced motion, 44 px targets                            | GDD §8      | HUD and menus are DOM, not canvas                                     |
| Portrait mobile; the browser build is the fastest playtest surface                          | GDD §1, §11 | Web stack first, native wrapper later                                 |

## 2. One simulation for live and automatic drops

Contract play freezes the seed, meter stop and equipment with `beginTiltLaunch`.
With steering on, playback simulates up to the next drawing sample in fixed 1/120 second
steps. Every free chip receives the same signed horizontal acceleration for those steps.
With steering off, playback builds a buffer in neutral batches of 64 ticks per active frame.
The playhead still gates all visible events. Headless tools can use `simulateDrop` directly.
A frame exposes only the ledger and tracks so far. The final `DropResult` goes through the
same settlement, save, record and replay code in both modes.

```mermaid
flowchart LR
  UI["ui: HUD, workshop"] -- command --> CTRL["app: controller"]
  CTRL -- command --> RUN["core/run"]
  RUN -- drop input --> SIM["core/sim"]
  SIM -- DropResult --> RUN
  RUN -- new RunState --> CTRL
  CTRL -- save --> STORE[("platform: storage")]
  CTRL -- state --> MAIN["app: main (shown state)"]
  MAIN -- models --> UI
  CTRL -- frames or result --> PB["render: playback"]
  PB -- tick and steering --> CTRL
  PB -- disc positions --> SCENE["render: three.js scene"]
  PB -- events as they play --> FX["render/fx, audio"]
```

What this buys:

- **Deterministic steering.** The core takes tick boundaries and integer thousandths of gravity.
  The app handles orientation, calibration and smoothing. Skip finishes with neutral input.
- **Recovery.** All Contract drops save the launch immediately. Steered drops also
  checkpoint nonzero force intervals. On resume the controller applies
  those intervals in order, finishes with neutral input and commits once.
- **One source of truth for explanations.** The end-of-drop strip, the "most valuable
  interaction" replay (GDD §1), analytics and tests all read the same ledger.
- **One simulation everywhere.** The game, the balance runner and the Night Mint calibration
  call the same function.

## 3. Layers and dependency rules

```
src/
  core/       Rules, simulation, content and run state. Pure TypeScript.
  render/     three.js scene, drop playback, visual effects.
  ui/         DOM HUD, workshop, menus.
  audio/      Web Audio and phone vibration, driven by ledger events.
  meta/       The Mint: chips, merges, upgrades and brass (exists). Pure, like core.
  platform/   Storage now; clock, analytics, ads, purchases later.
  app/        Entry point, controller, settings, records. Wires everything together.
tools/        Offline scripts: balance sweeps (Node, imports core) and asset generators (Python).
prototype/    The original single-file prototype, frozen, plus a baseline harness.
```

| Layer      | May import                            | Must not import                 |
| ---------- | ------------------------------------- | ------------------------------- |
| `core`     | `core`                                | anything else, DOM, three, Node |
| `render`   | `core` (types, pure helpers), `three` | `ui`, `app`, `platform`         |
| `ui`       | `core`                                | `render`, `app`                 |
| `audio`    | `core`                                | `render`, `ui`, `app`           |
| `meta`     | `core`                                | `render`, `ui`, `app`           |
| `platform` | nothing from the game                 | game layers                     |
| `app`      | everything                            |                                 |
| `tools`    | `core`                                | browser layers                  |

The `core` rules are enforced, and apply to `meta` too: ESLint rejects imports of `three` or
outer layers, host globals (`window`, `document`, `performance`…), `Math.random`, `Date.now`,
`new Date()` and engine-dependent maths (see 4.3) in `src/core` and `src/meta`, and
`tsconfig.core.json` typechecks both with no DOM or Node types. The other rows are enforced by
review for now.

## 4. core

### 4.1 Units and time

- **Cabinet units are the prototype's pixels**: 600 × 680, x grows right, y grows down. Numbers in
  the GDD ("adjacent means within 88") apply unchanged. The renderer converts (100 units = 1 world
  unit, y flipped).
- **One tick is 1/120 s.** Speeds are units per second. A drop stops generating triggers after
  60 s (7,200 ticks) or 800 scoring contacts (GDD §6).
- **core never reads a clock.** Anything time-based (the Night Mint) receives time as an argument.

### 4.2 Randomness

All gameplay randomness comes from streams derived from the Contract seed and a path
(`core/rng.ts`, `deriveSeed`):

| Stream      | Derived as                              | Used for                                              |
| ----------- | --------------------------------------- | ----------------------------------------------------- |
| drop        | `(seed, 'drop', round, dropIndex)`      | Launch jitter, collision scatter, stall nudges, twins |
| aim         | `(seed, 'aim', round, dropIndex)`       | The drop meter's crit notch and red zones             |
| practice    | `(seed, 'practice', round, shotIndex)`  | Free practice shots (GDD §3)                          |
| peg-preview | `(seed, 'peg-preview', round, sample)`  | Matched Workshop releases for each proposed layout    |
| overkill    | `(seed, 'overkill', round)`             | Bonus peg choices, fixed for the visit                |
| draft       | `(seed, 'draft', round[, rerolls])`     | Three free-pack choices (reroll until claimed)        |
| shop        | `(seed, 'shop', round, rerollIndex)`    | Shop stock and rerolls                                |
| pack        | `(seed, 'pack', kind, round, rerolls)`  | The three cards a Relic or PLONK Pack reveals         |
| calibration | `(blueprintHash, 'calibration', trial)` | Night Mint's 24 trials                                |
| mint        | `(mintSeed, 'mint', dropNumber)`        | Every Mint drop (its own seed, kept in the Mint save) |
| calibration | `(mintSeed, 'calibration', chute, n)`   | The Mint's 400 sample drops for brass earned away     |
| effects     | owned by `render`, never derived        | Particles, shake, audio variation                     |

Rules:

- **Streams are independent.** Rerolling the shop never changes how the next drop falls, and a
  seeded weekly Contract is the same for everyone who makes the same choices.
- **Nothing shown before a paid drop uses that drop's stream.** Previews and practice shots use
  `practice`, so a player cannot search placements for the real outcome.
- **The generator is locked by golden tests** (`rng.test.ts`). Changing it changes every seeded
  outcome; do it deliberately and bump `RULES_VERSION`.

### 4.3 Numbers

- Chips and cash are integers. **The multiplier is an integer number of thousandths** (1.55 is
  1550). Multiplying the multiplier rounds half up to thousandths. Each chip settles
  base × multiplier rounded half up. The sum receives drop bonuses and any round tax once. All rounding goes
  through `core/fixed.ts`.
- The simulation uses only `+ − × ÷` and `Math.sqrt`, which IEEE 754 defines exactly, so every
  browser and device computes identical drops. `Math.sin`, `cos`, `pow`, `hypot`, `exp` and
  friends may differ between engines and are banned in `core`. Constants such as per-tick
  damping are precomputed literals. Weekly seeded Contracts, ranked challenges and shareable
  replays (GDD §12) depend on this.
- Large fixed-point products use `BigInt` internally so the rounded per-drop payout stays exact.
  Tallies and settled payouts are safe integers and serialize as ordinary numbers.

### 4.4 Drop simulation (`core/sim/simulateDrop.ts`)

```ts
function simulateDrop(input: DropInput): DropResult; // DropResult is in core/events.ts

interface DropInput {
  cabinet: Cabinet;
  placements: ReadonlyMap<number, PartId>; // peg id -> part
  relics?: readonly RelicId[]; // the gallery, left to right
  roundRule?: RoundRuleId | null;
  x: number; // launch point: chuteX(cabinet, chute), or meterX(cabinet, at) in a Contract
  discs?: number; // side by side: Twin Hopper, a crit on the drop meter
  seed: number; // from the drop or practice stream
  wallet?: number; // Ledger Peg reads it
  roundsCleared?: number; // Scaling Core reads it
  facing?: ReadonlyMap<number, Facing>; // peg id -> a Vane Magnet's arrow (core/facing.ts)
  hazards?: ReadonlyMap<number, HazardId>; // peg id -> hazard planted this round
  dive?: boolean; // a red-zone negadisc: dive through the nearer rail first
}
```

Each tick, discs are processed in id order (a twin spawned this tick starts moving next tick).
For each disc:

1. **Move**: gravity, then horizontal damping, then position.
2. **Seam.** A disc whose centre passes a rail re-enters as `cabinet.seam` says: a `cross` event,
   and the face toggles. Rails joined straight (`untwisted`) keep the face and mark the event
   `straight`; use `faceBefore(event)` for the face it left with.
3. **Contacts**, in peg-id order: resolve the collision. If that disc/peg pair's re-hit cooldown
   has expired, emit `contact` and run the rules. A peg open to the disc's face (One-Sided Peg,
   `PartBehaviour.openTo`) has no collision: the disc passes through and the `contact`, marked
   `passed`, is emitted once as it enters.
4. Nudge the disc if it has been nearly still for too long.

Before moving, a disc feels the **fields** of the pegs it is near (`PartBehaviour.field`,
`HazardBehaviour.field`): an acceleration that fades linearly to nothing at the field's edge,
pushing along a Vane Magnet's arrow or pulling toward a Black Hole or Rift. A Black Hole's pull
ignores a disc it has already slung. A disc that touches a Black Hole is caught
(`PartBehaviour.slingshot`): it orbits the post for a fixed number of ticks, turned each tick by
a rotation built from a half-tangent (no trig in core), then leaves along its orbit at the
fling speed, once per disc per hole. A Rift contact halves the multiplier and emits `eject`. The same disc dives out as a negadisc and scores into the Rift debit tally. A diving disc (`dive`) flies
straight to the nearer rail, at the height between the two middle rows, touching nothing,
crosses, and carries on from the far rail at the dive's exit speed. 5. **Landing.** A falling disc past `binTop` lands in the bottom row; a rising disc past the top
row's lower edge lands in the top row. Emit `bin`; the disc leaves the board.

A cap (60 s or 800 scoring contacts) emits `cap` and sweeps the remaining discs into the row
their gravity points at. After the last landing, emit `settle`. A drop takes about 0.2 ms.

**Gravity follows the face** on cabinets with `gravityFollowsFace` (the starting cabinet):
cobalt discs fall and vermilion discs rise, so a crossing or an Inverter flip sends a disc back
up toward the top bins. A disc's landing row therefore always matches its face. "Upward" for
Brass Bumper, Seam Magnet, Chiral Bumper, twins and stall nudges means against that disc's own
gravity. The Chiral Bumper's sideways kick reads the face too: cobalt left, vermilion right.
`PROTOTYPE_CABINET` keeps gravity down and is used to check the port against the prototype.

Each disc tracks physical crossings `s` and gate flips `i` separately; its face is
`(b₀ + s + i) mod 2` (GDD §4). The drop keeps the same two counters, and the Parity Audit
reads physical crossings only. That fixes the prototype's shared counter, where an Inverter
alone cleared the audit. Twins start with the opposite current face and fresh counters.

### 4.5 Rules engine (`core/rules`)

Parts, relics and round rules implement one hook interface. For each event, hooks run in a
fixed order: **the part on the peg, then the gallery in reading order.** A pulse resolves
immediately after the event that caused it, in peg-id order, and never chains.

**Reading order** (`rules/gallery.ts`). The gallery is an ordered array, frame 0 on the left.
A blue chip reads it left to right, a red chip right to left: every card that answers one event
(a contact, a crossing, a landing, a launch, a collision) is collected first, then resolved in
the reading order of the face the chip has at that event. Settlement (card stamps, end-of-drop
cards) reads in the direction of the last chip to land. Because `+` and `×` do not commute, the
same cards can pay differently for blue and red. `RelicContext` carries the card's `slot` and
`step` (+1 or −1), so a card can look at the card read before it (`slot − step`) or after it
(`slot + step`). Two cards listen to every reading rather than to an event of their own: Ditto
Mark repeats what the card read before it paid, and Hinge counts the cards that paid before it.
Frontispiece and Colophon pay only when read first or last.

What a hook may do depends on the context type it receives, so the GDD §6 rule "a pulse
cannot move a disc, pay cash, charge a Stitch or spawn a twin" is enforced by the compiler:

| Context          | Can                                                                                                                                           |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `ContactContext` | add chips, add or multiply the multiplier, add cash, kick the disc, flip its face, spawn a twin, pulse neighbours, charge or release a Stitch |
| `PulseContext`   | add chips, add or multiply the multiplier                                                                                                     |
| `RelicContext`   | add chips, add or multiply the multiplier, add cash                                                                                           |

Round rules adjust base values (High Tension) or the settlement factor (Parity Audit) in
`rules/modifiers.ts`. A pulsed part awards its base points only, scaled by pulse strength: a
pulsed Parity Amplifier gives +10 chips and never multiplies, a pulsed Bell or Furnace gives
the GDD §6 fallback, and a pulsed Stitch socket gives nothing. Handlers read their numbers
from `content/*.ts` params, never from literals.

Hazards (`rules/hazards.ts`) take a `ContactContext` like a part, and run where a part would.
A part on the same peg wins, and a hazard is never pulsed. Their chips and multiplier can be
negative; `scoring.ts` stops a deduction at zero.

### 4.6 The ledger (`core/events.ts`, exists)

The contract between `core` and everything that draws, plays or explains a drop. Every
scoring event carries operations, cash and the triggering chip’s tally in `after`. A distinct
`dropAfter` holds the combined live score when needed. Spawn events carry that total too.
`DiscScores` keeps landed chips in the sum, retires the second account on fusion and
exposes the pre-bonus rankings through `DropResult.discScores`. A `global` event acts on the
completed tally. `ScoreReplay` reproduces these transitions for receipts and contribution stats. Events follow
processing order (4.4); a scoring contact is followed by its markers (gate flip, split, Stitch),
then the pulses it caused, then relic effects in reading order. Each relic event carries the
frame it hangs in (`slot`) and the direction it was read in (`read`: 1 left to right, −1 right to
left), and `settle` carries the direction of the settlement reading; the receipt groups them as
"Frame 2 · Blue → 3 · ← Red 1". A Black Hole's catch is a contact (its
`ContactContext.captured` is set) followed by a `fling` when the orbit ends; a Rift's is a
contact, marked with its `hazard`, followed by `eject`. A diving launch is marked `dive`.
Tests assert on ledgers.

### 4.7 Run state (`core/run`, exists)

One serialisable `RunState`, changed only by a pure step function:

```ts
function step(state: RunState, command: Command): StepResult;
// StepResult = { state, drop?, outcome?: 'continue' | 'stage' | 'cleared' | 'won' | 'lost', rejected? }
```

A refused command returns the state unchanged with a reason, so the UI can offer every button
and let `step` decide.

```mermaid
stateDiagram-v2
  [*] --> Aiming: startContract(seed)
  Aiming --> Aiming: launch (quota not met)
  Aiming --> Aiming: launch (Preview or Gala cleared)
  Aiming --> Workshop: launch (Closing cleared, rounds 1-9)
  Aiming --> Won: launch (round 10 quota met)
  Aiming --> Lost: launch (last drop, quota not met)
  Workshop --> Placing: pickDraft / buyPart
  Placing --> Workshop: place / cancel
  Workshop --> Workshop: buyRelic / reroll / undo / turnMagnet / reorderGallery
  Aiming --> Aiming: turnMagnet / reorderGallery
  Workshop --> Aiming: leaveWorkshop
  Won --> Workshop: continueEndless
```

- `launch` carries where the player stopped the drop meter (`at`, thousandths of the launch
  line; `run/aim.ts`). It simulates the drop from that point and folds its settlement and cash
  into the state in one step: the commit. The meter's zones come from the `aim` stream before
  the drop, so they never depend on how it falls: a crit notch adds a disc, and a red zone
  makes the drop a negadisc, whose payout comes off the round score (floored at zero; its cash
  still pays). Red zones are off for now (`content/aim.ts` sets none); `run/redZones.test.ts`
  switches them on to keep their rules tested. Its sweep speed and zones are changed by High Tension and three relics. The
  presentation times the sweep with `meterPosition` and sends the position on screen. Seeds:
  `drop = deriveSeed(seed, 'drop', round, dropIndex)`; the workshop's offers
  come from `'draft'` and `'shop'` streams keyed by the round they lead into (and the reroll
  count), so they are fixed for a seed and never share a drop's stream.
- Clearing a round pays `clearCash + cashPerUnusedDrop × drops left` and opens the workshop
  (`run/offers.ts`): three distinct draft parts (one free pick; the first workshop always
  offers a routing part, and each audit workshop offers physical routing if the board lacks it) and a shop of two unowned relics (never a shelved one, `SHELVED_RELICS`) and one part. A shop part is paid when it
  is placed, so cancelling a placement costs nothing.
- `turnMagnet` turns a placed Vane Magnet 45° clockwise (`core/facing.ts`), while aiming, in
  the workshop or while placing; a new magnet faces the nearer rail. The facing is part of the
  placement, so it is saved and reproduced like one.
- The Workshop preview and the next level both call `planHazards` in `run/hazards.ts`.
  `HAZARD_PLAN.sequence` gives one additional fixed hazard per level after the first, up to nine.
  Installed parts take precedence. The nearest legal fallback keeps later targets free where
  possible and breaks distance ties in socket order. Saved levels keep their existing layouts.
  Active hazard stacks reset when leaving the Workshop. A red-zone launch is always a dive.
- A Stitch Pair occupies both outer sockets of one row; placing anything on either socket
  removes the whole pair (`socketsFor`, `displacedBy`).
- `reorderGallery { from, to }` moves one card to another frame (the others slide along), while
  aiming, in the workshop or while placing; a drop in flight cannot be rearranged. It is free:
  it costs no cash and pushes no undo snapshot.
- State is immutable. Each purchase or placement pushes a snapshot; undo pops one, but keeps
  the gallery in the order the player last arranged it (`keepArrangement`): an undone sale puts
  the card back in its old frame. A reroll shows new stock and so clears the undo stack, as does
  leaving the workshop.
- Beating round ten wins the Contract; `continueEndless` opens a workshop into Endless
  rounds, whose quotas grow ×2.15 (rounded to 50) and carry no rule. `run/endless.ts` groups
  them in cycles on the boss cadence: `clearRewards` adds the cycle's Seal bonus and Workshop
  prize to Overkill's on a Closing clear, with the numbers in `content/contract.ts` (`ENDLESS`).
- The seed plus the command list reproduces a whole run. Recording that list in saves (for
  bug reports, replays and the "highlight one interaction" screen) is still to do.

### 4.8 Content as data (`core/content`, exists)

Parts, relics, hazards (`content/hazards.ts`, with the planting plan), rounds, economy and base scoring rules are typed tables transcribed from GDD
§4–6. Cabinets are data too (`core/cabinet.ts`): the planned second cabinet with offset rail
exits (GDD §12) is a new `Cabinet` value with `seam: { kind: 'offset' }`, not new code.
`content/boards.ts` names the boards a Contract can be played on and the cards each one leaves out
(`soldOn`). `openColumn` marks a column with no floor: a disc's first arrival there emits `wrap` and
puts it back in at the other end instead of landing. `sameSockets` says whether parts and Mint
inventions carry over between two boards.
`content/ladder.ts` holds the six difficulty steps. `RunState.rung` is the step (absent on the first), and
`termsOf(rung)` gives everything it changes: the closing columns, clear pay, hazard timing, goals and
Closing drops. Read those terms, never the step number, so goals and previews agree.
`content/unlocks.ts` says how each card is earned. `RunState.locked` is the list still locked when the run
began, and every offer asks `canDeal(run, id)`, which also covers the board's own list. A run without the
list (an older save, the daily board, a test) deals every card.
`RULES_VERSION` changes whenever a change alters outcomes for the same seed and inputs.

### 4.9 Saves (`core/save`, exists)

`{ schema, rulesVersion, run }` as JSON, written by the controller after every accepted
command. An optional `tilt` field holds the accepted stop and nonzero intervals
`[startExclusive, endInclusive, force]` until settlement. Pause and page exit flush pending
inputs. The journal contains no raw sensor readings. `decodeRun` checks the shape
and every id against the content tables and returns null for anything it cannot continue, so a
corrupt or outdated save is dropped rather than crashing the game. Closing prizes are checked
against the current rules but never drop a run: a prize the current quota no longer grants is
cleared, and a pending prize peg that is no longer offered goes back to the Workshop as Cancel
would. Schema 2 preserves the Endless depth of five-round winners and their pending workshops. An in-progress Contract continues under the current rules; the recorded
`rulesVersion` is for analytics and support. A resumed app shows the state after the last
committed drop; replaying an unseen drop on resume is still to do.

## 5. Presentation

### 5.1 `render/` (three.js)

| Module                                                                              | Status | Job                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stage.ts`                                                                          | exists | Full-window renderer with the cabinet hung in a painted sky (cropped to cover the window, never stretched): environment light, a low afternoon key light whose shadows rake across the glass, fill from behind and a sky-and-earth hemisphere; a multisampled render pass with no bloom (`EffectComposer`, kept to one full-size target), DOM label layer. Frames the board inside the HUD's `#board` slot with a view offset. Camera rig: idle sway, lean, trauma shake. `setFocus(point, zoom)` eases the framing onto a world point (the placement showcase) by blending the board view toward a zoom and pan computed each frame from the swaying camera (`focusView.ts`); reduced motion keeps it still                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `coords.ts`                                                                         | exists | Cabinet units to world space; frames the visible cabinet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `textures.ts`                                                                       | exists | Procedural canvas textures (the markings printed on the glass, the band's track lines, chip faces and edge, glow, shadow, beam, sheen, the painted sky and its clouds) with a fixed grain seed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `materials.ts`                                                                      | exists | Shared brass and pale enamel recipes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `cabinetView.ts`                                                                    | exists | Milky glass board (part transmission, so the band behind it is always in view as soft colour; it clears during a ride) with markings printed in ink, enamel rails with inked grooves that flare on a crossing, enamel caps, brass posts set through the glass (instanced) with part jewels and hit washes (a Chiral Bumper's jewel is split cobalt and vermilion; a One-Sided Peg is a vermilion ring with no post), tinted glass bins with colour strips, idle disc with aiming beam and soft shadow. Placement: socket rings (mint open, amber replaces a part), a hover ring with a preview of the part, and the Stitch Pair thread. The drop meter is a strip printed along the launch line (redrawn per drop: ticks, gold +1 notch, hatched red zones) with the idle disc riding it; the idle shows the drop a launch there would make (two or three discs side by side, a negadisc in a red zone). A struck peg lights its rim with a distinct shape and colour for each outcome (`fx/pegFlares.ts`) and, knocked by a disc, rocks in its socket away from the blow with a buzz on top. Parts and hazards with a reach are marked on the glass (`fx/pegMarks.ts`); hazard posts are tinted, and a Black Hole or Rift has a black jewel The bins' back glass, mist, glints and arch fronts are instanced, one batch per kind, with each bin's opacity and glow as instance attributes (`instanceTints.ts`, which patches a material's shader to read them). |
| `mobiusBand.ts`                                                                     | exists | The rest of the Möbius strip behind the board, half-twist across the back: cobalt enamel on one side and vermilion on the other with printed track lines, brass along both edges, and a tunnel of frames that twist with it and take the ghost's colour as it passes. Ghost rides round it for a crossing on a pale halo, with a chalk trail on the band, a light, and its silhouette thrown onto the glass as a shadow. Behind the board it is drawn only on a crossing (`bandReveal.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `bandReveal.ts`                                                                     | exists | What of the band shows. A small shader test drops each fragment whose line of sight passes through the board's window, whose edge lies behind the case's side walls, and `trim` leaves out the segments wholly inside it (their triangles run from both ends inward, so one draw range is enough). A crossing opens the window from both rails; a turned board shows everything                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `materialTwins.ts`                                                                  | exists | Gives each kind of object (mesh, instanced, tinted, batched) its own twin of a shared material, so three.js never swaps one material between shaders. A twin inherits live values from its source. Runs once, before the shaders are compiled                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `rehearsal.ts`                                                                      | exists | Draws the scene once with everything shown, into one pixel, so shaders, textures and shapes are ready before the first drop. Lights stay as they are: their number is part of every shader                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `boardReady.ts`                                                                     | exists | Says once when the board can be shown, which lifts the loading screen: on the first draw with its painting in, or after 2.5 s without it. The wait is a timer, because the stage stops drawing under a page or dialog                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `pegFinish.ts`, `pegPaint.ts`, `pegSculpts.ts`, `pegMachines.ts`, `machineBatch.ts` | exists | What each part's peg looks like. `pegFinish.ts` maps a part to its job and a job to its head (outline, ink, room for a machine); the board and the small DOM marks both draw from it. `pegPaint.ts` gives solids their colour and finish per vertex and holds the one material that draws them. `pegSculpts.ts` models the machine for every part and names its move. `pegMachines.ts` builds studs and heads, fits a machine to its head and poses a struck one                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `discsView.ts`                                                                      | exists | Chip with printed enamel faces behind brass bezels, an edge that is cobalt on its front half and vermilion on its back, and a rim nick; a Mint tier changes the bezel metal and the ring inlaid in each face, never the faces. Rolls as it moves; a face change is a real half-turn; a soft shadow under it on the glass and a trail in the colour of the face showing. A solid finish (the diving negadisc) paints the whole chip black with a dark rim Chips in flight are drawn one instanced batch per die piece across every chip in the air, and settled chips likewise per stack (`landedChips.ts`); a flying chip's own pieces stay on it, hidden, so the score rim's die swap and its transform keep working.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `chipMotion.ts`                                                                     | exists | How one PLONK moves on top of its simulated path: squash on impact, carried spin, the half-turn between faces, streak and lean, each on an exact damped spring. Pure, in radii and the drop's own seconds (`Playback.played`), so a hit looks the same at every speed; `discsView` poses the chip with it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `playback.ts`                                                                       | exists | Playhead in ticks, advanced by the (possibly slowed) frame time × 120; interpolates disc paths; emits ledger events as it passes them; `skip()` jumps to the end. The only place where presentation time meets simulation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `flights.ts`                                                                        | exists | Several drops playing back at once for the Mint, each in a lane whose disc ids never collide; lanes are reused when a chip lands                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `director.ts`                                                                       | exists | Ledger events to effects: peg and bin flashes, sparks, popups, shake (a pass through an open peg gets a scoring pattern without a physical knock). Stages the seam crossing (slow motion, backlit board, band ride, paired rail flashes). Owns the playback speed factor. A calm mode for the Mint drops the ride, slow motion, washes, shake and score popups. A Black Hole fling flashes and throws violet sparks; a Rift ejection flashes crimson and labels the negadisc                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `fx/particles.ts`                                                                   | exists | Sparks as soft flecks of colour in one `Points` draw call: bursts, streaks, rings                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `fx/pegFlares.ts`                                                                   | exists | Two instanced quads per peg. The crown traces the impact around the icon while the glass marks the recorded reward, penalty or refund. Reduced motion fixes the pattern in place. Both layers share their state and clear on a drop reset.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `fx/pegMarks.ts`                                                                    | exists | Marks on the glass round pegs whose rule reaches past the post, one instanced quad per peg drawn by a small shader under the discs: a Vane Magnet's arrow with chevrons streaming the way it pushes, the spiral a Black Hole or Rift pulls with (a Rift's turns the other way, ragged) round a dark core, and a hatched ring round a Rust or Leech Peg. A Black Hole and a Rift also get a tilted accretion ring turning round the post (its colour buffer exists from the start, so the first one builds no shader). Still under reduced motion                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `focusView.ts`                                                                      | exists | Pure framing maths for `stage.setFocus`: a point's offset from the camera axis in pixels, the board pan that centres it at a zoom, and the ease                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `fx/spotlight.ts`                                                                   | exists | The placement showcase's pool of light: one full-screen triangle drawn last that dims the board outside a circle round a world point, with a thin gilt rim. The circle closes in from wide as it fades in (fades in place under reduced motion). Hidden, and not drawn, when idle                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `fx/popups.ts`                                                                      | exists | DOM score popups over the board, capped and self-removing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `fx/motes.ts`                                                                       | exists | Pale dust in the light round the cabinet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `galleryVitrine.ts`                                                                 | exists | The gallery's frames over the board (DOM cards in brass housings). Rearranging between drops: drag along the rail with neighbours sliding, long-press to lift and tap to trade, or Enter and Shift+arrows; presses are hit-tested through the live board. Brass end caps show the reading direction (blue › left, red ‹ right); during playback the cards answering one event light in reading order. A card's showcase features it: the other frames dim themselves (they are DOM over the canvas, so the spotlight cannot)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `picking.ts`                                                                        | exists | Nearest peg to the pointer in screen space (projected centres, so it works however the board is framed). The accessible socket list (GDD §8) issues the same command                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `prefs.ts`                                                                          | exists | The live presentation preferences (reduced motion, popups, flashes), shared by reference so a settings change applies on the next frame                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `perfOverlay.ts`                                                                    | exists | `?perf` only (loaded on demand): per-frame interval, the frame's own code split into update, draw and labels, main-thread time after the frame, shader compiles and long tasks outside frames (p50, p95, worst over about four seconds of gameplay frames; `perfRecorder.ts` keeps the numbers), the whole frame's draw calls and triangles, pixel ratio and GPU name, with switches for glass transmission, shadows, the multisampled pass and a lower pixel-ratio cap, to measure the reference phone on the device itself                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `looks/`                                                                            | exists | The coats, beam and grade laid over the board. `looks.ts` ties them together and passes on landings, the round's state and the quality step; `finishes.ts` wears reeded glass and pearl on the board's and chips' own materials (the replay's board wears them too), from the maps `relief.ts` (pure) bakes; `beam.ts` lights the catcher one lands in; `grades.ts` (pure) bakes the colour tables that `gradePass.ts` samples inside the output pass                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

Effects randomness (sparks, shake, motes) uses `Math.random` here and never touches a drop's
stream. Reduced motion keeps the camera still, drops particles and the band ride, and shows a
crossing as both rails flashing at once.

Nothing may build a shader mid-drop. three.js compiles a material's shader for the number of
visible lights and for each instanced mesh's attributes, so the set of visible lights never
changes during play (an effect light stays in the scene at zero intensity, as the Möbius band's
shared ghost light does), an instanced mesh that is coloured later allocates `instanceColor`
when it is made (a peg batch that takes tints is a `TintedPegInstances`, the only kind with
`color()`, and allocates its colour buffer when built), objects that appear later exist hidden from the start (the showcase's spotlight), and a material swapped in
later (the motif collars' plain finish) is worn by a hidden object from the start. `stage.warmShaders()`
gives each kind of mesh its own twin of a shared material (`materialTwins.ts`), compiles everything in
the scene, hidden objects included, at the end of setup, and draws it all once into a single pixel
(`rehearsal.ts`), because a shader's first draw costs as much again as compiling it.

The room is lit, so nothing is drawn as added light: glows, flashes, trails and sparks use
normal blending (a wash of colour, or a shadow), because additive light vanishes on a pale
background. The board is a slab of glass with `transmission`: three.js renders the opaque scene
once more into a texture, and the glass shows it softened and tinted. Anything seen through
the glass must therefore be opaque (the band, its edges and frames, the posts), and the glass
writes no depth, so washes behind it (the ghost's halo and trail, the tint behind the band)
still draw over it. Chips are drawn 0.02 world units larger than their collision radius and
post caps 0.02 smaller, so contacts look exact.

Contract playback and Mint flights use `dropTracks.ts` to sample the same paths. On a bin
event the chip rests on the glass at its final position, constrained to the awarded cell.
Settled chips stay visible until the next launch or a mode change.

Text on the board (bin labels, popups) is DOM positioned over the canvas: sharp at any
pixel ratio and styled with the HUD's CSS. Budgets: 60 fps on the reference phone, instancing
for repeated meshes, pixel ratio capped at 2 and at about 4 megapixels, 1024 shadow maps on
coarse-pointer devices. During sustained slow play the renderer first lowers the resolution
of transmitted glass, keeps the peg posts as shadow casters in place of intricate caps and
swaps the motif collars' clear lacquer for the same metal without it.
A further step substitutes translucent panes for the cabinet and Mint glass, puts away the cover's
pearl film, and caps the pixel ratio at 1.5, since every full-screen pass scales with its square. Chip shadows
stay live. Quality recovers in stages after sustained smooth frames. The manual profiling
panel keeps control of its own settings. Presentation quality cannot change outcomes.

### 5.2 `ui/` (DOM)

Each module is plain DOM, `mount(root, handlers) → { update(model) }`, with no framework; the
models are built in `app/models.ts`, so `ui` imports only `core`.

| Module            | Job                                                                                                                                                                                                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `hud.ts`          | Pause button, round plate (R1 of 10) and name, drops as pips, cash, 1×/2× speed; rule badge (the Parity Audit badge turns green once a disc crosses); segmented quota meter; labelled chips × mult = payout cells; relic tray; `aria-live` status                                                            |
| `aimBar.ts`       | The drop meter (a Contract) or the chute keys (the Mint), and the Drop / Skip key with its keyboard hint. The key takes the colour of the zone under the marker and wears a ×2 or ×3 badge for the discs in the drop; the label never changes while the marker sweeps, so the meter never resizes under it   |
| `workshop.ts`     | Workshop panel (draft, shop, reroll, undo, start) and the placement bar with the accessible socket `<select>`. Each card is a button that opens its sheet (`lotSheet.ts`). The shelves are rebuilt on every update, so motion is keyed to the slots that changed                                             |
| `workshopArt.ts`  | A flat SVG picture for every part, relic and disc that shows its effect with the board's pieces (discs, jewelled pegs, slabs, rails, coins; dotted paths, solid arrows). Used on workshop cards, codex rows, the placement bar and the relic tray. Part jewels match `render/palette.ts` (`app/art.test.ts`) |
| `menu.ts`         | Title screen over the live board: the place's name, one tap to enter, what is waiting there, and the bar between PLÖNK, the Mint and the Shöppe. `titleTurn.ts` (pure) is the turning spring; `titleSwipe.ts` reads the finger                                                                               |
| `mint.ts`         | The Mint: bank, rate and level bar on top; under the board the rack (drag a chip onto one of its tier, or tap one then the other, to merge), Buy chip, Merge, an upgrades drawer and the Contract button; the return screen's body                                                                           |
| `modal.ts`        | Dialog stack: focus in and back, Tab kept inside, Escape closes; `confirm()` for replace and abandon                                                                                                                                                                                                         |
| `screens.ts`      | Dialog bodies: settings, help with a codex of parts, relics and rounds, records, pause, and the end of a Contract with stats and a tip                                                                                                                                                                       |
| `bootScreen.ts`   | Holds setup until the loading screen in `index.html` has been painted, lifts it once the stage has drawn the board against its painting, or says that the board could not start                                                                                                                              |
| `cardAlbum.ts`    | The Card Index: pockets by kind and rarity, shadows for missing cards, and the dialog a card is lifted into. `app/album.ts` records what has been played with                                                                                                                                                |
| `dailyPage.ts`    | The daily board's opening page and result.                                                                                                                                                                                                                                                                   |
| `lotSheet.ts`     | The sheet a shop card is inspected on: a lit alcove, its rules, arrows through the rest of the shelf, and what follows a purchase. `workshop.ts` gives it the cards and what taking one does                                                                                                                 |
| `cardFlight.ts`   | Cards that travel: shelf to hand and back, on to the gallery frame, placing bar or next level (whose place it reads every frame, since the camera may be moving it), and the reroll's gather, riffle and deal. Copies take no input, so nothing waits for them; reduced motion skips them                    |
| `cardText.ts`     | A card's summary with its figures inked by what they pay and one rule to a line. It adds spans only, so the words are the card's own                                                                                                                                                                         |
| `cardHold.ts`     | Any printed plate held in the hand: finger or phone tilt, light and depth. `cardLean.ts` (pure) is its spring and the grip that phone tilt is measured from                                                                                                                                                  |
| `cardMotion.ts`   | Asks an iPhone for tilt from a tap, and remembers the answer. `motifCoat.css` dresses a card in its motif                                                                                                                                                                                                    |
| `announce.ts`     | Round intro banners, settle stamps (Round cleared, Out of drops, Contract complete) and toasts                                                                                                                                                                                                               |
| `pegShowcase.ts`  | The showcase placard at the foot of the board, for a new peg or a new card: medal (pegs only), "New peg · Rare" or "New Savant · Legendary", name, picture, what it does, its stamp or what its example sets up, and the example line once it acts. Live region with Replonk and Next                        |
| `clipStudio.ts`   | Share clip: records one PLONK's replay (`HistoryView`) to a portrait video, then shares or saves it. `clipPlan.ts` fits the journey into the clip's length and picks a format; `clipFrame.ts` letters each frame                                                                                             |
| `titleScatter.ts` | Breaks the title's lettering into dots that fall onto the pegs                                                                                                                                                                                                                                               |
| `tallyShow.ts`    | Counts a drop's score over the board; `tallySteps.ts` (pure) orders the parts from the settled drop                                                                                                                                                                                                          |
| `screenFlash.ts`  | Tints the screen in a face colour from one edge during a crossing (multiplied, like ink)                                                                                                                                                                                                                     |

`styles.css` holds the whole look: a dark gallery round a painted sky (design-log.md, "A painted
sky, not a neon void"). Warm umber placards, plaster-white ink, gilt hairlines, and keys with a
solid bottom edge that goes down when pressed; the one action on a screen is a plaster key. No
glows and no neon. Three faces, one job each (`--display`, `--body`, `--mono`): EB Garamond, an
open book serif in the spirit of Byrne's Caslon, sets the wordmark, names, book pages and big
figures at regular to semibold weights, upright; Archivo sets
labels and prose; JetBrains Mono sets counters and keycap hints. Counters carry
`font-variant-numeric: tabular-nums` so a digit rolling over never shifts the number beside it.
The font files ship with the game. Colour is pigment and carries meaning only: the sky (cerulean,
the `--cobalt` tokens) for chips and the falling face, the earth (terracotta, the `--vermilion`
tokens) for multiplier and the rising face, apple green for money and go, brass for the Mint's
currency and relics, gold leaf for what a drop pays, crimson for danger. The faces appear where
they mean a face, never as decoration.

`cardPlate.css` is the one exception to "no glows": rarity. Every card plate (Shoppe shelf, pack
reveal, the Mint's Peg Pack, the relic vitrine) is struck in its rarity's metal, and only Rare
and above get film, glitter or an aura (design-log.md, "Struck plates and glass medallions"). The
type colour still prints the name ribbon. Its animations are transforms and opacities on their
own layers and stop under reduced motion.

Controls are at least 44 px and keyboard play works throughout (GDD §8): Space (or a tap on the
board) stops the drop meter or skips, arrows choose a socket (or the Mint's chute), Enter places,
Escape pauses or cancels a placement. On wide
screens the workshop sits beside the board instead of below it.

### 5.3 `audio/` (exists)

`music.ts` schedules the bed under a drop a quarter second ahead, from the frame loop, so a pause
lets it run out. `sound.ts` voices its notes on a separate bus. Staged moments (`app/showtime.ts`) and
the last PLONK's finale (`app/finale.ts`) read the live tally and only change playback speed, light and
camera.

`sound.ts` synthesises everything with oscillators and filtered noise, driven by ledger events
as they play: pentatonic plucks pitched by peg and panned to it, a two-note seam phrase that
travels from the exit rail to the entry rail, a bin clack, coins for cash, a struck-bar ring for
a Minimalist motif, a down-and-up glide for a Wormhole warp, a crack and scattered shards for a Glass
Peg, and a ticket punch on settlement (GDD §8), plus UI cues. Every voice plays in one shared
room: a convolution reverb whose impulse is generated at start-up (stereo noise that decays and
darkens), so it costs no download and a fixed amount of work however busy the drop. Each voice
says how much of it goes to the room: the crossing and verdicts the most, the bin clack and
hazards little, interface clicks none. The event switch is exhaustive, so a new ledger event
does not compile until it is given a sound or a deliberate silence. It has a voice budget,
starts on the first user gesture, and reads the sound and volume settings live. Demo drops
behind the menu are silent. Reduced motion leaves sound whole: an accent plays its full phrase,
and only the vibration paired with it is cut to one pulse. Music is still to do.

`haptics.ts` uses the browser’s Vibration API for player launches and Contract playback. Gold and echoed hits have double taps. Cash, multiplier, chip and jackpot catches have distinct rhythms. Higher-priority events can interrupt a light tap. Each pattern reserves a quiet gap in real time, including at higher playback speeds. Skip, pause, leaving the page and turning Vibration off cancel an active pattern. The catcher face recoils locally on impact when full motion is enabled. Mint and demo drops leave the motor idle.

## 6. `app/`

- `daily.ts`: the daily board's own save (`daily/v1`), its one try, streak and share text. Boards come from
  `core/run/daily.ts`; `RunState.daily` holds the day and goal, and `runQuota` reads that goal.
- `controller.ts`: the only place Contract commands run. UI handler → `dispatch(command)` →
  `core` step → save (or delete the save when the Contract is lost) → records.
- `mintController.ts`: the same for the Mint: `mintStep` → save (`mint/v1`).
- `mintModels.ts`: pure builders from Mint state to the Mint's UI model (bank, level bar,
  rack, prices and offers, records lines). Unit-tested.
- `models.ts`: pure builders from run state to UI models (HUD, workshop, sockets, end screen,
  tips, records). Unit-tested.
- `pegShowcase.ts` drives the close-up, the links and field, and the half-speed example on
  the player's pegs. The search uses one plain PLONK from the preview stream per attempt.
  Replonk rewinds the presentation and reuses the same result. Next releases the hold and
  pulls the camera back. Peg motifs use the same controls to show the 3D rim fitting over
  the old peg. Only the view changes during fitting, and closing always restores the saved
  finish. Shares `abilityCue` with the Field Guide's demos. Unit-tested with a fake host.
- `hazardLinks.ts`: which coming hazards a peg answers, and the words for it: a guard peg blocks
  a hazard beside it, a Quotient Peg reverses or calms one, and Aegis sends its shield with the
  PLONK. Placing, moving and the close-up all read it, and the close-up's preview drop then
  carries the coming hazards, one step short of their penalty. Checked against the simulation.
- `relicShowcase.ts`: the same showcase for a card just taken (bought, picked from a pack or
  claimed as a Savant), on the same timeline: camera in on its gallery frame, then out to the
  whole cabinet for an example drop. The example has the player's pegs and this card alone, with
  what the card reads from the run as the next level opens (board memory, last path, its own
  setting); two chips, a gold notch, the last drop, the next level's hazards or the whole gallery
  only for the cards that need them (`relicStage`), said on the placard. A card that moves chips
  falls back to a plain stretch from launch; Workshop and meter cards get the placard alone.
- `offThreadSearch.ts`, `showcaseJob.ts`, `showcaseSearch.worker.ts`: both showcases' example
  searches run in a worker, posted as plain data (`ShowcaseJob`), so the camera move never
  waits on a preview drop. With no worker, or after one fails, the same search steps on the
  main thread one preview drop per frame. The search is pure, so the example is the same.
- `tilt.ts` manages opt-in motion permission, orientation, recentering and touch and key input.
- `settings.ts`, `records.ts`: device settings (steering, speed, motion, flashes, popups, sound, volume)
  and lifetime bests, stored through `platform/storage.ts`.
- `ladder.ts`: which difficulty steps are open on each board, from the marks in `records.ts`.
- `unlocks.ts`: cards just earned, cards ready for the next run and the closest ones left. The controller
  gives a new run its `locked` list from the records.
- `main.ts`: wiring and screen flow: title screen → the Mint (home) → Contracts, which return
  to the Mint. In a Contract the screen shows a `shown` run that lags the committed one while a
  drop plays: the HUD catches up when the disc lands, then a stamp, then the workshop or the
  end screen. A continuing drop shows the applied delta and remaining objective on the same
  board as a clear. Dismissing that summary resumes the meter without dispatching a command or
  removing landed chips. Pause freezes playback and effects and also opens on `visibilitychange`. In the
  Mint the app runs the hopper's timer and issues `drop` commands; the bank on screen is the
  committed one less the brass of chips still in the air and of a return screen not yet
  collected. While the Mint is on screen the app saves the time (`seen`) every 10 seconds,
  when the tab is hidden and when leaving; on entering the Mint or coming back to the tab it
  sends `collectAway` with the time and shows the return screen if it paid. Behind the title screen, the board
  plays demo drops on random seeds that no Contract uses. `?seed=N` in the URL fixes the seed
  of the next new Contract. While aiming or in the workshop the board takes taps: one near a
  Vane Magnet (picked like a socket, among magnets only) sends `turnMagnet`; any other tap
  launches while the meter runs. The round banner names the hazards the house planted.

## 7. `platform/` and `meta/`

The game is free-to-play (design-log.md), following GDD §9-10: free entry and cosmetic
purchases. Ads are on hold. Platform services are interfaces first, one implementation per
target.

| Service   | Web now                                               | Later                                                                                              |
| --------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Storage   | `localStorage` (JSON), `platform/storage.ts` (exists) | IndexedDB, or native storage through a wrapper                                                     |
| Clock     | `Date.now`                                            | Rollback-aware time for the Night Mint (GDD §7)                                                    |
| Analytics | Console or no-op                                      | A provider, with the GDD §11 event list                                                            |
| Ads       | None                                                  | Rewarded Mint claim (GDD §9) through a mediation SDK with a consent flow; needs the native wrapper |
| Purchases | None                                                  | One cosmetic cabinet finish, then the Machinist's Case (GDD §9); store APIs via the wrapper        |

The Mint (design-log.md, 2026-12-04) lives in `src/meta/` and depends only on `core`; its
numbers are in `core/content/mint.ts`. `meta/mint.ts` holds one serialisable `MintState` (the
board, chute, bank, lifetime brass, the rack as a tier per slot, upgrade levels, when it was
last on screen, stats) and the pure `mintStep(state, command)`:

| Command                          | Does                                                                    |
| -------------------------------- | ----------------------------------------------------------------------- |
| `drop(slot)`                     | Simulates the slot's chip on the Mint stream and banks its brass        |
| `selectChute`                    | Picks the hopper's chute                                                |
| `buyChip`, `buySlot`             | A Bronze chip into the first empty slot; one more slot                  |
| `upgradeHopper`, `upgradePolish` | Shorter hopper interval; more brass per drop (each opens at a level)    |
| `upgradeShift`                   | Night shift: an hour more of brass earned away                          |
| `seen(now)`                      | Records that the Mint is on screen at `now`                             |
| `collectAway(now)`               | Pays for the time since it was last seen (once), and records `now`      |
| `merge(from, to)`                | Two chips of a tier become one of the next in `to`, if the level allows |
| `move(from, to)`                 | Swaps two slots                                                         |

The Mint never reads a clock: the app owns the hopper's timer and which chips are in the air
(presentation state), and passes the time in with `seen` and `collectAway`. Brass earned away
is the on-screen rate × the time away (capped) × 50%. The rate comes from `calibrate`: the
mean of 400 drops down the current chute on the calibration stream (payouts are heavy-tailed,
and the rare big drops carry much of the mean, so none are left out; measured in a worker and cached for the current board and launch count) and their mean flight time; the hopper drops one chip per interval unless too few chips
are back from their last flight. A save from before away earnings loads with `seenAt` 0, which
starts the count on the next visit. `meta/mintSave.ts` encodes and validates the save.
The main thread applies a worker return only if the same Mint and starting timestamp are still current.
A charged Contract start publishes its Mint and run snapshots with one storage write. Subsequent
writes for each save use independent slots in the same generation. Older saves remain readable.
Nothing in `meta` reaches a Contract. Purchases, when they come, grant cosmetics through `meta`,
recorded against a claim id so an interrupted claim is credited exactly once (GDD §9).

## 8. Testing and tooling

- Unit tests sit next to the code (`*.test.ts`, Vitest, Node environment).
- Golden tests: RNG values, the GDD §4 worked drop (221), fixed-seed drop results. Invariant
  tests over hundreds of drops: ledger arithmetic, face parity and landing row, pulse limits,
  Stitch release conditions, the Parity Audit (including an Inverter-only drop), One-Sided Pegs
  (cobalt passes without bouncing, vermilion bounces), caps. `core/rules/parts.test.ts` checks
  the Chiral Bumper's kick for each face.
- `npm run balance` (`tools/balance.ts`) runs `simulateDrop` over N seeds per chute and prints
  the GDD §2 table. Flags: `--cabinet starter|prototype`, `--seeds`, `--span7` (outer-peg spacing
  of the 7-peg rows).
- `prototype/harness.mjs` replays the original prototype headlessly with the GDD's seeded
  generator and reproduces its §2 table exactly. The TypeScript port should match those
  distributions (not exact values: tick rate and streams differ) before balance changes land.
- CI runs typecheck (both configs), lint, format check, tests and build on pushes to `main`
  and on pull requests.

## 9. Build order (GDD §12)

**Milestone 1: prove the twist**

1. ~~`core/sim`: port the prototype's physics at 120 Hz, seam crossing, bins, caps.~~ Done,
   with gravity following the face and top bins.
2. ~~`core/rules`: all parts and relics, separate crossing and gate counters, Parity Audit reads
   physical crossings.~~ Done.
3. ~~`tools/balance`: the opening-drop table from the new core.~~ Done.
4. ~~`core/run`: the Contract step function with quotas, draft, shop, reroll, placement and
   undo.~~ Done, with Endless.
5. ~~`render/playback`, `discsView`, `fx`, the band and the crossing sequence~~ (done); the
   end-of-drop strip with queued destination, face glyph and event log (GDD §12, first ticket).
6. ~~Workshop UI; Stitch Pair placement with its lit thread and two-socket preview.~~ Done.
7. ~~Save and resume~~ (done, with settings, records, menu, pause, help and audio); a scripted
   teaching drop that works with rising discs.

**Milestone 2: a board worth keeping** — ~~the Mint as the home screen: hopper, chips and
merges, upgrades, levels, saves~~ (done); brass earned while away; stamping a Contract's board
into the Mint; turning the band (prestige).

**Milestone 3: mobile vertical slice** — native wrapper, accessible socket list, verified
offline accounting, device profiling.

**Milestone 4: commercial soft launch** — rewarded Mint claim with consent, one cosmetic SKU,
analytics and the no-offer control group.

## 10. Open decisions

| Decision                          | Default until decided                                   | Affects              |
| --------------------------------- | ------------------------------------------------------- | -------------------- |
| Top bin values                    | Bottom row mirrored left to right                       | `core/cabinet.ts`    |
| Opening balance with rising discs | Prototype geometry; edges are now the weakest opening   | Content numbers only |
| Teaching drop (GDD §3)            | Undecided: an edge drop no longer beats the first quota | Tutorial             |
| Native wrapper                    | None until the mobile vertical slice                    | `platform`           |
| UI framework                      | None; Preact if the workshop needs it                   | `ui`                 |
| Audio library                     | None; Tone.js, loaded on demand, if music needs a clock | `audio`              |
| Interface vocabulary              | GDD terms (chips, multiplier)                           | UI strings           |

Settled: free-to-play, flipped discs rise, pulsed Parity Amplifier gives base points. See
[design-log.md](design-log.md).
