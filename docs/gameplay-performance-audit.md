# PLÖNK gameplay performance and scoring audit

Audited the production build of `4fcfc3027e6d`, rules **0.58.0**, on December 11, 2026. The three changes I would make first are to stop drawing unused peg geometry, give the phone HUD one visible explanation for an important score change, and correct the Looking Glass receipt. The full-board balance results also warrant a targeted pass on extra landings and catcher repeats. [Audited revision](https://github.com/MacMayo1993/MobiusPlonk/tree/4fcfc3027e6dd208816c47a699115b589e173e80)

| Priority | Finding                                                                                                                                                           | First change to test                                                                                                                       |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 1        | A two-special-peg opening submits 1.32 million triangles every frame. Ten completely collapsed instance groups account for 64% of them.                           | Skip empty groups. Pack partially filled peg families by visible socket. Keep a socket-to-instance mapping for hits, squish and selection. |
| 2        | The phone computes the name and amount of a triggering interaction, then hides the entire source line. Dense drops also replace several causes in a single frame. | Put one brief, stationary cause beside the existing calculator. Prioritize a verdict, fusion, or large applied change and combine repeats. |
| 3        | Looking Glass raises a reproduced payout from 429 to 644. The receipt omits its 215 points. Extra chips and passive base upgrades also go unnamed.                | Give the payout factor an explicit receipt entry. Show which card spawned a chip or modified its base value.                               |
| 4        | A full Galton–Escher board reached Closing quota on its first drop in 96 of 96 seeds. Adding Dalí raised median payout from 49.58× quota to 268.22×.              | Test diminishing returns on extra-chip catcher multipliers. Compare the same seeds before changing global quotas.                          |
| 5        | Several shop choices buy the same immediate result or require a board condition that the shelf leaves implicit.                                                   | Start with Toll Peg. Preview copy targets and surface the conditions that wake specialist cards.                                           |

## Frame cost and input

These are WebGL submissions from a production build at **390 × 844 CSS pixels**, DPR 1, touch enabled. The opening has two installed parts. The full board has 72 rank-III parts, 24 motifs and six gallery cards. The menu, Workshop and Mint figures are six-frame spot checks. Drop figures use 20 aiming frames and 26 playback frames per board.

| Screen or phase        | Median draw calls per frame | Median submitted triangles per frame |
| ---------------------- | --------------------------: | -----------------------------------: |
| Title                  |                         294 |                            1,331,225 |
| Workshop               |                         277 |                            1,320,829 |
| Mint                   |                         311 |                            1,327,993 |
| Opening board, aiming  |                         277 |                            1,320,829 |
| Opening board, playing |                         296 |                            1,328,809 |
| Full board, aiming     |                         279 |                            1,355,389 |
| Full board, playing    |                         341 |                            1,379,355 |

The renderer allocates entries for every socket in multiple peg families. A peg that uses one bezel leaves zero-scale entries in the other families. In a separate live A/B on the opening board, skipping only groups with a zero linear transform in **every** instance changed submissions from **1,320,829 to 478,429 triangles** and **277 to 253 draw calls**. That removes 842,400 submitted triangles before changing a visible peg or chip model. Multipass rendering is included. The game also uses a four-sample half-float render target and an output pass. Profile that cost on hardware after fixing the empty batches. [Peg instance transforms](../src/render/cabinetView.ts) · [Render target and frame loop](../src/render/stage.ts)

The single sampled synchronous launch handler took **29 ms** on the opening board and **66.8 ms** on the full board. It runs the complete drop, persists the result, builds scoring contributions, updates the UI and starts playback before returning. These samples measure JavaScript click-handler time. The browser used Chromium with SwiftShader, and its playback frame intervals ranged from tens of milliseconds to seconds. Those wall-clock intervals do not establish Android frame rate or touch-to-display latency. The submission counts and the empty-batch A/B can be reproduced on a hardware GPU. [Launch sequence](../src/app/main.ts) · [Persistence](../src/app/controller.ts)

Two independent warm Node passes gave the following 95th-percentile timings. The ranges separate run-to-run variation from differences between boards. The simulation column times the entire pure launch command, including state progression. Receipt calculation happens at settlement.

| Per-drop work       |      Opening | 24-peg Mint Closing | 72 pegs, six cards | 72 pegs, visitor and two constructions |
| ------------------- | -----------: | ------------------: | -----------------: | -------------------------------------: |
| Launch command      |   3.7–4.1 ms |          3.0–5.9 ms |         6.8–9.5 ms |                           12.2–13.2 ms |
| Round contributions | 0.22–0.23 ms |        0.23–0.34 ms |       0.92–1.10 ms |                           0.77–1.09 ms |
| Drop receipt        | 0.11–0.35 ms |        0.29–0.39 ms |       1.87–2.08 ms |                           1.07–1.26 ms |

Two smaller opportunities follow. The aim guide reads layout, writes CSS, then reads layout again on each applicable rendered frame. Cache the track rectangle across resize, pan and zoom and measure the resulting layout cost. A stopped Workshop or stage summary still has a cabinet underneath it. Redraw that cabinet when its view or feedback changes. The Mint already sends away-calibration work to a worker. If release still hitches after profiling on a phone, measure simulation, persistence and first paint separately before moving Contract work off-thread. [Aim placement](../src/ui/aimBar.ts) · [Away calibration](../src/app/measureAway.ts)

## What the player can see

At the full-board sample below, fourteen Sugar Pegs carry the same persistent value, 195. The small blue chips share a gold rim and similar screen size with their neighbors. The purple chip can be picked out, but a player looking up to identify a trigger has to find the chip again among those rings.

![Full 72-socket board in motion on a 390-pixel portrait screen, with the active chips among repeated peg badges](screenshots/audit-full-board.webp)

- **The cause is present and invisible.** At a live score of 3,010, the DOM contained a Mint Peg gain and its Echo Chamber repeat. At 26,548, it contained a Sugar Peg gain, an Echo Chamber repeat and a Renaissance dollar. The source element had `hidden=false`, computed `display:none` and a height of zero. The opening and in-game reduced-motion samples showed the same issue. Preserve the existing score bar and layout height. Use its reserved area for one short cause, with a readable text label and a static treatment under reduced motion. [Mobile HUD styling](../src/ui/styles.css) · [Source update](../src/ui/hud.ts)
- **The last event can bury the important event.** The presenter holds one latest source per frame. Across the 96 full-six drops there were 35,059 events with score operations or cash. At a constant 60 rendered frames per second, those events occupied only 12,186 two-tick windows at 1× and 9,635 eight-tick windows at 4×. That leaves room for 35% and 27% of individual cues respectively under this model. The equivalent opening-board figure at 1× was 95%. The model excludes rail slowdowns and display stalls. Group each chip’s burst by cause, then select by applied swing and gameplay significance. [Event batching](../src/app/main.ts) · [Playback clock](../src/render/playback.ts)
- **A boss can change the outcome quietly enough to look inert.** Seed 12, round 4, aim 400, no pass. The Auctioneer cut the projected payout from **528 to 396** at tick 957, the final tick of a continuing drop. Finish clears the pending cue before the receipt takes over. Carry “Auctioneer −132” into the settled HUD. A central board animation is unnecessary. [Visitor verdicts](../src/core/run/visitors.ts) · [Final presentation](../src/app/main.ts)
- **Give motion and permanence different visual weights.** Keep the chip silhouette above the peg highlights. Show a peg’s stored number prominently when it changes or is inspected, then quiet it during flight. Keep face markings for color-independent tracking, the impact squish, and the final landed chip. The reduced-motion sample also submitted about 1.38 million triangles per frame. Accessibility and rendering quality need independent controls. [Peg badges](../src/render/cabinetView.ts) · [Chip rendering](../src/render/discsView.ts)

## Score arithmetic and attribution

The audit independently replayed integer chips, multiplier thousandths, caps, half-up rounding, Looking Glass, tax, signed bank movement and the zero floor. It compared each scored event with the live HUD model, then checked banked points, wallet changes, receipt cash and summed round-contribution rows at settlement. **All 672 drops and 152,569 intermediate scored events passed.** The cohort included 32 negative payouts, 20 taxed drops, nine mirror payouts and all eight visitors. No physics safety sweep or final tally ceiling fired. Simulation arithmetic checks start from the committed operations. They cannot establish that every card emits its intended operation. [Arithmetic](../src/core/scoring.ts) · [HUD model](../src/app/models.ts) · [Audit harness](../tools/scoring/gameplayAudit.mjs)

- **Looking Glass has a reproduced accounting defect.** Seed 30,001, aim 400, previous slab 11. The unmirrored result pays 429. Half-up rounding gives `429 × 1.5 = 643.5 → 644`. The card’s event carries the factor in the tally and has an empty operations list. The receipt skips the line and keeps the mirror factor even when computing a source’s removal. Its three displayed source values are 486, 215 and 158. The 215 beside Bins belongs to the bin’s marginal calculation. Round Stats already credits the separate mirror adjustment correctly. [Receipt calculation](../src/app/receipt.ts) · [Round Stats](../src/app/roundContributions.ts)
- **Structural effects need a different explanation.** Keeping seed 30,001 and aim 789 fixed, the opening pays 3,705. Adding Escher yields 11,165, Prism Cascade yields 63,039 and Polarity Polish yields 6,936, each tested individually. Each card is absent from its own receipt. Show “returned one chip,” “spawned three copies,” or “raised plain-peg base,” using actual trigger counts. Summing those counterfactual deltas would double-count shared work. Keep additive points in Round Stats and identify the contribution method in the receipt. [Score sources](../src/app/receipt.ts) · [Receipt presentation](../src/ui/receiptView.ts)
- **Playback and the Curator passed their focused checks.** Four representative ledgers, including a negative launch and a full board, delivered the same ordered events and settlement at 1×, 2×, 4× and immediate Skip. The Curator seed-1 / round-4 / aim-400 case covered frames 3 and 0, paid 328, and awarded zero Frontispiece edge bonuses before and after a save round-trip. [Playback](../src/render/playback.ts) · [Reproduction cases](../tools/scoring/gameplayAudit.mjs)

## Full-board difficulty

All rows below use the same first drop of round 10 Closing and the same 96 seeds. The full board repeats rank-III Mint, Echo Chamber, Sugar, Jackpot and Furnace pegs with 24 motifs. Its imported-socket quota surcharge is already at the 4× maximum. The 24-peg fixture is an established Mint layout with Dalí, Steady Hand and Brass Resonance. Payout multiples are per-seed payout divided by that seed’s quota.

| Board and gallery                | Median payout / quota | P95 payout / quota | First drops reaching quota |
| -------------------------------- | --------------------: | -----------------: | -------------------------: |
| 24-peg Mint                      |                 0.17× |              3.48× |                      13/96 |
| 72 pegs, empty gallery           |                 1.32× |             10.02× |                      55/96 |
| 72 pegs, Escher                  |                 6.73× |             29.65× |                      91/96 |
| 72 pegs, Galton                  |                24.26× |            195.20× |                      96/96 |
| 72 pegs, Prism Cascade           |                27.68× |            631.77× |                      93/96 |
| 72 pegs, Galton and Escher       |                49.58× |            358.47× |                      96/96 |
| 72 pegs, Galton, Escher and Dalí |               268.22× |          4,841.99× |                      96/96 |
| 72 pegs, six-card gallery        |               322.10× |          3,328.89× |                      96/96 |

The six are Galton, Escher, Dalí, Magritte, Violet Fusion and Twin Hopper. The same board had a median of one landing with an empty gallery and four with the pair. Replacing every Sugar Peg with a Two-Faced Peg still cleared 96/96 first drops. A second full layout cycling twelve other and shared part types cleared 94/96 with all six cards. These are ceiling tests on freshly constructed snapshots. They do not estimate the frequency of acquiring such boards in a played campaign.

Hard Closing exposes the difference between points and routing. With the full six-card setup, **89/96** opening drops reached quota while lighting fewer than five columns. Standard Closing finished on the first drop in 96/96 runs. Hard Closing finished within four drops in **94/96**, with a median of two drops. Keep the column objective visible after the meter fills. Test a reduced multiplier for subsequent forked or returned landings and a limit on how often an extra landing can claim a full-strength splash. Compare ordinary boards, last-drop comebacks and Hard Closing alongside the ceiling builds. [Catchers and Savants](../src/core/sim/simulateDrop.ts) · [Closing rules](../src/core/run/step.ts)

## Which items earn a slot

Screened all **110 distinct cards** against paired controls. Six motifs can be used on a peg or a gallery card, giving **116 tested applications × 64 seeds**. Each pair has the same aim, wallet and prior board memory. Each peg was placed at the first reachable eligible plain contact, with a legal fallback for paired parts. This measures what a choice does when given an opportunity. It does not measure shop frequency, winning strategy or long-term player preference. The full table includes cash and changes to the ordered landing rows and columns. [Card-by-card results](balance/gameplay-card-screen.csv) · [Card rules](card-index.md)

| Decision                                                   | Evidence                                                                                                                                                                                                                                                     | Suggested change                                                                                                                         |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Rework Toll Peg first                                      | At base rank, Toll costs $3, takes 20 chips and gives $2 per hit. Mint costs $4, adds 35 chips and gives the same $2. Paired median payout moved **−253** with Toll and **+750** with Mint. Both produced median **+$4** and changed zero landing sequences. | Give the toll a distinctive economic payoff or a deliberate loss synergy. Until then, reduce its prominence on the general shelf.        |
| Combine Row Ledger and Column Ledger into one draft choice | Both are $7 persistent base-score cards keyed to an axis. Each changed payout in 64/64 trials and changed neither cash nor landing sequence. Median gains were +605 and +1,320.                                                                              | Offer one Ledger with a row/column choice if reducing gallery clutter. Preserve existing orientations and the ability to read old saves. |
| Gate copy pegs by target quality                           | Tracing Peg and Mirror Peg both fell back to +5 when their copy target was empty. On the sparse fixture both had median payout change −78. Their target and face rules give them distinct jobs on built boards.                                              | Show the copied socket and effect in the placement preview. Give a clear fallback indication before the player spends cash.              |
| Reduce early overlap among landing-only discs              | Honeycomb and Loaded Die both changed payout in 64/64 trials and changed no landing sequence or cash. Their median gains were +624 and +336. Deadeye paid in 12/64 and rewards a specific launch decision.                                                   | Separate Honeycomb and Loaded Die in introductory offers. Keep Deadeye’s aim challenge.                                                  |
| Retune Prism Cascade alongside the Savants                 | A $7 normal relic produced a +59,886 median change on the sparse fixture. Galton’s was +26,543. On the full board Prism alone beat quota 93/96 times.                                                                                                        | Include Prism in any extra-landing experiment. Restricting only legendary cards misses a comparable engine.                              |
| Protect cards with demonstrable non-score value            | Pocket Magnet changed cash in 30/64 and changed score in zero. Steady Hand stretches a sweep from 1,500 to 2,143 ms. Extra Token adds a fifth Closing drop. Non-Euclidean opens a seventh frame. Violet Fusion triggered in 83/96 full-six drops.            | Keep these identities. For Rift, multi-chip, miss-trigger and gallery-capacity items, show their prerequisites in the shop or inspector. |

Chain Bell and Relay are also worth keeping separate. A full neighbor pulse and a directed forward pulse support different layouts. Their paired median payout changes were +1,160 and +278. Zero immediate payout for Grounding Strap, Full House, Sympathetic Bins or an intentionally hit Minimalist socket is weak evidence for a cut. Those items require a Rift, accumulated distinct bins, shared landings or a miss. [Targeted Rift and landing tests](../src/core/sim/workshopExpansion.test.ts) · [Relic conditions](../src/core/content/relics.ts)

## Reproduction and acceptance

Use Node 22.18+ and the repository dependencies. The measured host used Node 24.24 on an x86-64 Xeon. The first seed is 30,001. Each board has eight excluded warm-ups in the timing sweep. Percentiles use the nearest rank. The visitor fixture rotates two legal constructions, disc types, gallery composition and the sign of the launch. The item screen uses round 6, a $14 wallet, a Brass Resonance partner and zero to two prior drops of shared board memory. Positive and negative payout differences include any resulting path change.

```sh
node tools/scoring/gameplayAudit.mjs drops 96
node tools/scoring/gameplayAudit.mjs sensitivity 96
node tools/scoring/gameplayAudit.mjs closing 96
node tools/scoring/gameplayAudit.mjs cases
node tools/scoring/gameplayAudit.mjs catalogCsv 64
```

For browser measurements, build with `npm run build` and use a Python environment with Playwright and Chromium. The optional probe serves the build on loopback, loads isolated local saves and prints raw samples. Use `--executable` for a local Chromium binary. Omitting `--software` allows the browser’s default graphics backend.

```sh
python tools/scoring/mobileRenderAudit.py --software fresh full geometry menu workshop mint reduced
```

I would accept the first pass after repeating the same boards on a physical midrange Android phone and a higher-refresh phone. Measure input-to-first-visible-motion and p95 presented frame time across 30 sustained drops, including a warm device. Initial targets are release feedback within 50 ms, p95 frames within 16.7 ms at 60 Hz, or 33.3 ms in a fallback quality mode. For visibility, verify that a player can identify the chip, the last major scoring cause and any House deduction at 1× and 4× with full and reduced motion. For score correctness, the mirror example must explicitly credit +215 and the original ledger, bank and wallet checks must continue to pass.
