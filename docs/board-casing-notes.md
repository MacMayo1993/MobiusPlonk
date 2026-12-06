# Board, case and band: working notes

Scratch notes for the cased-board work, written to be handed back in a later session. Decisions
that have settled live in [design-log.md](design-log.md); this file is the part that has not.

## How the pieces relate

The board is the front face of one object. Three files build it:

| File                    | Builds                                                             |
| ----------------------- | ------------------------------------------------------------------ |
| `render/cabinetView.ts` | The case, the glass slab, the cover pane, pins, bins, the cavity   |
| `render/mobiusBand.ts`  | The band, the casing tube round it, the border rails, the interior |
| `render/materials.ts`   | `caseMaterial()`, the one plate every black surface is made of     |

**Dimensions derive, they are not typed twice.** `cabinetView` exports `CASE_BACK`, `CASE_FRONT`,
`CASE_RIM` and `RAIL_HOUSING`; `mobiusBand` builds the band's mouth from them, so the two meet by
construction:

- `z0 = (CASE_FRONT + CASE_BACK) / 2` — the mouth sits on the case's own depth
- `FRAME_DEPTH = (CASE_FRONT - CASE_BACK) / 2` — the tube is exactly as deep as the case
- `caseLip = halfWidth + CASE_RIM` — the casing's rim matches the board's rim
- `halfWidth = frame.worldHeight / 2` — the band is exactly the board's height, flush with its slot

Change a case dimension and the band follows. That property is the point; keep it.

## The rule that cost the most time

**Surfaces that should look joined must overlap or clear each other. They must never meet
exactly.** Two coplanar surfaces fight pixel by pixel as the camera sways, which shows up as
grain, mottling or a transparent surface drawing over an opaque one.

This was rediscovered four times in a row, each time one layer further in:

1. Tube mouth flush with the rail housing's outer face → grain where glass met black
2. Tube walls at `caseLip` / `FRAME_DEPTH`, which are the case's own surfaces → glass over the border
3. Glass inset by exactly `railT`, which is the rim's inner face → mottling again
4. Fixed by a named `CLEARANCE`, so the glass clears the rim rather than landing on it

Subtracting a neighbour's thickness gets you to its boundary, not past it. The mouth is also
buried inside the rail housing (`RAIL_HOUSING * 0.35`) rather than sitting on its face.

## Tried and rejected

| Approach                                         | Why it failed                                                                     |
| ------------------------------------------------ | --------------------------------------------------------------------------------- |
| Opaque casing tube round the band                | Walls turn with the twist, so it hid the band wherever the open face pointed away |
| 36 discrete tunnel frames                        | Read as loose boxes floating beside the board, not as one enclosure               |
| Narrowing the band to stop the casing poking out | The band was already flush; the poke-out was uncapped tube ends                   |
| Stabiliser beams ringing the casing              | Merged with the rails and stood past the enclosure                                |
| Stabiliser beams inside the tube                 | Lost against the band                                                             |
| Stabiliser beams as window-frame bars            | Closest, but dropped at request — the board reads better without them             |

## Open

- **Grazing-angle transparency.** The glass tube blends softly where it is caught edge-on at its
  top and bottom curves. Not z-fighting: double-sided glass with `depthWrite: false`, so several
  surfaces blend along one sightline. Two clean fixes, each with a cost — turn depth-writing on
  (crisp, but it occludes the band at some angles), or drop the tube's far wall (one layer in any
  sightline, but the back of the tube goes).
- **The interior.** Floor and ceiling take the loop's footprint (inside the band's centreline,
  closed across the far straight) with ribs running front to back. A back wall behind the twist,
  in the casing's teal glass tone (upright ribs read as a separate object), closes the gap where the band goes edge-on; it overhangs the floor's level
  (more below than above) so the ribs run to the floor's edge. Running the floor on to the wall
  made it climb the twist's gap in perspective. All three are `interiorMaterial()`, a shade lighter than the black case. Board-wide
  panels left wedges of room by the corner bins; an earlier oversized pass projected as wings.
  Glass rests at transmission 0.55 with a grey tint (`GLASS_TINT`) so the interior shows softly.
  White frosting is lit at about twice full strength and saturates, so a dark interior read as
  white and then snapped to black on a ride; three.js scales transmitted light by the same colour,
  so a ride lerps the tint back to white. Judged at desktop size only.
- **Loop depth** is `LOOP_DEPTH` in `cabinetView.ts` (6), chosen so the far straight's lower edge
  sits just under the bottom peg row; its upper edge runs behind the top bins. At 13 it read as an
  impossible object; 9.5 put the lower edge above the bottom pegs.
  The back wall (`backWallZ`), the crossing wash and the ghost-shadow lamp all follow it.
- **The band's edge at the twist.** A Möbius strip passes through zero width somewhere, so a
  hairline at board centre cannot be removed. The casing around it is tapered to nothing there,
  which is what killed the thick grey bar; `taper(s)` is the dial if the pinch looks too severe.
- **Phone portrait is unverified.** All of this was judged at 2400px. Components do not reflow
  below 960px, but nothing has been seen at 390px.
- **No perf profiling.** The cover pane deliberately carries no transmission, because a second
  transmissive layer costs another full scene pass. That is reasoning, not measurement.

## Two traps that are not in the code

- **Vite HMR wedges on this file.** Editing `mobiusBand.ts` can leave a stale module calling into
  something just deleted, throwing every frame until the renderer locks up and takes the dev
  server with it. A clean `vite build` tells you whether the code is actually fine. Restart the
  server rather than hunting the source.
- **Canvas textures minify away.** Anything under about 4px on the 2048-tall `etchTexture` canvas
  vanishes on screen. The original dot field was never visible for this reason, and both the
  ruling and the distribution curve had to be drawn far heavier than they looked in the canvas.
