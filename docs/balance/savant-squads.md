# Savant scoring trials

December 6, 2026. Local rules 0.29.0 with the working-tree Euclid and Galton implementations. Starting commit `6eb2674`, simulator Git blob `aabdf7a38eb762710c8ab5fcc7096be75fafbef8`.

## Full runs through the Shoppe

Each policy played seeds 1–256 through the real run commands. The first four purchase policies stop buying Savants at their limit, then buy affordable standard relics. All policies take a random free draft at an empty legal location when possible and buy up to one offered relic per shop. No rerolls, upgrades, purchased discs or Mint loadout. The bot targets a crit one quarter of the time when available and otherwise selects a random neutral stop. In the miss test, a seeded 10% of drops with a red zone target that zone first.

| Savant purchasing policy  | Runs won | Reached level 10 | Runs won with red misses |
| ------------------------- | -------: | ---------------: | -----------------------: |
| Standard relics only      |       20 |               24 |                       16 |
| Up to one Savant          |       71 |               77 |                       67 |
| Up to two                 |       95 |              102 |                       90 |
| Up to three               |      101 |              111 |                       96 |
| Prefer any offered Savant |      106 |              113 |                      101 |

Of the 256 matched campaigns, 89 seeds won only with the Savant-first policy and three won only with the standard policy. Among the Savant-first runs that reached level 10 with four or more Savants, 37 out of 37 won. This subgroup has already survived nine levels. The forced-loadout trials below control for that selection.

## Controlled final boss

Same starter pegs, same seed-specific hazards and bosses, and the same opening aim per seed. Level 10 starts with fresh board memory. Each trial must beat 12,040 in two drops, 28,896 in three, then 48,160 in four. Extra points do not roll between stages. A win column counts all three stages. Forced squads measure how powerful an equipped build is.

| Equipped                 | Median opening payout | Seeds winning level 10 | Wins with both starter pegs PLÖNKed |
| ------------------------ | --------------------: | ---------------------: | ----------------------------------: |
| None                     |                   162 |                      0 |                                   0 |
| Euclid                   |                   208 |                      0 |                                   0 |
| Galton                   |                 1,655 |                     18 |                                  22 |
| Möbius                   |                   359 |                     51 |                                  53 |
| Miró                     |                59,203 |                    248 |                                 248 |
| Euclid + Galton          |                 2,004 |                     24 |                                  32 |
| Galton + Escher          |            25,681,394 |                    246 |                                 245 |
| Galton + Miró            |               587,174 |                    256 |                                 256 |
| Galton + Escher + Möbius |        51,964,098,189 |                    256 |                                 256 |
| Original six             |        13,834,480,559 |                    256 |                                 256 |
| All eight (stress test)  |       406,070,500,000 |                    256 |                                 256 |

The separate single-drop sweep covers every single Savant, all 28 pairs and all 28 six-card squads. Across the six-card squads the first-drop clear rate ranged from 86.7% to 100%. Their median payouts ranged from 1.52 million to 698.53 billion. Across the original six's full final-level trials, 18.2% of drops hit a simulation stop. With Galton + Escher, that rose to 95.3%. These stops are time/contact limits, distinct from the numeric scoring ceilings. A capped drop forces remaining discs to land.

## Rule experiments in temporary copies

All comparisons used the same seeds, board, aim policy and shop rules.

| Rule variant                                                                                                  | Galton + Escher final-level wins | Miró solo final-level wins | Original six final-level wins | Savant-first full-run wins |
| ------------------------------------------------------------------------------------------------------------- | -------------------------------: | -------------------------: | ----------------------------: | -------------------------: |
| Current                                                                                                       |                              246 |                        248 |                           256 |                        106 |
| Give Galton generations only to the original launch discs                                                     |                               92 |                       248¹ |                           256 |                        103 |
| Also restrict Miró to the first six distinct pegs, paying on formation and revisits from the third peg onward |                               92 |                         44 |                           254 |                         92 |
| Instead require a revisit after at least three links form                                                     |                               92 |                          5 |                           253 |                         85 |

¹ The fork-budget intervention only runs when Galton is equipped. The Miró-only value is the unchanged baseline.

Galton's experiment initializes ordinary spawns with zero generations, gives the initial launch group the usual two, and keeps the normal branch's inherited remaining generations. Escher returns therefore cannot start new fork trees. For this pair the median opening disc count falls from 60 to seven, median opening payout from 25,681,394 to 6,436 and the share of final-level drops stopped by a simulation limit from 95.29% to 0.09%.

Miró currently adds every newly touched peg to its set. Once there are three, each subsequent contact pays both chips and mult. Six caps the size of each payment, while new pegs continue triggering it. Paying on formation and on genuine revisits is the middle variant worth playtesting. Fully stacked builds still win nearly every seeded final level after both changes. A voluntary three-Savant buying limit alone only reduced full-run wins from 106 to 101.

## Reproduce the baseline

```sh
node tools/savantBalance.ts shots 256 1
node tools/savantBalance.ts levels 256 1
node tools/savantBalance.ts levels 256 1 plonked
node tools/savantBalance.ts runs 256 1
node tools/savantBalance.ts runs 256 1 starter 10
```

The runner emits one CSV row per seed and squad or purchase policy. The [aggregate results](savant-squad-results.csv) contain 155 scenario rows with payout percentiles, opening quota margins, total drops and cap counts. A full-run opening score refers to level 1. A controlled opening score refers to level 10. The campaign figures describe these bot policies, not player win probabilities.
