# Paired crit launch audit

Rules 0.39.0 put the crit partner on the opposite face at the aimed column. The primary keeps its loaded disc and the side selected by Antipode Launcher or Pendulum Drop. Twin Hopper and Gold-Notch Mitosis extras fan toward the centre on the primary side. Solar Inversion still launches its own twin at the mirrored column. A cabinet with only bottom catchers keeps the ordinary fan.

## One-drop balance

The baseline is `a9dd9c9` (0.38.0). Each arrow compares the two builds on the same 256 seeds, 1001–1256, at the same aim. Forced crits use the midpoint of the gold notch. Mixed aims use the existing Savant runner’s `auditAim` policy. Clear rate counts opening drops reaching the current stage quota. Payout ratios and cash use forced crits.

| Opening board                          | Median payout / quota | P95 payout / quota | Clear, forced crit | Clear, mixed aim | Mean cash per crit |
| -------------------------------------- | --------------------: | -----------------: | -----------------: | ---------------: | -----------------: |
| Fresh                                  |         10.03 → 10.71 |     117.05 → 88.42 |     100.0% → 99.2% |    75.0% → 75.0% |        2.77 → 2.66 |
| Mature Mint                            |           0.75 → 1.10 |      11.27 → 15.38 |      43.4% → 52.7% |    19.5% → 21.5% |      24.36 → 26.44 |
| Max-rank Mint + Carbon Copy            |           2.12 → 3.08 |      31.22 → 40.17 |      68.4% → 71.9% |    35.9% → 36.7% |      28.16 → 30.71 |
| Galton + Escher                        |           5.12 → 7.72 |    105.32 → 203.72 |      66.4% → 73.0% |    59.0% → 58.2% |      16.49 → 15.33 |
| Fractal Galton + ranked catcher relics |         23.19 → 31.53 |    433.13 → 542.40 |      78.9% → 84.4% |    72.3% → 73.0% |      21.78 → 19.48 |

Use `auditRun` and `quotaOf` from `tools/scoring/fixtures.ts` and the `maxMint` and `sympathetic` loadouts from `tools/scoring/rankAudit.ts`. Play one launch on each starting save. The gallery uses the round-10 `stack` fixture. The Fractal row uses `sympathetic`. Percentiles use the nearest rank.

The mature Mint, Galton + Escher, and Fractal gallery exceed the five-percentage-point review threshold when every launch hits gold. The upper tail grows especially strongly for Galton + Escher. This comparison retains the existing gold-notch width, catcher rules, quotas, and rewards.

## Placement and replay controls

On held-out seeds 2001–2256, place one Renaissance Mint on a fresh board and aim at the gold midpoint. Compare the bottom-row socket nearest the aim with a uniformly sampled socket on that same row (seed stream `placementProbe`). Count drops with at least one direct contact on that Mint.

| Bottom-row placement |    Two-blue crit |       Paired crit |
| -------------------- | ---------------: | ----------------: |
| Nearest to aim       | 90 / 256 (35.2%) | 216 / 256 (84.4%) |
| Random socket        | 76 / 256 (29.7%) |  99 / 256 (38.7%) |

Across those same held-out seeds, the full launch result matched the baseline for all 512 controls: one neutral aim and one void aim per seed. A 390 × 844 browser replay of an older save showed both chips and both gold rings at the same board x-coordinate on frame zero. Skip preserved the single committed drop.
