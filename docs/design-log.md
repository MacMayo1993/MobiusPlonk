# Design log

Decisions that change or settle something in the design document
([GDD v0.1](Mobius_Plonk_Game_Design.pdf)). Newest first. The code follows this log where the
two disagree.

## 2026-12-04

### Free-to-play

The business model follows GDD §9–10: free entry, a rewarded ad at the Night Mint, direct
cosmetic purchases. The Night Mint (GDD §7) is in scope as Milestone 2; ads and purchases
arrive with the commercial soft launch (Milestone 4). A full Contract still plays through
without a commercial interruption.

### Flipped discs fall upward

Gravity follows the visible face: cobalt discs fall, vermilion discs rise. This replaces GDD §4's
"keep gravity pointing down so a player can plan the catch".

![An edge drop: the cobalt disc crosses the left rail, re-enters on the right as vermilion and floats up into the top-left bin](flipped-disc-rises.png)

- Rising discs land in a new top row of bins: the bottom row mirrored left to right (×1.5, +40,
  ×2.0, +$3, +40, ×1.5). The centre-bin crossing bonus applies in both rows.
- A disc's landing row always matches its face. Pocket Magnet ("+2 cash for each disc that lands
  vermilion side up") therefore pays for every top-row landing.
- An Inverter Gate now sends a disc back up. A Splitter twin heads the opposite way from its
  parent.
- "Upward" for Brass Bumper, Seam Magnet, twins and stall nudges means against the disc's own
  gravity.

Opening drops on a fresh board (`npm run balance`, 1,000 seeds per chute). The last column is
the same simulation with gravity always down, which matches the prototype:

| Chute | ≥1 crossing | Lands in top row | Median payout | Median, gravity always down |
| ----- | ----------- | ---------------- | ------------- | --------------------------- |
| 1     | 100.0%      | 82.5%            | 98            | 679                         |
| 2     | 52.5%       | 31.7%            | 272.5         | 274                         |
| 3     | 41.0%       | 21.8%            | 283           | 256                         |
| 4     | 38.0%       | 22.3%            | 299           | 265                         |
| 5     | 52.2%       | 30.2%            | 352.5         | 295                         |
| 6     | 100.0%      | 81.9%            | 98            | 725                         |

Edge chutes go from the strongest opening to the weakest: they cross almost at once and float
back into the top row after a handful of contacts. The middle chutes gain, because rising discs
pass back through the pegs. Consequences to follow up:

- The GDD §3 lesson (an edge drop that clears the first quota) no longer works as written; the
  teaching drop needs a different route.
- The GDD §5 Round 1 note ("the first edge drop should make the seam unmistakable") still holds
  visually, but the payout no longer rewards it.

### Pulsed Parity Amplifier gives base points

A pulsed Parity Amplifier gives +10 chips, scaled by pulse strength, and never multiplies. This
settles the gap in GDD §6 ("a pulsed part awards base points only"). A pulsed Stitch socket gives
nothing.
