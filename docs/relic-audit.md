# Relic audit · rules 0.67.0 to 0.69.0

## Workshop

Across 5,000 first Workshops (seeds 1–5,000, starter board, level 2, no rerolls or owned relics), 1,388 paid relic packs had at least one of the issues below. None did after the change. Some packs had multiple issues.

| Measure                                                          | Before | After |
| ---------------------------------------------------------------- | -----: | ----: |
| Packs with Hinge, Ditto Mark or Grounding Strap without a target |    706 |     0 |
| Packs repeating a shelf relic                                    |    209 |     0 |
| Packs repeating a launch, gravity, bounce, listener or edge role |    557 |     0 |
| Legendary cards drawn                                            |    285 |   285 |

The shop checks the board when rolling stock. Later purchases and rearrangements can change which relics will trigger. Role substitutions preserve rarity and require a distinct alternative.

## Scoring

The figures below count drops that beat a matched control without the relic. Each setup uses 96 seeds starting at 52,001 from the stock gallery trials in `tools/scoring/cardAudit.mjs`. Scores include changes in flight and landing. They do not measure cash, meter control, later drops or the value of a saved charge.

| Relic      | Starter before → after | Mixed before → after | Full before → after | Mixed median lift before → after |
| ---------- | ---------------------: | -------------------: | ------------------: | -------------------------------: |
| Redshift   |                24 → 32 |              47 → 51 |             49 → 50 |                       -3% → +12% |
| Rail Jet   |                18 → 24 |              32 → 34 |             28 → 33 |                          0% → 0% |
| Velvet Rim |                41 → 54 |              46 → 52 |             49 → 52 |                       -4% → +13% |

Rail Jet still depends on reaching a side rail slowly. A fast crossing or a toll leaves its charge intact. Velvet Rim rewards repeated impacts on the same PLONK. Redshift rewards covering more rows while red.

Row Ledger now pays 1 + floor(hits / 5) per direct hit up to +7, counting the current hit. Column Ledger pays 2 × (1 + floor(hits / 9)) up to +6. Row overtakes Column at 30 hits in the same lane. Both carry over across drops.

## All gallery cards after the changes

Each cell shows higher / lower payouts out of 96. The remainder tied the control. A tied score can be appropriate for cards that change the meter, act on a later drop or require a partner.

| Card               | Starter |   Mixed |    Full |
| ------------------ | ------: | ------: | ------: |
| Twisted Ribbon     |  40 / 0 |  63 / 0 |  65 / 0 |
| Twin Hopper        |  41 / 7 |  27 / 5 |  18 / 6 |
| Brass Resonance    |  89 / 0 |  96 / 0 |  92 / 0 |
| Polarity Polish    |  95 / 0 |  96 / 0 |  90 / 0 |
| Pocket Magnet      |   0 / 0 |  11 / 0 |  92 / 0 |
| Extra Token        |   0 / 0 |   0 / 0 |   0 / 0 |
| Steady Hand        |   0 / 0 |   0 / 0 |   0 / 0 |
| Gilded Notch       |   3 / 1 |   3 / 3 |   2 / 7 |
| Grounding Strap    |   0 / 0 |   0 / 0 |   0 / 0 |
| Looking Glass      |   1 / 0 |  14 / 0 |  14 / 0 |
| Full House         |   0 / 0 |   0 / 0 |  42 / 0 |
| Bookends           |  19 / 0 |  65 / 0 |  67 / 0 |
| Antipode Launcher  | 43 / 53 | 49 / 47 | 56 / 40 |
| Pendulum Drop      | 17 / 31 | 32 / 16 | 40 / 18 |
| Solar Inversion    | 63 / 33 | 72 / 24 | 66 / 30 |
| Euclid’s Chord     | 25 / 20 | 32 / 44 | 23 / 23 |
| Klein Loop         | 35 / 13 | 38 / 32 | 36 / 53 |
| Aperture Shift     |  38 / 2 | 42 / 21 | 40 / 32 |
| Gold-Notch Mitosis |  20 / 6 |  11 / 9 | 14 / 12 |
| Prism Cascade      | 75 / 14 | 78 / 18 | 41 / 13 |
| Bin Echo           |  86 / 2 | 76 / 20 | 61 / 35 |
| Ghost Reel         | 38 / 10 | 42 / 22 | 46 / 26 |
| Billiard Resonance |  11 / 0 |  29 / 0 |  66 / 0 |
| Violet Fusion      |   8 / 3 |  16 / 6 | 23 / 17 |
| Chorus Effect      |  26 / 0 |  96 / 0 |  96 / 0 |
| Sympathetic Bins   |   6 / 0 |  17 / 0 |  80 / 0 |
| Frontispiece       |  79 / 0 |  73 / 0 |  67 / 0 |
| Hinge              |  89 / 0 |  88 / 0 |  91 / 0 |
| Ditto Mark         |  89 / 0 |  88 / 0 |  91 / 0 |
| Colophon           |  79 / 0 |  73 / 0 |  67 / 0 |
| René Magritte      |  31 / 9 | 39 / 30 | 75 / 21 |
| Salvador Dalí      |  96 / 0 |  96 / 0 |  96 / 0 |
| M.C. Escher        |  95 / 1 | 77 / 19 | 48 / 48 |
| G. de Chirico      |  95 / 0 |  96 / 0 |  96 / 0 |
| Joan Miró          |  89 / 0 |  96 / 0 |  93 / 0 |
| August Möbius      |  40 / 0 |  63 / 0 |  72 / 0 |
| Euclid             |  38 / 1 |  60 / 3 | 62 / 10 |
| Francis Galton     |  89 / 6 | 73 / 23 | 68 / 28 |
| Row Ledger         |  95 / 0 |  96 / 0 |  96 / 0 |
| Column Ledger      |  95 / 0 |  96 / 0 |  96 / 0 |
| Heavy Coin         | 69 / 26 | 69 / 27 | 60 / 33 |
| Lodestone          | 37 / 31 | 53 / 43 | 46 / 49 |
| Return Trip        |  33 / 0 |  58 / 0 |  59 / 0 |
| Tally Stick        |  40 / 0 |  49 / 0 |  36 / 0 |
| Kingmaker          |  96 / 0 |  96 / 0 |  96 / 0 |
| Kickstart          | 45 / 50 | 51 / 45 | 48 / 46 |
| Moon Dust          | 42 / 51 | 53 / 43 | 52 / 42 |
| Iron Heart         | 49 / 45 | 51 / 45 | 50 / 42 |
| Spring Rim         | 70 / 24 | 69 / 27 | 59 / 34 |
| Velvet Rim         | 54 / 35 | 52 / 44 | 52 / 39 |
| Sidecar            |  41 / 7 | 21 / 11 |  16 / 8 |
| Rail Jet           | 24 / 16 | 34 / 29 | 33 / 38 |
| Redshift           | 32 / 21 | 51 / 45 | 50 / 45 |
| Skipping Stone     | 49 / 45 | 45 / 51 |   0 / 0 |
| Wishbone           | 58 / 26 | 61 / 33 |  33 / 9 |
