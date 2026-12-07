# Where PLÖNK still reads like Balatro

An audit of mechanics and words that a Balatro player would recognise, ranked by how strongly
they read as borrowed, with what to do about each. Nothing here is decided: each item needs a
design-log entry before the rules change.

## Done so far (rules 0.35.0)

- **The gallery reads both ways.** Balatro scores jokers strictly left to right. Here a blue chip
  reads the gallery left to right and a red chip right to left, so arranging cards is a
  question about which face lands last. That is native to the band and has no Balatro analogue.
- **Positional relics** (Frontispiece, Colophon, Hinge) pay for where they hang relative to the
  reading direction. Ditto Mark repeats the card read before it, which is close to Blueprint
  (see item 3).
- **Internal wording.** `joker-*` CSS classes are now `catalog-*`, `.is-plate` and `plate-rail`.
  Comments, a test name and the README no longer call features "Balatro-style". The design log
  keeps its 2026-12-05 line about building "the way Balatro builds jokers", because the log is a
  record.

## 1. Chips × Mult (strongest)

The score is `chips × mult`, the HUD shows two cells labelled **Chips** and **Mult**, and nearly
every card reads "+20 chips" or "+0.40 mult". This is Balatro's formula and its words, and it is
the first thing a player sees. It also clashes with our own vocabulary: the disc is called a
chip ("the last chip to land"), so "+20 chips" is ambiguous.

Options, in order of how far they move:

- **Rename only.** Keep the formula, change the words to the cabinet's: for example
  **Points × Twist**, **Brass × Gain** or **Score × Ratio**. Card text, HUD, receipt and help
  change; `addChips`/`addMult` in core can stay until a quiet refactor.
- **Make the two halves come from different places.** For example points come from pegs and
  the multiplier comes only from rail crossings and bins. Then the formula describes the band
  (score while falling, multiply while crossing) rather than a poker hand.

## 2. Stamps map one to one onto editions, seals and enhancements

| Stamp     | Effect                                     | Balatro                                                |
| --------- | ------------------------------------------ | ------------------------------------------------------ |
| Foil      | +30 chips per hit                          | Foil edition (+50 chips), same name                    |
| Lacquer   | +0.40 mult per hit                         | Holographic (+10 mult)                                 |
| Gilt      | ×1.25 mult per hit                         | Polychrome (×1.5 mult)                                 |
| Negative  | Card only; opens an extra gallery frame    | Negative edition (+1 joker slot), same name and effect |
| Echo Seal | Peg scores twice                           | Red Seal (retrigger)                                   |
| Gold Leaf | +$1 per hit                                | Gold Seal ($3 when played)                             |
| Steel     | ×1.2 at drop end if the peg wasn't touched | Steel card (×1.5 while held, not played)               |

Shop parts arriving pre-stamped mirror editioned jokers in the shop. The set as a whole is the
most recognisable borrowed system after the score.

Suggestion: rebuild stamps around what only this board has (faces, crossings, rows, neighbours)
rather than renaming. For example, a cobalt stamp that pays on blue hits and a vermilion stamp
that pays on red; a stamp that charges when a chip crosses a rail and pays on the next hit; a
stamp that lends its peg's score to the peg below. Rename Negative whatever happens (for example
**Annex** or **Spare Frame**), since name and effect are both Balatro's.

## 3. Cards that echo specific jokers

| Card           | Effect                                     | Echoes                                      |
| -------------- | ------------------------------------------ | ------------------------------------------- |
| Dusk Lamp      | ×3 mult on the last drop                   | Acrobat (×3 on final hand), named like Dusk |
| Sugar Peg      | +120 chips, loses 15 per drop, dissolves   | Ice Cream (+100 chips, −5 per hand)         |
| Monolith       | Gains ×0.15 each install, upgrade or stamp | Hologram (gains ×0.25 per card added)       |
| Ledger Peg     | +4 chips per $ held                        | Bull (+2 chips per $)                       |
| Glass Peg      | ×2 mult, 1 in 6 to shatter                 | Glass card (×2 mult, 1 in 4 to break)       |
| Even / Odd Peg | Pays on even / odd contacts                | Even Steven / Odd Todd                      |
| Tracing Peg    | Copies the part to its right               | Blueprint                                   |
| Ditto Mark     | Repeats the card read before it            | Blueprint / Brainstorm (new this pass)      |
| Fuse Peg       | ×2 mult, burns out after 3 drops           | Decaying jokers (Ramen, Seltzer)            |
| Full House     | Fourth distinct bin in a round             | Poker hand name                             |

The first four are the closest: same trigger, same shape, similar numbers. Suggestion: change
the trigger to something physical (Dusk Lamp could pay on the drop's last landing rather than
the round's last drop; Sugar Peg could dissolve per hit rather than per drop), and rename Dusk
Lamp and Full House. Copy effects are common across the genre, but two copiers plus Ditto Mark
is a lot; keep Ditto Mark only if its direction rule earns it, otherwise fold it into Tracing
Peg.

## 4. Run structure and economy

- **Stage names.** Each round has Opening, Raise and Showdown stages with rising quotas. These
  are poker words, and Balatro calls its final-ante bosses Showdown blinds. Three escalating
  targets per round, with named bosses on rounds 5 and 10, is the small / big / boss blind ante.
  Suggestion: cabinet or theatre words (for example Warm-up, Run, Last Call; or Overture,
  Act, Finale), and consider two stages or a quota that rises per drop instead of per stage.
- **Clear pay.** $4 plus $1 for each unused drop matches Balatro's blind reward plus $1 per
  remaining hand. Suggestion: pay for something the board does (crossings, distinct bins,
  chips that land on their own face).
- **Shop.** Reroll at $3 rising $1 each time, selling for half the price, and Endless after
  the win are Balatro's numbers and rules. Each is fine alone; together they read as copied.
  Suggestion: a fixed reroll count per workshop, or reroll by sending a drop's worth of chips
  back through the hopper.
- **Salon.** The "Collector's Peg Pack Folio" (open a pack, pick one of three) and "Salon
  Vouchers" use Balatro's booster pack and voucher. Rename at least the vouchers.
- **Collection.** A numbered card index (#01 …) with rarity filters and unlock conditions,
  Legendary cards as portraits (Savants), and the Common to Legendary ladder follow Balatro's
  collection. Savants as real mathematicians and artists are our own; the ladder and numbering
  are the generic part.

## 5. Look

Cards with the kind printed down both edges ("RELIC"), rarity colours and flip-to-read backs
are generic card-game furniture and read less like Balatro than the items above. Leave them.

## Suggested order

1. Rename Negative, Dusk Lamp, the stage names and Salon Vouchers (words only, small).
2. Decide the score words (item 1). This touches every card's text, so do it once.
3. Redesign stamps around faces and crossings (item 2), with a rules bump.
4. Change the triggers of Dusk Lamp, Sugar Peg, Monolith and Ledger Peg (item 3).
5. Revisit clear pay and rerolls (item 4) with `npm run balance`.
