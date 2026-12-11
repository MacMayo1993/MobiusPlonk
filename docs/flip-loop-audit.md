# Flip loops and band playback

On seeds 1001–1256 the magnet board with Aperture Shift, Twisted Ribbon and Möbius reached the global time or contact cutoff on 244 of 256 opening drops. One chip crossed a rail 525 times. Adding Möbius alone to the magnet board left the crossing counts unchanged and raised the payouts. Adding ranked Aperture Shift moved the returning chip back into the peg field and raised the cutoff count from 82 to 244.

## Rules 0.55.0

After six flips within two seconds or twelve overall, the chip keeps its current face. The last flip pays, then the chip rebounds into play. Further rail impacts bounce without crossing or triggering another flip reward. Peg contacts, collisions and the final catcher remain active. The ledger retains the `loopRelease` event for replay compatibility.

On fresh seeds 1–500 using `auditAim`, 125 drops triggered a rebound. Every one recorded a subsequent peg contact on the same chip and none reached the global cutoff. The results below describe the earlier glide implementation.

## Rules 0.40.0

Each chip can complete six actual flips in a rolling two seconds of simulation time or twelve over its life. When it reaches either limit, its last flip and its triggered effects resolve, then it glides along its current column to the catcher for its face. Other chips continue. A normal bin landing still runs its own hooks and appears in the receipt. The score trace records the release. Physical crossings and in-place gate flips count toward this limit. A twin's inherited crossing credit and its starting face do not spend an actual flip.

A Contract drop gets at most two full band rides, lasting 0.95 and 0.50 seconds. Later crossings show both rails and the amount paid while play continues. A Mint flight can use one featured ride. Reduced motion uses the rail cue. The chip's physical path and the playback speed setting are independent of the threshold.

## Matched opening drops

Each row uses 256 held-out seeds with the same starting state and aim on main at `8d0d505` and on this change. A baseline loop means at least one chip reached either threshold. Max crossings counts actual physical rail transits by a single chip. The magnet and gate stress cases install rank-three parts at both ends of every peg row. Counts describe simulated drops on those builds.

| Board                                                 | Baseline loops / 256 | Max crossings before | Global cutoffs before → after | Median payout before → after |
| ----------------------------------------------------- | -------------------: | -------------------: | ----------------------------: | ---------------------------: |
| Fresh board                                           |                   46 |                   78 |                         0 → 0 |                  735 → 666.5 |
| Mature Mint                                           |                   60 |                  120 |                         0 → 0 |                7,145 → 5,086 |
| Galton + Escher                                       |                  199 |                   88 |                         0 → 0 |            27,951.5 → 24,692 |
| Edge magnets alone                                    |                  143 |                  315 |                        82 → 0 |                2,886 → 584.5 |
| Edge magnets + Möbius                                 |                  143 |                  315 |                        82 → 0 |                  9,995 → 869 |
| Edge magnets + Aperture Shift                         |                  253 |                  525 |                       244 → 0 |        22,268,742 → 12,542.5 |
| Edge magnets + Aperture Shift, Möbius, Twisted Ribbon |                  253 |                  525 |                       244 → 0 |     486,962,938.5 → 39,343.5 |
| Same + Magritte and Euclid                            |                  256 |                  483 |                       255 → 0 |      3,365,537,454 → 416,417 |
| Same + Fractal cards and Seam Twin                    |                  256 |                  358 |                       256 → 0 | 5,076,440,513 → 13,049,053.5 |
| Edge Inverter Gates + Möbius and Twisted Ribbon       |                  104 |                   36 |                         0 → 0 |              1,227.5 → 1,193 |

All 847 held-out drops below both thresholds matched on payout, cash, flip counts and simulated duration. Fresh boards also had some long runs: 46 qualified for release, and their board-wide median payout moved from 735 to 666.5. The deliberately stacked Fractal gallery can still earn millions through its cards, forks and catchers.

## Reproduction

Run `node tools/scoring/flipLoops.ts 1001 256` for the per-drop CSV. To reproduce the baseline, copy the same runner into `tools/scoring/` of a worktree at `8d0d505` and run it there. Seeds 1–256 were used to compare lifetime allowances of six and twelve before validation.

A 390 × 844 Chromium replay of mature-Mint seed 5 played both rides, flashed subsequent crossings, showed one loop release and reached the receipt with one committed drop. Ride durations are authored animation times. No player telemetry or physical-device frame-rate data was used.

## Savant cooldowns in rules 0.46.0

Magritte, Möbius and Euclid each start a drop ready. A successful split, mult gain or route replay starts that card’s two-second timer across all chips. At 120 simulation ticks per second, a card that fires at tick 18 is ready again at tick 258. A crossing during cooldown still ends that chip’s current route.

The same 256 seeds (1001–1256) and aims were replayed against main at `30d3b10` and rules 0.46.0. On the rank-three edge-magnet gallery, Magritte splits fell from 329 to 268, Möbius gains from 3,933 to 309, and Euclid replays from 3,802 to 309. Median payout fell from 392,314 to 169,322. The physical flip-loop threshold was still reached on 255 drops in both runs.

With Fractal on Möbius and Euclid and a rank-three Seam Twin, Magritte splits fell from 804 to 341 and median payout fell from 19,612,492 to 1,925,401.5. The fresh, mature Mint, and Galton + Escher controls matched on payout, cash, crossings, and duration on all 256 seeds each.
