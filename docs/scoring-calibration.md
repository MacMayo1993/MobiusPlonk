# PLÖNK scoring calibration, rules 0.38.0

## What changed

A multiplier slab pays its printed factor on the first direct landing of a drop. Each later direct landing on that physical slab adds 0.50 mult. A Sympathetic Bins echo of a multiplier adds the same 0.50, plus its own rank bonuses. Dalí keeps a separate count per neighbor slab. His first splash there gets the printed factor. On later splashes a ×4 adds 3 mult and a ×2 adds 1. Top and bottom slabs count separately.

An Abstract peg pays ×1.25 on its first activation each drop, then +0.25 mult when revisited or replayed. At PLONK rank, the first three Abstract upgrade triggers across the board also pay ×1.15, then +0.15 mult. Brass Resonance has its own three-trigger allowance. Galton still forks twice and banks center landings throughout the round. His closing factor caps at ×4 per payment, so a Fractal copy can still bring the pair of payments to ×16.

The first Preview on a standard starter board now asks for 250 points, up from 125. Its two drops give an unlucky opener a second chance. All later target formulas retain their previous values.

## Isolated experiments

Each row changes one rule on seeds 1–128, using identical neutral/critical aims. P95 means the 95th percentile of first-drop payout divided by that stage’s quota. The final column counts opening drops that reached a chip or mult ceiling. The max stack is a deliberately assembled stress case.

| Isolated change                                  | Galton + Escher P95 | Max Mint P95 | Max stack at ceiling / 128 |
| ------------------------------------------------ | ------------------: | -----------: | -------------------------: |
| Original                                         |              94.06× |      209.68× |                        101 |
| Only repeated ×4 landings add 0.50               |              49.31× |      209.68× |                         99 |
| All repeated multiplier landings add 0.50        |              18.89× |      209.68× |                         94 |
| Full first Dalí splash on each slab              |              94.06× |      182.30× |                         89 |
| Every Dalí multiplier splash additive (rejected) |              94.06× |       56.91× |                         59 |
| Abstract revisits add 0.25                       |              94.06× |       85.28× |                         91 |
| First three Brass capstone triggers multiply     |              94.06× |       59.59× |                         78 |
| First three Abstract capstone triggers multiply  |              94.06× |      138.49× |                         93 |
| Galton closing factor capped at ×4               |              94.06× |      209.68× |                        101 |

Making every Dalí splash additive cut ordinary Mint one-drop clears from 33 to 20 per 128. Keeping the first splash at full value held that count at 33. The opening quota experiment alone moved fresh one-drop clears from 123 to 102 per 128. The Galton cap had little effect on the ordinary opening. With 12 center landings already banked and Fractal in play, adding the cap to the other candidate rules took P95 from 9,196.78× to 699.44× on the calibration seeds.

## Held-out results

Seeds 20,001–20,256 were reserved for validation. Each stage starts from its own saved-board fixture with zero stage score. Aim and hazard generation match across versions. Fresh is round 1, midgame is round 5, and the remaining boards are round 10. The ordinary Mint fixture already has PLONK-rank parts. Max Mint also maxes its Abstract and Renaissance motifs, eligible gallery cards and loaded Carbon Copy. The banked fixture starts with one drop left. Stage-clear counts follow the fixture through all its remaining drops. Ceiling and forced-end counts in each snapshot cover its opening drop.

### Stage 1 · Preview

| Loadout                                       | Median quota multiples |    P95 quota multiples | One-drop clears / 256 | Stage clears / 256 | At ceiling / 256 |
| --------------------------------------------- | ---------------------: | ---------------------: | --------------------: | -----------------: | ---------------: |
| Fresh starter                                 |            4.47 → 2.24 |         159.30 → 59.85 |             236 → 189 |          256 → 252 |                0 |
| Midgame standard gallery                      |            0.28 → 0.27 |                   4.39 |               58 → 57 |          137 → 136 |                0 |
| Galton + Escher                               |            4.00 → 1.89 |         110.81 → 35.33 |             181 → 152 |          238 → 230 |                0 |
| Galton (Fractal) + Escher                     |            5.55 → 1.89 |         247.85 → 76.48 |             181 → 152 |          245 → 242 |                0 |
| Mature Mint                                   |            0.18 → 0.16 |            6.00 → 3.46 |               50 → 44 |           106 → 95 |                0 |
| Max-rank Mint                                 |            0.56 → 0.46 |           72.58 → 9.46 |              111 → 92 |          183 → 169 |                0 |
| Fractal pair + max Sympathetic Bins and Ditto |           20.78 → 5.37 |      15,946.84 → 96.82 |             219 → 188 |          256 → 252 |            8 → 0 |
| Fractal pair, 12 center landings banked       |         497.66 → 21.22 |     13,888.78 → 338.70 |             249 → 236 |          249 → 236 |            4 → 0 |
| Forced max-rank Mint + Fractal pair           |     85,302.51 → 557.42 | 233,727.95 → 16,980.82 |             256 → 247 |          256 → 255 |          210 → 2 |

### Stage 2 · Gala

| Loadout                                       | Median quota multiples |  P95 quota multiples | One-drop clears / 256 | Stage clears / 256 | At ceiling / 256 |
| --------------------------------------------- | ---------------------: | -------------------: | --------------------: | -----------------: | ---------------: |
| Fresh starter                                 |                   1.86 |        66.38 → 49.88 |                   169 |                256 |                0 |
| Midgame standard gallery                      |            0.12 → 0.11 |                 1.83 |               23 → 22 |          104 → 102 |                0 |
| Galton + Escher                               |            1.02 → 0.57 |        46.17 → 14.72 |              130 → 92 |          238 → 215 |                0 |
| Galton (Fractal) + Escher                     |            1.02 → 0.57 |       103.27 → 31.87 |              130 → 92 |          244 → 233 |                0 |
| Mature Mint                                   |            0.08 → 0.07 |          2.50 → 1.44 |               26 → 21 |           101 → 78 |                0 |
| Max-rank Mint                                 |            0.23 → 0.19 |         30.24 → 3.94 |               65 → 49 |          181 → 151 |                0 |
| Fractal pair + max Sympathetic Bins and Ditto |            8.06 → 0.92 |     6,644.52 → 40.34 |             189 → 121 |          254 → 249 |            8 → 0 |
| Fractal pair, 12 center landings banked       |          207.36 → 8.84 |    5,786.99 → 141.13 |             247 → 220 |          247 → 220 |            4 → 0 |
| Forced max-rank Mint + Fractal pair           |     35,542.64 → 232.26 | 97,386.46 → 7,075.33 |             256 → 242 |                256 |          210 → 2 |

### Stage 3 · Closing

| Loadout                                       | Median quota multiples |  P95 quota multiples | One-drop clears / 256 | Stage clears / 256 | At ceiling / 256 |
| --------------------------------------------- | ---------------------: | -------------------: | --------------------: | -----------------: | ---------------: |
| Fresh starter                                 |                   1.12 |        39.83 → 29.93 |                   136 |                255 |                0 |
| Midgame standard gallery                      |                   0.07 |                 1.10 |                    15 |                 94 |                0 |
| Galton + Escher                               |            0.61 → 0.34 |         27.70 → 8.83 |              102 → 62 |          234 → 211 |                0 |
| Galton (Fractal) + Escher                     |            0.61 → 0.34 |        61.96 → 19.12 |              102 → 62 |          245 → 231 |                0 |
| Mature Mint                                   |            0.05 → 0.04 |          1.50 → 0.86 |               20 → 10 |            94 → 67 |                0 |
| Max-rank Mint                                 |            0.14 → 0.12 |         18.15 → 2.37 |               53 → 30 |          188 → 153 |                0 |
| Fractal pair + max Sympathetic Bins and Ditto |            4.28 → 0.55 |     3,986.71 → 24.20 |              160 → 87 |          254 → 245 |            8 → 0 |
| Fractal pair, 12 center landings banked       |          124.41 → 5.30 |     3,472.20 → 84.68 |             247 → 207 |          247 → 207 |            4 → 0 |
| Forced max-rank Mint + Fractal pair           |     21,325.63 → 139.35 | 58,431.99 → 4,245.21 |             256 → 238 |                256 |          210 → 2 |

## Campaigns and cash

The Savant runner used 128 fresh seeds (20,001–20,128) per buying policy. It takes a free draft and buys at most one affordable relic per workshop. Win counts fell from 6 to 5 with standard relics, 27 to 24 with one Savant allowed, and 33 to 30 with two, three or unrestricted Savants. These are policy-specific outcomes. In the unrestricted runs the forced-end count held at five drops across the 128 campaigns.

At every shop the unrestricted policy reached, the current wallet and offers allowed two legal paid picks on entry (582/582 before, 556/556 after). The standard-only policy also managed two in every shop it reached (403/403 and 386/386). This checks possible purchases on copies of the actual shop state, including legal placement. The one-purchase policy carries excess cash forward. A campaign that spends twice per visit would measure sustained affordability.

Opening cash matched by source for every fixture in all three stages. Across 256 Preview openings the max Mint earned $4,628 in both versions: $2,600 from Mint parts, $640 each from Renaissance and its PLONK upgrade, $244 from Echo Chambers, $318 from Dalí and $186 from catchers. Strong cash engines remain possible.

The max stack still cleared Preview in one drop 247/256 times. Its new median was 557.42× quota, and two drops reached a tally ceiling. Its prevalence in naturally acquired galleries and the frequency of these scores in player runs remain open.

## Reproduce

Run from a checkout of this change. The detached worktree supplies the original rules at the head of the scoring trace PR. Copy only the measurement tools into it. Both checkouts need the repository’s installed dependencies.

```sh
git worktree add --detach ../plonk-before d6230527
cp tools/scoring/rankAudit.ts ../plonk-before/tools/scoring/
cp tools/savantBalance.ts ../plonk-before/tools/
(cd ../plonk-before && npm ci)
for stage in 1 2 3; do
  (cd ../plonk-before && node tools/scoring/rankAudit.ts 20001 256 "$stage")
  node tools/scoring/rankAudit.ts 20001 256 "$stage"
done
(cd ../plonk-before && node tools/savantBalance.ts runs 128 20001 starter)
node tools/savantBalance.ts runs 128 20001 starter
```
