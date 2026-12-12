# Card efficacy in PLÖNK 0.60.0

The [card index](card-index.md) lists exact rules and prices. This report compares the 51 pegs, 36 relics and eight Savants reviewed on 0.59.0 with their behavior after the changes.

## What players can verify

- **Looking Glass** paid 1,401,240 on seed 43001 at stop 391 on the full board. With Fractal, the same landing paid 2,101,860. With Minimalist, it stayed at 1,401,240. Direct payouts, embedded bonuses and repeat effects now have named sources. The combined payout factor is limited to ×4.
- **Fractal** can repeat a direct reward from 30 of 44 unranked gallery cards. All 30 produced a repeat in the two 64-seed host tests. Solar Inversion and Ghost Reel qualify once fully upgraded. The other 12 change the board, create chips or give utility without a direct repeatable payment. A Fractal can still be applied to a peg.
- **Route changes** show up in Card activity. The receipt removes each scoring source from the recorded route. Its rows overlap. Round stats allocates each change once, including repeat payouts, tax and the score floor.
- **Euclid’s Chord** cleared Round 3 in 115 of 128 trials with adjacent lower rows, up from 99 with the new scoring rule on the old route. A second sample starting at seed 100001 gave 109 clears on the new route, 94 on the old route and 104 with no Chord.
- **Violet Fusion** lit five columns on the first drop in 51 of 128 Hard Closing trials, up from 11 before the change. Removing Fusion from the other five cards gave 39. The median first-drop score with Fusion was 18.94 times quota, compared with 37.25 times without it. Both builds finished 128 of 128 trials. Choose Fusion for coverage when separate landings would be more valuable for raw score.

## How to read the comparisons

In the individual card tables, each number in the last two columns is the change in the number of Round 3 clears out of 128 against the same board without that card. The control cleared 109. A change of one or two clears is weak evidence of a balance difference. A zero can hide a cash gain, a different route or a trade between wins and losses. The tests use predetermined stops, so they cannot measure a player's reaction time or learning. Prices are excluded from these comparisons. Repeat visits to a shop and the choice of where to spend cash can change the result.

| Card              |       Starter |         Mixed |         Full |
| ----------------- | ------------: | ------------: | -----------: |
| Prism Cascade     | +876% → +297% | +369% → +319% | +560% → +25% |
| Joan Miró         | +906% → +690% | +458% → +282% | +142% → +78% |
| Bookends          |       0% → 0% |    +2% → +17% |   +1% → +12% |
| Antipode Launcher |   -51% → -17% |   +15% → +21% |  +57% → +58% |
| Pendulum Drop     |       0% → 0% |       0% → 0% |      0% → 0% |
| Bank Shot         |     -4% → +3% |     -2% → +1% |    -8% → -8% |
| Climber           |     -5% → +2% |     -1% → +1% |    -8% → -8% |

These percentages compare the median relative score change per drop before and after the revision. Only positive control scores enter the ratio. The starter board has Brass Resonance. The mixed board has Brass Resonance and Solar Inversion. The full board includes Galton and Escher and requires replacing an existing peg. The screening tool substitutes a different support card when testing a card already in the control. All three use the same 128 seeds starting at 52001. The full board can still reward a different choice from the starter board. Miró remains particularly strong, and Prism Cascade can still multiply a good opening.

## Individual changes

### Relics

| Card               | Change or guidance                                                                                | 0.59.0 | 0.60.0 |
| ------------------ | ------------------------------------------------------------------------------------------------- | -----: | -----: |
| Row Ledger         | Separate base credit, next growth threshold and last-route estimate                               |     +6 |     +6 |
| Column Ledger      | Column hit map, next threshold and side-by-side Ledger choice                                     |    +10 |    +10 |
| Twisted Ribbon     | Split out the added crossing mult and warn about Dead Seam                                        |     +2 |     +2 |
| Polarity Polish    | Count plain sockets and credit the added face reward                                              |    +13 |    +13 |
| Brass Resonance    | Visible six-contact cycle on the frame                                                            |    +19 |    +19 |
| Pocket Magnet      | Run income beside the base purchase price                                                         |      0 |      0 |
| Prism Cascade      | $8. Every 12th solid launch-chip hit creates a copy, limited to three at stock rank               |    +19 |    +18 |
| Solar Inversion    | $9. Keep the mirrored launch and identify the copy                                                |    +19 |    +19 |
| Bin Echo           | Identify the returned chip and its landing                                                        |    +19 |    +19 |
| Ghost Reel         | Show the saved position on the meter                                                              |    +19 |    +19 |
| Twin Hopper        | Mark the last attempt and demonstrate two chips                                                   |    +16 |    +16 |
| Extra Token        | Mark the extra attempt and show the stage allowance                                               |    +13 |    +13 |
| Bookends           | Add 1 mult and multiply by 1.15 on the first qualifying pair                                      |      0 |      0 |
| Billiard Resonance | Show recent qualifying collisions and light the frame at impact                                   |     +1 |     +1 |
| Violet Fusion      | Credit the reflected catcher and its Hard Closing column once per purple landing                  |      0 |     +1 |
| Chorus Effect      | Show how many contacts had another live chip                                                      |     +1 |     +1 |
| Sympathetic Bins   | Award 35 base points for matching a column across rows                                            |      0 |     +1 |
| Gold-Notch Mitosis | Show extra launch count on the gold zone                                                          |      0 |      0 |
| Antipode Launcher  | Choose the base end and earn 45 points for a red start                                            |    -14 |     +8 |
| Pendulum Drop      | Preview the next face and pay 55 points and 0.55 mult for switching landing rows                  |     -8 |    +13 |
| Euclid’s Chord     | Choose two sockets. Use a shorter default route and reward downward or upward travel with gravity |    -13 |     +6 |
| Klein Loop         | Mark the first and fourth solid sockets and display the route                                     |     +9 |     +9 |
| Heavy Coin         | Show both diameters to scale and report contact count                                             |     +5 |     +5 |
| Lodestone          | Show the field radius around installed parts                                                      |     +2 |     +2 |
| Steady Hand        | Show actual sweep time and an example in the guide                                                |      0 |      0 |
| Gilded Notch       | Mark the original width inside the expanded zone and identify outer hits                          |     +3 |     +3 |
| Grounding Strap    | Show Rift count, remaining cleanse and use                                                        |     +2 |     +2 |
| Return Trip        | Pay 30 on a chip’s second rail crossing and retain the homecoming multiplier                      |      0 |     +2 |
| Tally Stick        | Lose one notch on a dry drop, cap at 60 and show saved progress                                   |     +3 |     +3 |
| Aperture Shift     | Explain the shift direction alongside the existing rail markers                                   |     +4 |     +4 |
| Looking Glass      | Expose the reflected target and record the factor for repeats and inactivity checks               |      0 |      0 |
| Full House         | Show unique catches and the threshold for this rank                                               |     +1 |     +1 |
| Frontispiece       | Identify the opening edge and the face that pays                                                  |    +10 |    +10 |
| Colophon           | Identify the closing edge and the face that pays                                                  |     +8 |     +8 |
| Hinge              | List possible earlier payers in both reading directions                                           |      0 |      0 |
| Ditto Mark         | Show the adjacent payer and effect on each side                                                   |      0 |      0 |

### Savants

| Card           | Change or guidance                                             | 0.59.0 | 0.60.0 |
| -------------- | -------------------------------------------------------------- | -----: | -----: |
| René Magritte  | Show shared cooldown in simulation time                        |     +9 |     +9 |
| M.C. Escher    | Identify the return and its next landing                       |    +18 |    +18 |
| August Möbius  | Add a 0.60 floor and show recharge                             |     +1 |     -1 |
| Euclid         | Report replay length and net points, including losses          |     -1 |     -1 |
| G. de Chirico  | Correct the card and tutorial to describe the flat face reward |    +19 |    +19 |
| Salvador Dalí  | List rewarded neighboring slabs and distinguish repeat mult    |    +15 |    +15 |
| Joan Miró      | Halve repeat rewards on the completed six-peg web              |    +19 |    +19 |
| Francis Galton | Show stage progress, closing condition and ×4 ceiling          |    +18 |    +18 |

### Pegs

| Card             | Change or guidance                                                    | 0.59.0 | 0.60.0 |
| ---------------- | --------------------------------------------------------------------- | -----: | -----: |
| Mint Peg         | Distinguish direct cash from pulsed points                            |     +3 |     +3 |
| Ledger Peg       | $6 and a live wallet estimate                                         |     +6 |     +6 |
| Toll Peg         | Show point cost and cash together, with the rail condition            |     -2 |     -2 |
| Scaling Core     | Show current points and mult from cleared rounds                      |     +6 |     +6 |
| Sugar Peg        | Show remaining value and the rank that stops melting                  |     +7 |     +7 |
| Plumb Bob        | Suggest placement before a flip                                       |     +4 |     +4 |
| Inverter Gate    | Warn about ending a route early at either mouth                       |    -31 |    -31 |
| Seam Magnet      | Show the kick direction and advise a later socket                     |    -11 |    -11 |
| Vane Magnet      | Rotate the field preview and place with the chosen facing             |     -9 |     -9 |
| Chiral Bumper    | Mark both kick directions and highlight nearby sockets                |     +2 |     +2 |
| Turnstile        | Show next direction and count redirects                               |     -8 |     -8 |
| Brass Bumper     | Highlight nearby sockets above the rebound                            |     -8 |     -8 |
| Spring Cup       | Show return direction by face and count catches                       |     -1 |     -1 |
| Black Hole       | Show first-catch and repeat rewards alongside the radius              |     -2 |     -2 |
| One-Sided Peg    | Distinguish the blue pass from the red rebound                        |     -3 |     -3 |
| Wormhole Pair    | Name the partner and warn about skips                                 |     -5 |     -5 |
| Splitter Prism   | Mark spent sockets and identify twin landings                         |     +5 |     +5 |
| Ballast          | $5 and a warning about lasting gravity                                |     +2 |     +2 |
| Furnace Peg      | Show receiver count and blue pulse unlock                             |     +5 |     +5 |
| Chain Bell       | Explain direct-only benefits and identify pulse receivers             |     +3 |     +3 |
| Echo Chamber     | Identify the repeated part and reward                                 |     +1 |     +1 |
| Relay            | Show receivers in both directions and warn about empty pulse rewards  |     +2 |     +2 |
| Tracing Peg      | Show right neighbor, rail wrap and fallback                           |     -1 |     -1 |
| Mirror Peg       | Show opposite-face source or failed mirror                            |     -1 |     -1 |
| Stitch Pair      | Pay 12 for a valid blue charge before the crossing                    |      0 |     +1 |
| Escrow Peg       | Retain plain reward and display bank and collection face              |     -1 |      0 |
| Bank Shot        | Pay 12 on arming and show remaining contacts                          |      0 |     +2 |
| Parity Amplifier | Preview the one-flip and two-flip factors                             |     +3 |     +3 |
| Möbius Knot      | Show prior rail activity and suggest a return route                   |     +2 |     +2 |
| Antipode         | Identify the face that pays in this half                              |     +4 |     +4 |
| Glass Peg        | Show break risk and timing                                            |     +2 |     +2 |
| Fuse Peg         | Show remaining lifetime and warn that misses count                    |     +3 |     +3 |
| Curfew Lamp      | Show attempts until active                                            |     +4 |     +4 |
| Even Peg         | Report first contact parity on the last route                         |     +1 |     +1 |
| Odd Peg          | Report first contact parity and suggest an opening socket             |     +4 |     +4 |
| Monolith         | Restrict growth to peg work and cap the displayed factor              |      0 |      0 |
| Ouroboros        | Show progress to the next five crossings and cap the displayed factor |      0 |      0 |
| Bellows          | Show stored stacks and new qualifying collisions                      |     +2 |     +2 |
| Debt Collector   | Show stack gains and the current mult                                 |     +3 |     +3 |
| Pendulum Weight  | Limit new paint to 32 points per socket                               |    +14 |    +14 |
| Abacus Peg       | Show the current bank and rank limit                                  |     +1 |     +1 |
| Tally Peg        | Show stored growth and flag losses                                    |     +1 |     +1 |
| Ember Peg        | Show next reward and miss penalty                                     |     +2 |     +2 |
| Lantern          | Keep plain reward until a landing is stored                           |     -1 |     +1 |
| Crucible         | Preview the left-hand victim, paired removal and permanent gain       |      0 |      0 |
| Jackpot Peg      | Name the funded bottom catcher and persistent balance                 |     -2 |     -2 |
| Keystone         | Quote base points from nearby parts and flag zero neighbors           |     -2 |     -2 |
| Climber          | Give 10 base points and show rows climbed                             |     -1 |      0 |
| Two-Faced Peg    | State both rewards numerically                                        |     +4 |     +4 |
| Quotient Peg     | Preview the protected neighborhood and describe hazard effects        |     +3 |     +3 |
| Shadow Peg       | Distinguish a Rift spell from a deliberate negative launch            |     +3 |     +3 |

## Reproduce the current results

Use Node 22.18 or later in the project root. Each command emits JSON. The round tests play until the Workshop or a loss. They use all three stages, no shopping and a fixed meter strategy. The single-drop tests try the first legal socket on the control route, so they do not measure optimal placement. Card hints that refer to a recent route are available after a drop in the current play session.

```sh
for board in starter mixed full
do
  node tools/scoring/cardAudit.mjs "$board" 128 52001 > "$board.json"
done
node tools/scoring/cardAudit.mjs round3 128 92001 > round3.json
node tools/scoring/cardAudit.mjs round6 128 92001 > round6.json
node tools/scoring/cardAudit.mjs closing 128 72001 > closing.json
node tools/scoring/cardAudit.mjs hosts 64 43001 > hosts.json
node tools/scoring/cardAudit.mjs demo > demo.json
```
