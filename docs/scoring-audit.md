# Scoring audit and repeated ×4 catcher experiment

This report describes the original trace PR at `d6230527`. Check out that revision to reproduce its tables. The subsequent rules and held-out results are in [Scoring calibration](scoring-calibration.md).

## Rules and replay baseline

The replay fingerprints were captured before the trace changes at commit `372d4e54a5ad963c9b3fb4ec4f334c840628038b` (rules **0.37.0**). The fixture builder pins loadouts, peg ranks, motifs, gallery order, hazards and starting state. The manifest pins the serialized starting save and each aim, outcome, event stream, physics tracks, payout, cash and next run state. Audit metadata is excluded from the event hashes. The fixed-seed tests run via the existing `npm test` CI job.

The in-game Receipt shows the movement actually applied to the round. Its **Download scoring trace** button exports the ordered ledger with per-operation before/after values, repeat labels, cash attribution, mirror and tax settlement, and the stage's applied score and wallet movement. Stage rollover can reset the next state's score even when the just-completed stage earned points. Round-clear cash is listed separately from drop cash.

## Catcher candidate

The first direct landing on each ×4 slab keeps ×4. A later direct landing on the same row and slab adds **+0.50 mult** in its place. Dalí, Sympathetic Bins, other slab effects and Galton's formula stay at baseline. The candidate runs the full drop and its closing eligibility check again with the same seed, aim and loadout. A tool-only Node loader swaps one exact line in a separate process. Vite and the deployed game use the ordinary rules.

```sh
node tools/scoring/catcherExperiment.ts compare 1 256
node tools/scoring/catcherExperiment.ts compare 10001 256
```

Each row uses 256 paired first drops. The aim policy follows `tools/savantBalance.ts` with no deliberate red misses. Stages start from zero on the same board and seed so the quota and closing eligibility can be compared. Fresh uses the starter board at round 1, midgame is a round-5 standard-gallery proxy, Mint is a synthetic upgraded round-10 Mint board, and Stack is forced Galton + Escher on the starter round-10 board.

### Calibration seeds 1–256

| Loadout | Stage | Median payout ÷ quota | P95 payout ÷ quota | One-drop clears | Drop cash total |
| ------- | ----: | --------------------: | -----------------: | --------------: | --------------: |
| Fresh   |     1 |                 5.34× |             80.67× |           95.3% |            $385 |
| Fresh   |     2 |                 2.23× |             33.61× |           75.4% |            $385 |
| Fresh   |     3 |                 1.34× |             20.17× |           57.8% |            $385 |
| Midgame |     1 |                 0.30× |              5.56× |           22.3% |            $398 |
| Midgame |     2 |                 0.12× |              2.32× |           11.7% |            $398 |
| Midgame |     3 |                 0.07× |              1.39× |            7.8% |            $398 |
| Mint    |     1 |                 0.17× |             13.66× |           23.8% |          $4,141 |
| Mint    |     2 |                 0.07× |              5.69× |   14.5% → 14.1% |          $4,141 |
| Mint    |     3 |                 0.04× |              3.42× |     9.4% → 9.0% |          $4,141 |
| Stack   |     1 |         4.55× → 3.04× |   144.27× → 74.16× |   71.1% → 68.4% |          $2,843 |
| Stack   |     2 |         1.50× → 0.88× |    60.11× → 30.90× |   54.3% → 47.7% |          $2,843 |
| Stack   |     3 |         0.74× → 0.53× |    36.07× → 18.54× |   42.2% → 32.0% |          $2,843 |

### Held-out seeds 10001–10256

| Loadout | Stage | Median payout ÷ quota | P95 payout ÷ quota | One-drop clears | Drop cash total |
| ------- | ----: | --------------------: | -----------------: | --------------: | --------------: |
| Fresh   |     1 |                 6.24× |            111.90× |           91.8% |            $445 |
| Fresh   |     2 |                 2.60× |             46.63× |           69.1% |            $445 |
| Fresh   |     3 |                 1.56× |             27.98× |           57.8% |            $445 |
| Midgame |     1 |                 0.31× |              4.99× |           23.8% |            $370 |
| Midgame |     2 |                 0.13× |              2.08× |           10.2% |            $370 |
| Midgame |     3 |                 0.08× |              1.25× |            6.6% |            $370 |
| Mint    |     1 |                 0.15× |              4.75× |           23.0% |          $3,561 |
| Mint    |     2 |                 0.06× |              1.98× |           12.9% |          $3,561 |
| Mint    |     3 |                 0.04× |              1.19× |            5.1% |          $3,561 |
| Stack   |     1 |         3.19× → 2.37× |   157.00× → 64.03× |   64.5% → 62.1% |          $2,881 |
| Stack   |     2 |         0.91× → 0.68× |    65.41× → 26.68× |   48.8% → 43.8% |          $2,881 |
| Stack   |     3 |         0.55× → 0.41× |    39.25× → 16.01× |   37.1% → 31.2% |          $2,881 |

## Readout

- On held-out stage 1, the forced stack's median fell from **38,420 to 28,543** against **12,040**. Its P95 fell from **157.00× to 64.03× quota**, and one-drop clears fell **2.3 percentage points** (165 to 159 of 256). The 60,142 median from the earlier run used a different sample or setup. These figures compare the exact paired samples listed here.
- The forced stack had **75** repeated direct ×4 landings in each held-out stage and **98** in each calibration stage. Its held-out stage-one Galton closing count fell from 83 to 82. The candidate changes whether some drops qualify to close even though Galton's formula stays the same. The remaining high tail warrants a separate Galton and Fractal experiment.
- Fresh and midgame clear counts were identical in both samples. The synthetic Mint lost one clear each in calibration stages 2 and 3, with identical held-out clear counts. Total drop cash was identical in every cell. Neither arm reached the tally ceiling or forced a drop to end in this sweep.
- These are opening-drop trials with fixed loadouts. They do not measure full-run wins, source-level economy across a campaign, or whether both paid Shoppe picks are affordable. Those checks belong in the balancing PR before adopting the rule.

Live payouts, quotas and the rules version stay at baseline. Flip Pair and Double Take are outside this PR.
