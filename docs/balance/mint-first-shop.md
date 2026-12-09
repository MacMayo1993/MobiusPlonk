# How much cash reaches the first workshop?

Under rules 0.51.0, the 500-seal profile reached the first workshop with a median of **$19**. The same Mint under the former full-board import reached it with a median of **$50**. The wallet is measured after the round-clear payment and before any shopping. Seals and brass are separate from this wallet.

| Opening                                                 | Reached shop | Median | 90th percentile | 95th percentile | Maximum |
| ------------------------------------------------------- | -----------: | -----: | --------------: | --------------: | ------: |
| Starter Mint Peg and Furnace                            |      256/256 |    $15 |             $21 |             $24 |     $31 |
| Starter pair plus one selected invention                |      256/256 |    $19 |             $30 |             $32 |     $47 |
| Same invention upgraded to rank 3 with additional brass |      256/256 |    $20 |             $37 |             $41 |     $63 |
| Former full-board import                                |      243/256 |    $50 |             $79 |             $92 |    $137 |

Run `node tools/scoring/firstShop.ts` to reproduce. The fixture starts with exactly 500 seals, spends 10 per pack through the real Mint shop, and prefers Mint, Echo Chamber, Jackpot Peg and Sugar Peg when offered. Mint seed 42 bought 50 packs and finished with 53 occupied sockets, including starter and paired sockets.

For the new opening, the bot evaluated the available designs in three upper-row positions on 16 training seeds (40,001–40,016). It selected a Ledger Peg on the right. All four groups then used the same aim policy and 256 unseen Contract seeds (50,001–50,256). The former board also incurred its original starting-socket quota increase. Cash statistics include arrivals only. In the rank-3 case, only the selected Ledger Peg was upgraded.

These figures describe one collection and one aiming policy. The observed maximum is a sample result. A player who chooses another collection, socket or aim can earn a different amount.
