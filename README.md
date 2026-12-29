# PLÖNK

**Blue falls. Red rises.** Send a chip through either rail and it comes back on the other side, flipped. Build a board that can score in both directions, beat ten levels of a Contract, then see how far it can go in Endless.

**[Play in your browser](https://macmayo1993.github.io/MobiusPlonk/)** · [All 156 cards](docs/card-index.md) · [Controls](#controls-and-saves) · [Run locally](#development)

<p align="center">
  <img src="docs/screenshots/31-orbit-title.png" width="35%" alt="The spiral circles the playable PLÖNK title over the live cabinet">
  <img src="docs/screenshots/32-live-score.png" width="28%" alt="The live score and drop calculation above the peg board during a Contract">
  <img src="docs/screenshots/33-hard-closing.png" width="28%" alt="Hard Closing with the score goal met and two of five required columns lit">
</p>

[First drop](#your-first-drop) · [Scoring](#how-a-drop-scores) · [Contracts](#contracts) · [Bosses and hazards](#bosses-and-hazards) · [Workshop](#workshop) · [Cards and combos](#cards-and-combos) · [Mint](#mint) · [Shoppe](#shoppe)

## What's new

Current rules **0.80.0** · December 16, 2026

- **Make point hits count.** When one chip has 1 million base and ×1,000 mult, a boosted blue hit adds 8 million points. [See how hits scale](#how-hits-scale).
- **Build a pair with Magritte.** Flip or make 16 peg hits to copy a chip’s base and multiplier. Each half then scores independently and doubles on landing. [See all eight Savant changes](#the-eight-legendary-savants).
- **Look inside the glass.** The cabinet has a beveled edge, deeper peg shadows and brushed metal trim. The two strongest airborne PLONKs light nearby surfaces, and powered chips reflect their face colors in the glass.
- **Follow the payout.** A catcher compresses with the impact, light runs to its backstop and the PLONK’s final personal score flies to the counter. A positive drop lights the case in gold at 1M, blue at 100M, violet at 1B and champagne at 1T. From 1B, the pegs you hit light up in order, once each. You can keep playing during the effect.
- **Watch each PLONK power up.** Its own points light the rim at 1K, add sparks at 10K and charge the ring at 100K. Look for orbiting diamonds at 1M, a double helix at 10M, bending light at 100M and a gravity lens at 1B. The halo fractures at 100B and twists into a Möbius strip at 1T. A loss can cool the chip back down.
- **Follow a chain.** A pulse travels between linked pegs, the relic that answered lights up, and multiplying hits send out rings. Look for mint stitches when a hazard is protected and red arrows turning outward when Turnabout reverses a penalty.
- **Sweat the last PLONK.** On a round's final drop, time slows near the catchers and gold frames mark the ones that would reach the goal from here.
- **See and hear the big moments.** Bosses arrive in the dark, one hazard at a time. A cleared level sends a gold wave through the pegs you hit. Each rail crossing turns the sky over: red after an odd number of flips in a drop, back to normal after an even number and when the drop ends. Music builds as you near the goal. Tap to skip a boss entrance or a clear. Turn the music off in **Settings → Music**.
- **Steer in flight.** A ribbon of light joins your thumb to the PLONK, which banks into the lean. The level, side rails, glass and trails follow your steering force while the board stays still. Hold either side of the board to guide a Contract drop, or select **Tilt** in **Settings → Steering** to bend it with your phone. [How steering works](#controls-and-saves)
- **[Four counter pegs and Turnabout](#countering-hazards)** reward you for playing into the house’s hazards. Compare shows which sockets protect each hazard.
- **The drop bar** has a rolling chip with a short trail that shows which way it’s moving. The guide connects the chip to its launch lane, even when you zoom in. The PLONK rack sits beside the zoom controls so loading a chip keeps the bar centered.
- **Overkill** adds up to three bonus Seals, a free upgrade, a Rare or better Peg Pack and a Savant choice when you exceed the Closing target. [See the thresholds](#overkill).
- **[Six peg combinations](docs/card-index.md#neighboring-pegs)** activate when their parts sit next to each other. While you place or drag a part, lit paths show every socket that completes one. A diamond marks the link. Move either part to change the pairing.
- **Compare** on a peg card tests two positions against your current layout. **Peg stats** shows quiet sockets and each installed part’s direct share of the previous level.

- **Choose your board.** New Game offers three. **Möbius** is the classic: rails flip a PLONK. On the **Cylinder** rails never flip, so you need an Inverter Gate, a red twin or a crit to reach the top row. On **Klein** one column is open at both ends, and each PLONK can fall through it once.
- **Carry three [special PLONKs](docs/card-index.md#special-plonks).** Tap **Rack** next to zoom or in **See board**. Pick one for your next drop, or press **Standard** to hold your specials. A critical launch spends one copy on the lead chip. A dark launch keeps it ready. Upgrade a design once and every copy in this Contract gets the same rank.
- **Twelve new rank III effects** give pegs new interactions. A second Compound bank keeps the multiplier. Mirror plays both faces, Tracing copies two eligible neighbors along the row and Splitter Prism shares 35% of the parent’s score with the twin.

- **Six new peg parts** move Rubber Band, Stencil, Bad Press, Vanishing Point, Supernova and Wet Paint onto the board. Find them in Peg Packs, the Workshop and the Mint. They take no gallery slots. Existing saves keep the frames they already own.
- **Landing bonuses** scale with the PLONK that earned them. Three Rubber Band bounces give +75% at landing. Stack that with a Called Shot bullseye for ×1.75 again. Sympathetic Bins now raises a column by 10% per landing, up to ×2 for the run.
- **Between drops**, check the points you just banked, how far you are from the goal and the number of drops left. Tap **Aim next drop** to return to the meter. The drop counter turns red for the last attempt.
- **[19 interactive relics](docs/card-index.md#relics)** let you aim for a particular catcher, share points between chips, play off a previous path, move hazards and shape the board. Tap a frame between drops to choose targets. Try **Compare → Set up** in the Workshop to see the same release with different settings without spending cash.
- **Follow a path.** Bookmark launches an extra chip from a previous contact on its opposite face. Stencil prints the strongest direct peg score from the previous drop. Bad Press banks lost base and mult from drains and pays both back at double on contact.
- **Workshop deals.** With The Pawn Shop or Layaway, open **See board → Deals**. A pawned part returns after the next Closing. A reservation costs $1 now and locks the remaining price until the next Workshop. Collect it before leaving. An unusable item returns the deposit.
- **[Ten motion relics](docs/card-index.md#relics)** change your launch, gravity, bounce and opening chip count. Watch the fittings on the aim marker and on each PLONK. Try Kickstart with Spring Rim for a strong first ricochet, or Sidecar with Iron Heart for two chips that gain weight separately. Rail Jet accelerates slow rail exits. Skipping Stone boosts light taps. Hit the middle row with Wishbone to send an opposite-face twin back up the board, then let Redshift strengthen its pull on red.
- **[Individual scoring](#how-a-drop-scores).** Each PLONK carries its own score and mult. Open Receipt to see the chips ranked by payout. Five new pegs and Kingmaker let chips interact.
- **[Plan around penalties](#bosses-and-hazards).** Open **See board** to scout the next level. The quota screen closes before the new penalty lights up.

- **[The House Always Wins](#the-house-always-wins)** brings eight opponents to Contracts. Check the lower-left badge before you drop.
- **Tap the title.** The spiral circles the whole word, the chip spins inside the Ö, and the separate Play and recovery buttons are gone. The opening book has larger Yes and No buttons and three color-coded destinations.
- **Follow a drop.** The translucent score bar moves with the live calculation. During a drop, the Skip bar names the scoring source and shows what it added. Chips are 15% smaller than in the previous build, with curved enamel faces and a bright metal rim. Pegs compress on impact and spring back. Violet Fusion keeps its amethyst finish through a trip around the band.
- **Time a crit.** The drop starts where the marker is when you press the bar. A gold hit launches a pair from opposite ends of the same column. A chip caught in a fast flip loop now rebounds off the rail.
- **Plan the finish.** Midgame goals have risen, the Workshop previews the next hazard, and three bosses have alternate rules for crowded boards. Escher shares one return across the whole drop. A six-step difficulty ladder on each board gives a win somewhere to go.
- **Keep your run.** If a Contract save fails, **Unsaved · Retry** lets you try again. The usual Continue path still loads saved runs.

## Your first drop

Tap anywhere on the title screen. With a saved run it continues, and **New game** starts over. Swipe, or use the bar at the foot, to turn the cabinet to [the Mint or the Shöppe](docs/screenshots/39-mode-menu.png). On a first visit, answer **No** to watch a worked example and try a practice drop, or **Yes** to choose where to play.

| Page       | What you do                                                                                                        | What you spend              |
| ---------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| **PLÖNK**  | Continue a run, or choose a board and a difficulty step and start a new one. Build a scoring board between levels. | Cash earned during this run |
| **Mint**   | Run an automatic board, merge chips and upgrade your Mint board.                                                   | Brass earned in the Mint    |
| **Shoppe** | Open Peg Packs, choose Mint upgrades and unlock finishes.                                                          | Seals from Contract clears  |

For a first run, choose **Möbius** and **step 1**, and start with the stock board. The first goal is **420 points in two drops**. Watch the moving chip on the drop bar, then tap anywhere on the bar when the chip reaches gold. The timing determines the column. Aim for the green Mint Peg when you need cash and the orange Furnace Peg when you need multiplier.

## How a drop scores

The starter cabinet has **72 pegs in 11 rows**, with six catchers at each end. Each chip starts with **8 base points × 1.00 mult**. A hit, pulse or penalty adjusts only the chip that triggered it. A rail flip keeps its score. A split adds a fresh chip and leaves the parent’s score intact. Cash stays shared.

Round each chip’s base × mult to the nearest point, add those scores, then apply drop bonuses and tax once. For example, three chips at 200 × 2, 100 × 5 and 300 × 3 pay **1,800**. Doubling the first chip adds 400 for a total of **2,200**.

- **Inheritance Peg** charges a future split. **Conductor Peg** shares its mult with nearby chips.
- **Equalizer Peg** divides base points among active chips. **Vampire Peg** takes base points from the richest other active chip. **Compound Peg** banks a chip’s score as its new base and resets mult to ×1.
- **Violet Fusion** combines both rounded scores at ×1 before its own reward. **Kingmaker** doubles the best chip after all landings. Looking Glass and Galton’s closing multiplier affect the whole drop.

| Event                                             | Ordinary effect                                                                                  |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Blue hits a plain peg                             | +8 PLONKS                                                                                        |
| Red hits a plain peg                              | +0.15 mult                                                                                       |
| Cross a side rail                                 | +15 PLONKS and +0.25 mult. Reappear at the same height on the opposite side and reverse gravity. |
| Hit an Inverter Gate                              | Flip in place. This does not count as a rail crossing.                                           |
| Land in column 3 or 4 after a rail crossing       | Collect the catcher reward plus 25 PLONKS and 0.35 mult.                                         |
| Return to the same multiplier catcher in one drop | Every landing earns the printed factor on that chip, including repeats and split chips.          |

| Catcher row, left to right |    1 |   2 |   3 |   4 |   5 |    6 |
| -------------------------- | ---: | --: | --: | --: | --: | ---: |
| Top · red rises            |   ×4 | +40 |  ×2 |  $3 | +40 | ×1.5 |
| Bottom · blue falls        | ×1.5 | +40 |  $3 |  ×2 | +40 |   ×4 |

**Why cross?** Suppose a blue chip hits five plain pegs, crosses once, hits two plain pegs on red, then lands in the top ×2 center catcher. It has 8 + 40 + 15 + 25 = **88 PLONKS**. The multiplier goes from 1.00 to 1.25 to 1.55, doubles to 3.10, then gains 0.35. The drop pays **88 × 3.45 = 303.6, rounded to 304**. That leaves 116 points to earn on the second Preview drop.

### Read a peg hit

The peg stays visible while its rim lights up. Four diamonds mean PLONKS, diagonal cuts mean mult and a ridged edge means cash. Inward red arrows flag penalties. Mint-green plus signs mark a Rust or Leech payout reversed by a Quotient Peg. Reduced motion keeps the shapes in place as they fade.

### Aim, risk and playback

- The chip normally takes **1.5 seconds** to cross the bar. The gold notch covers **7%** of it. Tap when the chip grows gold wings for a crit. Blue drops from the top and red shoots up from the bottom, both for the cost of one drop.
- The striped ends each cover **7.5%** of the bar. Tapping when the chip shows a minus sign launches a nega-PLONK. It dives through the twist and subtracts its payout from the round score, down to zero. You keep cash earned on the drop. The Red Sweep boss adds two more danger zones.
- A chip locks its face after **six flips within two seconds** or **12 total flips**. Further rail contacts bounce it back into play. A drop can have six live chips. Trigger generation stops at 800 scoring contacts or 60 simulated seconds.
- **Skip** keeps all steering applied so far and finishes the remaining flight with no further input. Automatic drops keep their original result.

### How hits scale

Each PLONK uses its own base and mult just before contact. Its first three boosted hits at each socket scale with that account. A hit at the printed value uses no charge. A rail flip keeps the count. New chips get their own counts.

| Direct hit                      | Starting reward | At 1M base × 1,000 mult | Points added |
| ------------------------------- | --------------: | ----------------------: | -----------: |
| Blue plain                      |         +8 base |             +8,000 base |           8M |
| Red plain                       |      +0.15 mult |               +7.5 mult |         7.5M |
| Blue plain with Polarity Polish |        +15 base |            +15,000 base |          15M |
| Full unranked Abacus            |        +48 base |            +48,000 base |          48M |

- **Base** starts growing above 1,000. Each printed point adds 0.1% of the base above 1,000, up to 8% extra per award. **Mult** starts growing above ×20. Each printed +0.20 adds 1% of the mult above ×20, also up to 8%. Add the extra to the printed reward, rounding base to whole points and mult to thousandths.
- **Multiplying pegs** pay the full factor on the first three factor hits by each chip at that socket. Further hits pay half the portion above ×1. For example, ×2 becomes ×1.5. Visiting another peg leaves the count intact. Catchers still pay their full factor.
- **Copies** from Echo Chamber and Fractal repeat the resolved amount. Pulses, pass-throughs, negative hits, cash, transfers and refunds receive no new scaling. A copier running a part directly counts at its own socket.
- **Large hits** show the change in that chip’s score in points when the gain reaches 10,000. Mixed factor hits, capped scores and separate motif labels keep their original units. Replay marks boosted hits as **Scaled** and reduced factors as **Half bonus**.

[See the affected relics and five new landing rewards](docs/card-index.md#scaling-and-landing-rewards).

### Read the score

The number on the moving bar is the **round score**, including the current drop as it plays. A floating tag follows each active chip. The main display counts the live drop once, even when several chips are in motion. Ribbons under the bar call out combos as they trigger. If you banked 120 and the next drop shows 88 × 3.45, the bar reaches **424**. The percentage stops at 100% while the score can keep climbing.

Tap **Receipt** under the drop track or **Last receipt** in Pause. A House adjustment stays beside the receipt or appears on the round-clear summary. The receipt shows Looking Glass’s rounded payout adjustment and counts chips created or returned by relics.

If a drop falls short, the path stays on the board above the recap. The change beside the round name is the actual score added or lost, including deductions that stop at zero. Tap **Receipt** for the calculation or **Round stats** for the whole round. **Aim next drop** returns you to the board with the meter ready. It never launches a chip for you.

After a [round clear](docs/screenshots/37-stage-clear.png), soft trails show the final drop. Each trail changes color when a PLONK flips and breaks at rail crossings and teleports. **Start Gala** and **Start Closing** show the next goal and drop count. After Closing, check your rewards on **Open Workshop** or **Run results**.

Tap **Replay** on the results or select a PLONK on the receipt to [watch its replay](docs/screenshots/40-plonk-replay.gif). Follow its hits and score from launch to landing. Pause, drag the slider to any point, or focus the slider and use the left and right arrows to inspect individual events. With reduced motion on, the full path appears immediately. Press **Replay** to watch it move.

After a big drop, **Share clip** turns the top PLONK into a short portrait video with its score. It stays on the device until the player shares or saves it. The replay page can make one of any PLONK that scored.

**Round stats** breaks down triggers, base points, multiplier, cash and the biggest catcher hit by source. **Records** tracks best drop, furthest level, best total, wins, rail crossings and Mint progress.

## Contracts

Each level has three rounds with independent goals. **Preview** gives two drops, **Gala** three and **Closing** four. Clear a goal early to advance. The score resets each round while the installed board, gallery and wallet carry forward. If you run out of drops before meeting the round goal, the Contract ends.

Each board has its own **difficulty ladder**. Every step keeps the rules below it and adds one more. Win a step to open the next on that board and earn a card.

| Step | Name          | Adds                                                |
| :--: | ------------- | --------------------------------------------------- |
|  1   | Standard      | Meet the score goal in every round                  |
|  2   | Hard Closing  | Level 10, Closing also needs five different columns |
|  3   | Thin Purse    | Clearing a level pays $2 less                       |
|  4   | Early Trouble | Every hazard arrives one level sooner, from level 1 |
|  5   | High Goals    | Every goal is 20% higher                            |
|  6   | Last Call     | Closing gives three drops, not four                 |

**Hard Closing** adds its second requirement only in **Level 10, Closing**. Reach the score goal and land in **five different columns** across that round's drops. Top 3 and bottom 3 light the same column. The lights stay on between drops. If you hit 100% with four lit, use the remaining drops to find one more.

### Goals and rewards

These are the actual targets for a stock opening board. The hazard column shows the cumulative count when the board has room. Seals are awarded once per completed level.

| Level | Cabinet challenge | Preview |   Gala | Closing | Hazards | Seals |
| ----: | ----------------- | ------: | -----: | ------: | ------: | ----: |
|     1 | First Contact     |     420 |    840 |   1,400 |       0 |     4 |
|     2 | First Fitting     |     583 |  1,166 |   1,944 |       1 |     3 |
|     3 | Hot Rails         |     905 |  1,810 |   3,016 |       2 |     3 |
|     4 | Live Circuit      |   1,488 |  2,976 |   4,960 |       3 |     2 |
|     5 | Boss              |   2,970 |  5,940 |   9,900 |       4 |     2 |
|     6 | Back Under Load   |   4,872 |  9,744 |  16,240 |       5 |     2 |
|     7 | Redline           |   7,193 | 14,386 |  23,976 |       6 |     2 |
|     8 | Triple Fault      |   9,828 | 19,656 |  32,760 |       7 |     2 |
|     9 | Breaking Point    |  13,776 | 27,552 |  45,920 |       8 |     2 |
|    10 | Final boss        |  19,092 | 38,184 |  63,640 |       9 |     6 |

- Preview takes **30%** of the adjusted level goal. Gala takes **60%** and Closing takes **100%**. The game rounds each goal to the nearest point. [See the base quotas and calculation](src/core/content/contract.ts).
- Each extra occupied socket at the **start** of a Contract adds **15%** of the level-adjusted target. A single-peg invention raises the first Closing from 1,400 to 1,610. A pair raises it to 1,820. Pegs installed later leave this factor alone. For heavily preloaded boards the increase is capped at three times the round’s base target before level scaling.
- Levels **3 and 7** have High Tension. The meter runs 35% faster and the crossing multiplier bonus doubles.
- You start with **$4**. Entering the Workshop pays **$4 + $1 per unused Closing drop**, plus **$5** after a boss. The first three clears earn **10 Seals**, enough for a Peg Pack. A full ten-level win earns **28 Seals**.
- After victory, choose **Continue to Endless** to keep the build. Each new base quota grows by 2.15×, rounded to the nearest 50 before the round split. Expect nine hazards, another boss every fifth Endless level and three Seals per clear.

## Bosses and hazards

The Workshop previews the next boss. The run seed picks a boss for levels 5 and 10, then every fifth Endless level. Consecutive bosses differ.

| Boss              | Rule                                                                                            | How to prepare                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Half Measure      | A drop with no rail crossing pays half.                                                         | Point a Vane Magnet toward a rail. A gate flip alone will not qualify.       |
| Dead Seam         | Crossings lose their base points and mult.                                                      | Use red hits and landing bonuses.                                            |
| Dull Steel        | Plain pegs pay half. On a full board, multiplier catchers lose half their bonus instead.        | Stack part and motif rewards before landing.                                 |
| Double Drain      | Doubles Rust and Leech losses. If no hazards fit, each landing drains 20% of mult.              | Use Quotient Peg to turn nearby losses into gains or build more base points. |
| Red Sweep         | The meter runs 50% faster with two extra red zones.                                             | Steady Hand slows the sweep. Gilded Notch broadens gold.                     |
| Off Balance       | Sideways gravity alternates left and right on successive drops.                                 | Allow for the pull when choosing a column.                                   |
| The Customs House | A Counterweight pushes toward a tolled rail. If no Toll fits, outer-column landings halve mult. | Watch the notches or aim toward the middle.                                  |

Level 1 is clear. Each new level adds one hazard at a fixed socket. The board keeps earlier hazards in place through Preview, Gala and Closing. Endless keeps the final layout. Use **See board** in the Workshop to check the next layout and tap a hazard for its effect. The quota page opens first. Tap **Begin** or wait to reveal the board and highlight the new hazard.

| Level | New hazard     | Row | Peg from left |
| ----: | -------------- | --: | ------------: |
|     2 | Rust Peg       |   4 |             3 |
|     3 | Leech Peg      |   8 |             5 |
|     4 | Turnstile Toll |   5 |             1 |
|     5 | Counterweight  |   6 |             3 |
|     6 | Wet Ink        |   7 |             2 |
|     7 | Crowd Control  |   3 |             6 |
|     8 | The Shutter    |  11 |             5 |
|     9 | Rift           |   9 |             2 |
|    10 | Rust Peg       |   2 |             5 |

The table uses the 72-peg cabinet. Count rows from the top. Building on a target moves that hazard to the nearest suitable free socket, keeping later targets clear when possible. Check the placement preview before committing. Only installed parts protect a socket. Motifs on their own sleep under a hazard. The top row stays clear. If a special hazard cannot fit, a Rust Peg takes its place. A full board gets no new hazards.

| Hazard         | What to watch                                                                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Rust Peg       | Lose 20 PLONKS plus 20% of the portion above 500 PLONKS. Rebound more slowly.                                                            |
| Leech Peg      | Lose 0.30 mult plus 20% of the portion above 10 mult.                                                                                    |
| Rift           | Get pulled through the twist. For two seconds after returning, the dark chip's scoring works against the drop. At most one Rift appears. |
| Turnstile Toll | First crossing free. Fill two notches on this rail. The next crossing costs 15% of mult, with no bonuses or card triggers.               |
| Wet Ink        | Each of the three marked pegs pays once per drop.                                                                                        |
| Crowd Control  | Every third distinct chip costs 15% of mult, waits one second and exits sideways.                                                        |
| The Shutter    | Two extra payouts close the catcher to repeats. Land there to reopen it.                                                                 |
| Counterweight  | Three hits on one pan kick toward the other rail. An opposite hit cancels one weight.                                                    |

Rust and Leech also drain a share of their respective tallies starting in Level 6. The rate climbs from **10% to 30%** in five-point steps, then stays at 30%. Both percentage losses use the tally before the hit and round separately.

At level 10, hitting Rust with 1,500 PLONKS costs **670**. That includes the flat 20, 450 from the level rate and 200 from the 1,000 above the threshold. An adjacent Quotient Peg cancels the entire loss and pays up to **80 PLONKS** for Rust or **1 mult** for Leech per hit, even during Double Drain.

### Countering hazards

| Peg          | How to use it                                  | What you keep                                                                            |
| ------------ | ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Aegis        | Hit it before Rust or Leech.                   | One shield blocks the next exposed drain and Rust slowdown. Hit Aegis again to recharge. |
| Fast Pass    | Place next to Turnstile Toll or Crowd Control. | Keep the multiplier, rail triggers and momentum. Skip the wait.                          |
| Skeleton Key | Place next to Wet Ink or The Shutter.          | Marked pegs and the catcher keep paying on repeats.                                      |
| Gyroscope    | Place next to Counterweight or a Rift.         | Stop both pans from kicking. A guarded Rift loses its pull and becomes a normal bounce.  |

Direct hits on any counter add **16 base and 0.40 mult**. Each kind of counter awards **+50% at landing** on the first save for that PLONK. Upgrades raise this to **60%, 75% and 100%**. The three stationary counters work without a hit. When several cover a post, the highest rank gets the save.

**Turnabout** is an $8 Epic relic. Rust and Leech pay their full drain, even during Double Drain. That level 10 Rust hit above would give **+670**. Toll and Crowd Control add 15% mult instead of taking it. Rifts return clean, repeats stay open and Counterweight kicks stop.

Every different hazard type reversed adds **25%** to that PLONK’s landing bonus. Upgrades raise the rate to **35%, 50% and 75%**. Reversing Rust, Leech and Toll makes a 1,000,000 landing worth 1,750,000 at base rank or 3,250,000 at rank III before other bonuses and the score cap. Repeat hits still reverse. Counter pegs can earn their own bonuses on the same drop. Turnabout is inactive during negative launches and while the Curator covers its frame.

## The House Always Wins

A seeded visitor takes **levels 4 and 8**, then **13, 18, 23…** in Endless. The Workshop names the next visitor. Tap the **lower-left badge** between drops for the active rule and bid prices. The original bosses still appear in levels 5 and 10. The House applies score adjustments once at settlement, before the next round is decided. A diving Nega-PLONK skips these adjustments.

| Visitor       | How to play                                                                                                                                                    |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bookmaker     | Avoid the brass marker on your previous best-paying column for $2. Landing there costs 30% of mult.                                                            |
| Curator       | Up to two dimmed gallery cards sit out. The covers shift by one frame after each launch.                                                                       |
| Cartographer  | Land in the indicated columns in order, from either side. Until you finish the route, a drop with no progress costs 20% of mult.                               |
| Collector     | Your best-scoring part from the previous drop sits out with its partner. If there was no matching part, the first installed part sits out.                     |
| Illusionist   | Watch the printed prizes. Top and bottom trade rewards on even-numbered drops.                                                                                 |
| Mimic         | The biggest gain from your last drop reduces the next payout by up to 35%.                                                                                     |
| Mathematician | Before drop bonuses, keep total base points between 10 and 100 times the sum of the chips’ multipliers to avoid a 25% penalty.                                 |
| Auctioneer    | Accept a 25% mult penalty or buy protection for one drop. The price starts at $3 and rises by $1 per drop within the round. Pay $4 more for +25% mult instead. |

## Overkill

Each threshold pays once per level when you finish Closing. Use the displayed target, including any Mint adjustment. From step 2, the last Closing still requires all five columns. Seals go directly to the Mint. Open **Overkill** in the Workshop to use the remaining prizes before you enter the next level. Continue into Endless to spend the prizes from the final Contract level.

| Closing score ÷ target | Additional reward                                 |
| ---------------------: | ------------------------------------------------- |
|                     2× | 1 Seal                                            |
|                    10× | 2 more Seals                                      |
|                   100× | Your next eligible Workshop upgrade is free       |
|                 1,000× | Keep one of three Rare or better pegs             |
|             1,000,000× | Choose one unowned Savant. You need a free frame. |

The rewards stack. At a target of 100,000 a billion points earns all but the Savant. A trillion earns everything. Rerolls leave the bonus pack intact. The normal free draft is separate.

## Workshop

**Compare placements.** Open a peg card, tap **Compare** and select A or B to change its socket. Teal marks a potential pair. Amber marks an existing part. Five practice releases use matching positions and seeds on the current board and on each proposed layout. The median describes a typical payout. Wins count how often a layout beat the original for the same release. Each trial starts fresh, so a part that grows over several drops can take longer to pay off. Selecting a result highlights the socket for your confirmation.

**Peg stats.** Each percentage is the direct change in live score attributed to that part divided by points banked across all rounds of the last level. Pegs can influence routes without direct contact. The remaining points include bins, stamps, relics and other sources. Moving or replacing a part can leave its new socket without a matching history.

After Closing, check the next level's rule before spending. **See board** lets you inspect placement through the book page. **Back to Shoppe** returns to the offers.

| Offer              |             Cost | What you get                                                                                                            |
| ------------------ | ---------------: | ----------------------------------------------------------------------------------------------------------------------- |
| Peg Pack           |             Free | Keep one of three parts. The first Workshop offers at least one routing part.                                           |
| PLONK Pack         |               $4 | Stock one special chip in the three-slot rack.                                                                          |
| Relic Pack         |               $6 | Choose a gallery card. Each reveal has a 2% Legendary roll when eligible.                                               |
| Three shelf offers |           Varies | Parts, parts with a bundled motif, gallery cards or standalone motifs. Shelf prices rise by $8 per purchase this visit. |
| Reroll             | $3, then $4, $5… | Refresh the shelf and any untaken free choices. Once you keep a free peg, rerolling cannot grant a second one.          |

All 19 interactive relics can appear in the first Workshop on a standard starter board. Within a rarity, every eligible relic has the same chance. Release on gold for a pair. With Trading Places, both chips can earn base even if they miss each other. Bookmark adds a chip from the previous path once per round.

**Try a new peg.** Place Rubber Band below a cluster to bounce back through it. Aim through Vanishing Point to pulse nearby pegs without bouncing. Supernova charges from incoming scores and fires at 400. Teal arcs show Wet Paint drying on neighboring sockets for future drops.

| Relic draw                     | Common | Uncommon | Rare |  Epic | Legendary |
| ------------------------------ | -----: | -------: | ---: | ----: | --------: |
| Relic Pack                     |    58% |      27% |  10% |    3% |        2% |
| Shelf slot that rolled a relic |  43.2% |   19.44% | 7.2% | 2.16% |       28% |

The shelf first rolls for the item type. A relic slot keeps its 28% Savant roll. The remaining 72% uses the regular 60/27/10/3 split. These figures assume every tier has eligible cards.

A paid pack reveals up to three choices. Keep one or skip. **Undo** can reverse eligible edits and purchases. Opening a paid pack or rerolling locks in earlier decisions. A bundled motif adds half its usual price, rounded up.

Tap an installed special peg between drops to inspect, move, upgrade or delete it. A Vane Magnet's **Rotate** action turns its arrow by 45°. A paired part moves and upgrades as a unit. Deleting it removes both ends and their ranks.

### Upgrade cards

Use **Upgrade cards** for installed parts, eligible gallery cards and every special PLONK design in your rack. Rank III is the **PLONK** upgrade. A Glass Peg stops shattering, a Furnace pulses at full strength on both faces and an Ember Peg keeps its heat on a miss.

| Target                          |       Rank I |    Rank II |   Rank III |
| ------------------------------- | -----------: | ---------: | ---------: |
| Contract peg                    |           $4 |         $7 |        $11 |
| Eligible relic or stocked PLONK |           $2 |         $4 |         $9 |
| Mint peg                        | 25,000 Brass | 2.5M Brass | 150M Brass |

Each special PLONK is used once. Its ranks last through this Contract and Endless, including future purchases. Savants and motifs have no separate upgrade ranks.

## Cards and combos

Tap an owned card to see its conditions and progress. Antipode Launcher lets you set the starting end. Euclid’s Chord lets you choose two portals. Select two sockets and tap **Use this pair**. In the Workshop, select a Vane Magnet socket and use **Turn** to preview the direction before placing it.

**Receipt** lists direct rewards and shows what happens if each source is removed from the recorded route. **Card activity** shows copies, returns, shared contacts, and conditions that missed. A chip can change a route without earning a separate score. The [card balance results](docs/card-efficacy.md) cover all 95 pegs, relics and Savants.

**Daily board**, on the title, is one shared board a day: three drops, one try, and a result to send. It leaves your run alone.

There are **156 cards**. Runs can offer 126 of them from the start, and **30 are earned**: 12 by clearing levels 2 to 7 on any board, and one for each of the 18 difficulty steps. A new card joins your next run, never the one you are playing. **Pause → Card Index** is an album: play a drop with a card to collect it, then press it to pick it up. A locked card says what earns it. Prices, rarity filters and every requirement are under **How to play → Index**. Open **Tutorial Book** to try the [Field Guide’s interactive examples](docs/screenshots/38-field-guide.png). Its five chapters cover the basics, card types, combos, Savants and the house rules. Choose a card or hazard to jump to its effect. Pause or replay the example, then choose **Scene** to return to the chapter example. **How to play** is the quick reference.

| Collection                                          | Count | How it works                                                                                                |
| --------------------------------------------------- | ----: | ----------------------------------------------------------------------------------------------------------- |
| [Peg parts](docs/card-index.md#peg-cards)           |    66 | Install on sockets to change a bounce, trigger a neighbor, copy a score or build a bank.                    |
| [Relics](docs/card-index.md#relics)                 |    67 | Change the launch, motion, score or payout from a gallery frame.                                            |
| [Legendary Savants](docs/card-index.md#savants)     |     8 | Share gallery space with relics and change how the board resolves a drop.                                   |
| [Special PLONKS](docs/card-index.md#special-plonks) |     8 | Load Carbon Copy, Deadeye, Flywheel, Honeycomb, Loaded Die, Split PLONK, Switchback or Washer for one drop. |
| [Motifs](docs/card-index.md#motifs)                 |     7 | Apply a finish to a socket or card. The card index compares both effects side by side.                      |

### Gallery order

The six frames above the board read **left to right on blue** and **right to left on red**. Put Frontispiece on the left and Colophon on the right to favor blue landings. Reverse them for red. Ditto Mark repeats what its immediate neighbor just paid, looking left on blue and right on red. Drag cards or long-press one and tap another to rearrange them. Selling a card returns half its base price, rounded down.

A socket keeps its motif when the part is replaced. **Euclidean** adds base points, **Surreal** adds mult, **Abstract** multiplies the first activation, **Renaissance** pays cash, **Fractal** repeats scoring and **Minimalist** rewards a miss. The card-only **Non-Euclidean** motif opens a seventh frame while equipped.

### Builds to try

- **Violet Fusion + Gilded Notch.** The wider gold zone makes opposite launches easier. When blue and red collide, they fuse for +50 PLONKS and +0.50 mult. The purple chip also collects the other face's plain-peg reward on each eligible hit. A purple landing also pays the opposite mirrored catcher and counts its column in Hard Closing. At rank III, a purple landing multiplies mult by 1.5.
- **Ledger.** Choose rows or columns when you buy the card or pick it from a pack. A row starts at +1 per direct hit and gains another point every 10 hits, up to +4. A column starts at +2 and rises by two every nine hits, up to +6. The ledgers carry through the run.
- **Lodestone + Heavy Coin.** Special pegs pull passing chips and the chip becomes 20% wider. Leave an exit lane near the catcher you want.
- **Return Trip + Tally Stick.** Aim for two rail crossings by the same chip. Return Trip gives +30 PLONKS on the second crossing and pays ×1.5 mult on landing back on the starting face. Each crossing adds a +0.05 notch to the stick. The first landing pays the accumulated notches. Keep up to 60 notches. A drop with no crossing removes one.

**Growth limits matter on a full board.** Abacus banks +4 per direct hit up to 48, or 64 at rank III. Pulses pay the bank without growing it. Jackpot feeders share one bank per bottom catcher, capped at 200 or 350 with a max-rank feeder. Pendulum Weight can paint up to +32 per socket. Monolith grows through peg changes and Ouroboros through crossings. Both cap at ×1.75 per hit, rising to ×2.25 at rank III.

### The eight Legendary Savants

| Savant             | What changes                                                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| René Magritte      | Flip at a rail or gate, or hit pegs 16 times. An opposite-color twin copies base and mult. Both land for ×2. No repeat or negative splits. Max 2 pairs per drop.         |
| Salvador Dalí      | Splash both neighbors, wrapping at the edges. Each slot can multiply a launch chip once per drop. Repeats and copies add only the mult above ×1.                         |
| M.C. Escher        | Once per drop, the first catch pays and sends a blue PLONK back to the top. It keeps the mult (×1 to ×5) and any used Magritte split.                                    |
| Giorgio de Chirico | A mirrored peg pays +24 base on blue or +0.40 mult on red. Hit its reflection to earn both on that pair for the rest of the drop.                                        |
| Joan Miró          | Link the first 6 different pegs each drop. From link 3, a new link pays +15 base and +0.15 mult per link. The first revisit to each linked peg from then on pays double. |
| August Möbius      | A rail or Inverter Gate flip adds 30% of that chip’s mult, at least +2 and at most +20. All chips share a 2s recharge.                                                   |
| Euclid             | Rail flip → replay the last stretch backward on the new face, skipping drains. Add +20 base and +0.25 mult per replayed hit, up to 10 hits. Shared 2s recharge.          |
| Francis Galton     | Fork twice per drop. Park in slot 3 or 4 for ×1.25 on that chip. On the last try or a drop that already clears, multiply by this round’s center count, up to ×4.         |

Magritte counts direct hits separately for each PLONK. Passing through a peg or hitting one disabled by Wet Ink does not count. At the six-chip limit, the next eligible hit or flip can still make the pair once a slot opens. A twin inherits the score when Magritte’s frame is read, so put a mult boost earlier in the reading order.

Möbius and Euclid each have a separate recharge shared across chips. Galton counts both rows. An Escher warp leaves the slot empty, so only a chip that stays earns the center reward. In Hard Closing, an early clear still requires all five lights.

## Mint

<p align="center">
  <img src="docs/screenshots/34-mint.png" width="30%" alt="A Bronze chip dropping from chute three above the six-slot Mint rack">
  <img src="docs/screenshots/35-shoppe.png" width="30%" alt="The Seal Shoppe with 30 Seals, a Collector’s Peg Pack and the Mint Board Exhibition">
  <img src="docs/screenshots/36-peg-pack.png" width="30%" alt="Choosing a Mint invention from a freshly opened Peg Pack">
</p>

Your Mint runs its own board. Start with **one Bronze chip and six rack slots**. Buy more chips, expand to **12 slots**, select one of six chutes and drop manually or let the hopper launch ready chips. Up to eight can be airborne. Each chip rests after landing.

Merge two matching chips by dragging one onto the other, selecting both or using **Merge**. Pay the Brass fee to make one chip worth **3×** as much per drop. Higher tiers rest longer. Keep a few lower tiers ready so the hopper has something to launch.

| Chip     | Unlock level |  Value | Rest after landing | Brass to merge a pair into the next tier |
| -------- | -----------: | -----: | -----------------: | ---------------------------------------: |
| Bronze   |            1 |     1× |                 3s |                                      100 |
| Silver   |            1 |     3× |                 5s |                                    1,000 |
| Gold     |            1 |     9× |                 7s |                                   12,500 |
| Sapphire |            3 |    27× |                10s |                                  200,000 |
| Ruby     |            5 |    81× |                13s |                                     2.5M |
| Amethyst |            7 |   243× |                16s |                                      25M |
| Emerald  |            9 |   729× |                20s |                                     200M |
| Diamond  |           11 | 2,187× |                24s |                                       1B |
| Möbius   |           13 | 6,561× |                32s |                                 Top tier |

- **Brass** starts at one per 100 points before tier and Mint bonuses, rounded to the nearest whole Brass with a minimum of one. A drop that crosses the seam earns double. Lifetime Brass raises your Mint level up to 15, adding 10% per level after the first.
- **Hopper** unlocks at level 2 and shortens the launch interval. **Night Shift** unlocks at level 3 and extends away time. **Polish** unlocks at level 4 and adds 20% Brass per rank.
- **Away earnings** start after a minute away, including time spent in a Contract. The Mint estimates half the hopper's output for up to two hours. Six Night Shift upgrades extend the cap to eight hours.

### Bring a Mint invention into a Contract

A fresh Contract starts with the Mint Peg and Furnace Peg. You may bring **one invention** from the Mint and choose where to place it. Its rank and orientation travel with it. A mirrored pair uses two sockets and counts as one selection.

After **Level 3**, trade the original free Peg Pack for a different unused Mint invention before rerolling or taking the free pick. This is a way to add a second invention without raising the starting quota factor. A pack part has five Contract uses and wears out after the fifth. Only selecting it for transfer consumes a use. An anchor makes it permanent. You earn one anchor at Mint levels **3, 6, 9, 12 and 15**.

## Shoppe

The **Avante Garde Carde Shoppe** spends Seals on the Mint. New Mints start with **30 Seals**. Open the Mint Board Exhibition to check charges and apply anchors.

| Purchase             |      Seals | Effect                                                  |
| -------------------- | ---------: | ------------------------------------------------------- |
| Collector's Peg Pack |         10 | Choose one of three parts to install on the Mint board. |
| PLONK stamp          | 4 / 8 / 12 | Each permanent rank adds two Brass per chip released.   |
| Double PLONKS        |          2 | Launch two chips per drop for two hours.                |
| 4× Brass             |          4 | Earn quadruple Brass for two hours.                     |
| Aurora / Porcelain   |      3 / 5 | Unlock a cosmetic Mint chip finish.                     |

Only one timed boost can run at once. Both count while away.

## Controls and saves

| Action                   | Touch or mouse                       | Keyboard                                   |
| ------------------------ | ------------------------------------ | ------------------------------------------ |
| Start                    | Tap the PLÖNK title                  | Enter or Space                             |
| Launch / finish playback | Press the moving track / tap Skip    | Space                                      |
| Steer in flight          | Tilt or hold and slide on the board  | Hold left or right                         |
| Drop in the Mint         | Select a chute and drop              | Left or right, then Space                  |
| Place a part             | Tap a valid socket                   | Arrow keys, then Enter. Esc cancels.       |
| Rearrange the gallery    | Drag, or hold and tap a second frame | Focus a card and use Shift + left or right |
| Pause a Contract         | Tap the pause icon                   | Esc or P                                   |

- **Steering** starts on **Touch**: hold a side of the board during a drop, or use the arrow keys. For tilt, before launching, open **Pause → Settings → Steering → Tilt** and allow motion access if prompted. Hold the phone comfortably, then check the blue level and tap **Recenter** if needed. If your browser needs permission again, tap **Tilt** on the HTTPS game page.
- **In flight**, lean left or right to pull all free PLONKS in that direction, including red chips rising from below. The first 3° are neutral. At 20° the pull reaches 12% of normal gravity. The blue level under Skip shows the pull. Start at 1× for more time to react. Touch and arrow keys also work in Tilt mode. The practice drop steers too. Mint drops and tutorial examples stay automatic.
- **Board view** supports 100–200% zoom in 25% steps. Use the zoom buttons or scroll wheel, then drag to pan. Tap the percentage to fit the board.
- **Settings** includes 1×, 2× and 4× playback, volume, sound, vibration, screen flashes, score popups and System, Full or Reduced motion. Reduced motion keeps the camera still and marks a crossing with rail flashes.
- **Fullscreen** starts on supported touch browsers when you tap the title. Toggle it in Settings. On iPhone, open the game in Safari and use **Share → Add to Home Screen → Open as Web App**.
- **Saves** live in this browser on this device. The game saves the launch immediately. For steered drops it also checkpoints the steering applied in flight. Reopening finishes the remaining flight with neutral steering. If **Unsaved · Retry** appears, retry before closing the tab. **Pause → Save to Mint** leaves the Contract available under **PLÖNK → Continue**. Older saves with identifiable 58-peg layouts keep their original cabinet. [Legacy save details](docs/legacy-cabinet-recovery.md)

## Development

Use **Node.js 22.18+** and **npm 11.6+**. The repository pins npm 11.6.2.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Append `?seed=123` to seed a **new** Contract, or `?ladder` to open every difficulty step and card for testing. Reproduce a drop with the same rules version, board, seed and input sequence. The TypeScript simulation records a ledger and chip paths. Three.js plays them back. Practice shots, previews and rendering use separate randomness.

| Command                                           | Purpose                                                   |
| ------------------------------------------------- | --------------------------------------------------------- |
| `npm run check`                                   | Type-check, lint, check formatting and run the test suite |
| `npm test`                                        | Run the tests once                                        |
| `npm run build`                                   | Build into `dist/`                                        |
| `npm run preview`                                 | Serve the production build locally                        |
| `npm run balance`                                 | Compare opening drops across seeds                        |
| `node tools/runbot.ts --runs 100 --strategy both` | Compare greedy and random Contract runs                   |
| `node tools/runbot.ts --steer rails`              | The same runs with an imperfect hand steering             |
| `node tools/dailyBot.ts`                          | How often each kind of steering beats the daily goal      |
| `node tools/savantBalance.ts shots 32`            | Compare Savant combinations on seeded drops               |

### Further reading

- [Architecture](docs/architecture.md) · [Design log and art direction](docs/design-log.md) · [Original game design](docs/Mobius_Plonk_Game_Design.pdf)
- [Scoring audit](docs/scoring-audit.md) · [Paired crits](docs/paired-crit-audit.md) · [Flip loops](docs/flip-loop-audit.md) · [Gameplay performance](docs/gameplay-performance.md)
- [Contract targets](src/core/content/contract.ts) · [Current rule constants](src/core/content/rules.ts) · [Card definitions](src/core/content) · [Mint economy](src/meta/mint.ts)

The floating cabinet takes its cue from René Magritte. The afternoon shadows draw on Salvador Dalí and Giorgio de Chirico. Look closely at the title and the shadows already tell you how to play. **P** and **L** cast theirs down. **N** and **K** cast theirs up.
