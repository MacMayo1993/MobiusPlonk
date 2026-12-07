# Where PLÖNK still reads like Balatro

An audit of mechanics and words that a Balatro player would recognise, ranked by how strongly
they read as borrowed, with what to do about each. Nothing here is decided: each item needs a
design-log entry before the rules change.

## Done so far (rules 0.36.0)

- **The gallery reads both ways.** Balatro scores jokers strictly left to right. Here a blue PLONK
  reads the gallery left to right and a red PLONK right to left, so arranging cards is a
  question about which face lands last. That is native to the band and has no Balatro analogue.
- **Positional relics** (Frontispiece, Colophon, Hinge) pay for where they hang relative to the
  reading direction. Ditto Mark repeats the card read before it, which is close to Blueprint
  (see item 3).
- **Internal wording.** `joker-*` CSS classes are now `catalog-*`, `.is-plate` and `plate-rail`.
  Comments, a test name and the README no longer call features "Balatro-style". The design log
  keeps its 2026-12-05 line about building "the way Balatro builds jokers", because the log is a
  record.
- **Renames.** Dusk Lamp is **Curfew Lamp**. The stages are **Preview, Gala and Closing**. The
  Salon's Vouchers are **Patronage**. The internal id `duskLamp` is unchanged so saves load.
- **PLONKS.** The score and the thing you drop are both PLONKS: "+20 PLONKS", "the last PLONK to
  land". Chips, points, discs and coins are gone from the screen. `addChips`, `disc` and the
  other identifiers keep their names for now.
- **Stamps are Motif cards, styles of art and mathematics** (rules 0.36.0). Each pays the way its school
  sees the board: Euclidean pays more on a PLONK that has never crossed a rail, Surreal is a
  plain peg reversed, Abstract multiplies most on a bare peg, Renaissance pays more for a red
  PLONK reborn through the twist, Fractal repeats the peg at half and quarter size, Minimalist
  pays when its neighbours were struck and it was not. Negative (briefly Annex) is
  **Non-Euclidean**: the gallery holds more inside than out.

## 1. PLONKS × Mult (strongest)

The score is still `PLONKS × mult`, and the HUD's second cell still says **Mult**. Renaming chips
to PLONKS removes the first word a Balatro player would recognise, and the chip/score ambiguity
with it, but the formula and its second half are unchanged.

Options, in order of how far they move:

- **Rename Mult.** For example **Twist**, **Gain** or **Ratio**. Card text, HUD, receipt and help
  change; `addMult` in core can stay until a quiet refactor.
- **Make the two halves come from different places.** For example PLONKS come from pegs and
  the multiplier comes only from rail crossings and bins. Then the formula describes the band
  (score while falling, multiply while crossing) rather than a poker hand.

A side effect to watch: a part's top rank is also called **PLONK** ("PLONK card", "PLONKed"), so
the word now names the piece, the score and the rank.

## 2. Motifs, formerly stamps (mostly resolved)

| Style         | Effect                                                   | Balatro it replaced           |
| ------------- | -------------------------------------------------------- | ----------------------------- |
| Euclidean     | +40 PLONKS per hit before any crossing, +20 after        | Foil edition                  |
| Surreal       | Plain peg reversed: blue adds mult, red adds PLONKS      | Holographic edition           |
| Abstract      | ×1.35 mult on a bare peg, ×1.15 with a part              | Polychrome edition            |
| Renaissance   | +$1 per hit, +$2 from a red PLONK                        | Gold Seal                     |
| Fractal       | Peg scores again at ½ and ¼ size                         | Red Seal (retrigger)          |
| Minimalist    | ×1.3 at drop end if neighbours were struck and it wasn't | Steel card                    |
| Non-Euclidean | Card only; opens an extra gallery frame                  | Negative edition, same effect |

Each style now reads the board (faces, crossings, parts, neighbours) rather than paying a flat
amount, so none matches its old Balatro counterpart. What is left: Non-Euclidean's effect is
still one more slot, Abstract is still a per-hit ×mult, and shop parts arriving with a motif
still mirror editioned jokers in the shop.

## 3. Cards that echo specific jokers

| Card           | Effect                                     | Echoes                                    |
| -------------- | ------------------------------------------ | ----------------------------------------- |
| Curfew Lamp    | ×3 mult on the last drop                   | Acrobat (×3 on final hand); was Dusk Lamp |
| Sugar Peg      | +120 PLONKS, loses 15 per drop, dissolves  | Ice Cream (+100 chips, −5 per hand)       |
| Monolith       | Gains ×0.15 each install, upgrade or motif | Hologram (gains ×0.25 per card added)     |
| Ledger Peg     | +4 PLONKS per $ held                       | Bull (+2 chips per $)                     |
| Glass Peg      | ×2 mult, 1 in 6 to shatter                 | Glass card (×2 mult, 1 in 4 to break)     |
| Even / Odd Peg | Pays on even / odd contacts                | Even Steven / Odd Todd                    |
| Tracing Peg    | Copies the part to its right               | Blueprint                                 |
| Ditto Mark     | Repeats the card read before it            | Blueprint / Brainstorm (new this pass)    |
| Fuse Peg       | ×2 mult, burns out after 3 drops           | Decaying jokers (Ramen, Seltzer)          |
| Full House     | Fourth distinct bin in a round             | Poker hand name                           |

The first four are the closest: same trigger, same shape, similar numbers. Suggestion: change
the trigger to something physical (Curfew Lamp could pay on the drop's last landing rather
than the stage's last drop; Sugar Peg could dissolve per hit rather than per drop), and rename
Full House. Copy effects are common across the genre, but two copiers plus Ditto Mark
is a lot; keep Ditto Mark only if its direction rule earns it, otherwise fold it into Tracing
Peg.

## 4. Run structure and economy

- **Stages.** The stages are now Preview, Gala and Closing (were Opening, Raise and Showdown,
  poker words, and Balatro's name for its final bosses). The shape is still Balatro's: three
  escalating targets per round, with named bosses on rounds 5 and 10, is the small / big / boss
  blind ante. Consider two stages, or a quota that rises per drop instead of per stage.
- **Clear pay.** $4 plus $1 for each unused drop matches Balatro's blind reward plus $1 per
  remaining hand. Suggestion: pay for something the board does (crossings, distinct bins,
  PLONKS that land on their own face).
- **Shop.** Reroll at $3 rising $1 each time, selling for half the price, and Endless after
  the win are Balatro's numbers and rules. Each is fine alone; together they read as copied.
  Suggestion: a fixed reroll count per workshop, or reroll by sending a drop's worth of PLONKS
  back through the hopper.
- **Salon.** The "Collector's Peg Pack Folio" (open a pack, pick one of three) is Balatro's
  booster pack. The Salon's Vouchers are now Patronage.
- **Collection.** A numbered card index (#01 …) with rarity filters and unlock conditions,
  Legendary cards as portraits (Savants), and the Common to Legendary ladder follow Balatro's
  collection. Savants as real mathematicians and artists are our own; the ladder and numbering
  are the generic part.

## 5. Look

Cards with the kind printed down both edges ("RELIC"), rarity colours and flip-to-read backs
are generic card-game furniture and read less like Balatro than the items above. Leave them.

## Suggested order

1. ~~Rename Negative, Dusk Lamp, the stage names and Salon Vouchers.~~ Done.
2. Decide the score words (item 1). This touches every card's text, so do it once.
3. ~~Redesign stamps around faces and crossings (item 2), with a rules bump.~~ Done as Motifs in rules 0.36.0.
4. Change the triggers of Curfew Lamp, Sugar Peg, Monolith and Ledger Peg (item 3).
5. Revisit clear pay and rerolls (item 4) with `npm run balance`.
