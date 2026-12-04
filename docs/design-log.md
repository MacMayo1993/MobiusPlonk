# Design log

Decisions that change or settle something in the design document
([GDD v0.1](Mobius_Plonk_Game_Design.pdf)). Newest first. The code follows this log where the
two disagree.

## 2026-12-04

### The game around the board

The Contract now runs from a title screen through five rounds and the workshop to a win, a
loss or Endless. Where GDD §3–5 left details open:

![Phone screens, left to right: the title screen over the demo board, the workshop, placing a part with teal rings on open sockets and amber rings on occupied ones, and the Contract complete screen](game-loop.jpg)

- **Workshop.** The draft offers three parts and one is free. The shop holds two relics and
  one part. A shop part is paid for when it is placed, so backing out of a placement costs
  nothing. Placing on an occupied peg asks first and the old part is gone, with no refund. A
  Stitch Pair takes both outer pegs of a row; replacing either end removes the pair.
- **Undo.** Every purchase and placement can be undone until the player rerolls or starts the
  round. A reroll shows new stock, so it locks in what came before. (GDD §3 says undo lasts
  until the next paid drop; leaving the workshop is that point.)
- **Endless.** After round five the player can continue. The clear pay for round five is paid
  on continuing. Endless quotas are the previous quota × 2.15, rounded to the nearest 50, and
  carry no round rule.
- **Saves.** A drop is committed and saved when it is launched, before it plays. Quitting
  mid-drop cannot undo it. A lost Contract deletes its save. A won one keeps it, so Endless
  stays open from the menu. Records (best drop, furthest round, best total, wins, crossings)
  are kept on the device.
- **Title screen.** The board behind the menu plays demo drops on random seeds that no
  Contract uses, with no sound, on a showcase board with a Stitch Pair, magnets and a prism.
- **Comfort.** Motion follows the system setting unless the player picks Full or Reduced.
  Screen flashes and score popups can be turned off, and drops play at 1× or 2×.

### The band behind the board

The cabinet now sits in a dark room and the rest of the Möbius strip is built in 3D: the board
is the front of a loop, and a band leaves each rail, curls behind the board and carries the
half-twist across the back. With the board's top and bottom trim, the band's brass edges close
into a single edge. GDD §8's art direction still holds for the cabinet itself (pale enamel,
machined brass, cobalt with one dot, vermilion with two bars, a bright nick on the rim, rails
flashing as a pair). The dark surround and the band are additions.

![A seam crossing, left to right: the left rail flashes as the disc leaves; the board turns translucent and the ghost's shadow crosses it; the ghost reaches the right loop; the disc re-enters vermilion on the right](seam-crossing.jpg)

A physical crossing is staged as a ride:

- The exit rail flashes in the old face colour and playback drops to 3% speed.
- The board turns translucent and lit from behind. A ghost of the disc rides the band round the
  back. It keeps its height round the loops and crosses the band's axis mid-twist, so it comes
  back at the height it left at. The twist turns it over.
- A lamp behind the band casts the ghost's silhouette onto the board. The silhouette narrows to a
  line as the coin passes edge-on through the twist.
- The entry rail flashes in the new face colour and the disc reappears there.
- A disc's first crossing in a drop rides for 0.95 s; later ones ride for 0.5 s. With reduced
  motion there is no ride: both rails flash and the disc carries on.

Slow motion is a playback speed, so none of this changes an outcome.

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
