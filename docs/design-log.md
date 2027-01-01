# Design log

## 2027-01-01 · A peg that beats a hazard shows it

Combinations lit up when placed. A peg that cancels a hazard drew faint lines to every neighbour and
previewed an ordinary hit. It now gets the same treatment as a combination, in teal:

- **While you choose:** every socket that would block a hazard is joined to it and ringed.
- **When it lands:** the hazard starts out live. Light runs from the new peg, a ring springs shut round
  the post, its rust flies off, and it turns teal with a ✓, or a ↺ when it now pays. The sign says
  "Hazard guarded", "Hazard reversed" or "Shield ready", and the placard says what changed. Moving a
  peg does the same with a short message.
- **Then it is shown.** The preview drop carries the coming level's hazards, and each one the peg
  answers starts one step short of its penalty, so a single PLONK can set it off. Crowd Control needs
  three PLONKS and The Shutter needs repeat payouts, so those two still end on an ordinary hit. Aegis
  has to be hit first: 43 of 66 test sockets found a drop that does both.
- **Aegis draws no lasting line.** Its shield travels with the PLONK, so its light fades. A line that
  stayed would say the two pegs are joined, and they are not.
- **The hazards no longer flip back** to the last level's while the new peg is on show.
- **Hazards a Quotient Peg covers now look covered** on the board all the time. Only guard pegs did.

Nothing in the rules changed: this only reads them.

## 2027-01-01 · A real PLONK on the loading screen

The old one was a flat circle with a flat ring. It looked nothing like a PLONK and vanished twice a
turn, when it was edge on. Now the game's PLONK bounces on a peg and lands on its other face each time.

- **It is the game's own model.** `src/ui/boot` holds pictures of each face and of the edge, rendered
  from `createDiscFactory` under the studio lights, with the pearl at 30% and a plain brass bezel: the
  full swirl is too loud at 112 px. If the PLONK's art changes, render these again.
- **It is built in CSS, in the page.** The board's setup can stop the page for a second. Transform and
  opacity keep moving through that, and a canvas or a video would not.
- **The game's stylesheet now comes after it** (`vite.config.ts`). In the head it held back the first
  paint, so a slow connection (1.6 Mbit/s) showed a blank page for 8.3 s. Now it takes 0.25 s.
- **The whole screen is one request of about 36 KB.** The name comes first in the page, so a slow
  connection has something to show.

## 2027-01-01 · PLONKS at 2× and 4×

The speed setting plays the drop faster. Sparks, score pop-ups and peg reactions stay in real time so
they can be read. Three things now follow the drop:

- **A hit is judged in the drop's own time.** Squash was read from speed on the screen and tuned at
  1×, so at 4× plain falling counted as a hit and a PLONK was visibly bent in 70% of its frames (40
  simulated drops; now 20%, and 10% at 1× as before). `Playback.played` says how much of the drop a
  frame showed, which also covers slow motion and held impacts.
- **That time is how far the playhead moved, not what the frame asked for.** A held impact or a
  crossing stops the drop partway through a frame. Counting the whole frame made the other PLONKS
  look slower for one frame, then squash for nothing on the next. Mint lanes stop one at a time, so
  each reports its own (`Flights.played`).
- **Turns and rings keep up with the drop as far as 2×.** Any faster and they only flicker.
- **A crossing takes half as long at 4×:** 0.48 s for the first and 0.25 s for the second, because
  the drop waits for it. At 1× and 2× the times are unchanged.

## 2026-12-31 · PLONKS with weight, and straight back to aiming

**An ordinary drop no longer opens a page.** This changes the 2026-12-14 recap, which followed every
drop. That page took one exact tap to leave and slid the board away and back, about a hundred times
a run, to repeat a score the window had already counted live. Now:

- The meter goes live as soon as the last PLONK settles. A strip under the track keeps what the
  drop did and what is left to go, and opens the same results page on a tap.
- A drop worth a quarter of the goal, or one that takes points away, is counted over the board
  first (`COUNT_FROM`). Any press cuts it short.
- Clearing a round or a level, a record, the end of a Daily and the end of a run still open the page.
- Skip and the meter share a place, so a press just after a drop is ignored until the tapping stops.
  It never spends the next PLONK.
- Settings has **Full results page** for players who want it after every drop.

**A PLONK has weight.** It used to be a stiff disc that turned at a fixed rate. It now gives on impact
and rings back, keeps the spin a peg puts on it, leans into its path, and swings a little past flat
when it changes face, on one damped spring, h(t) = h0 e^(-zwt) cos(wd t) (`chipMotion.ts`). All of it
is drawn over the simulated path: where a PLONK goes and what it hits are unchanged.

**You can follow it all the way down.** The gallery's cards are page elements over the picture, so a
launched PLONK vanished behind them for about a fifth of a second. The card it passes now opens a
round window for it.

**The crossing swells.** The band's light went from nothing to full in one frame, which bleached the
case, and the band opened behind a hard moving line. The light now takes 0.12 seconds to come up and
the edge dissolves.

**The score turns like an odometer.** Each old digit rides out as the new one rides in. Before, the
window was empty for a few frames on every hit.

**Steadier frames.**

- Everything a drop can show is drawn once into a single pixel at startup, so no shader or effect is
  prepared mid-drop (`rehearsal.ts`). It was 22 shaders in the first drop.
- A material worn by both plain and instanced meshes made three.js rebuild its settings about twenty
  times a frame. Each kind of mesh now has its own twin of the material (`materialTwins.ts`).
- The page's sparkle canvas keeps its buffer between bursts instead of making a new one per launch.

## 2026-12-29 · Lighter frames, a clear board, and the weakest screens

An audit found one object behind most of the frame's cost and the worst of its clutter: the band
behind the glass.

**The band behind the board shows on a crossing, not at rest.** This changes the earlier rule that
the twist is always in view through the glass. At rest its two faces covered most of the screen to
draw a faint tint and two dark curves behind the pegs. Now it runs in behind the case's side walls
and stops there. A crossing opens it from both rails toward the twist and it closes afterwards, so
the twist appears when it does something. The band beside the case is always whole, and so is the
inside when the board turns.

- The cut follows the eye: each point is carried along its line of sight to the board's plane and
  dropped if it lands between the side walls, so it is hidden from any camera (`bandReveal.ts`).
- The band's glass has no clear coat, and three lamps inside the case are gone. Every lit pixel
  paid for those lamps, lit or not. The ghost still carries its own.
- The composer keeps one full-size target instead of taking turns between two, and the sky painted
  at startup is a small stand-in.

In software rendering at phone size, a level 10 frame fell from about 975 to 570 ms, graphics
memory from 153 to 98 MB, and the first stall at startup by roughly half. The ratios are the finding;
a phone's own times still have to be measured with `?perf`.

**A loading screen.** A turning PLONK stands in the page itself until the board has been drawn
against its painting. If the board cannot start, it says so.

**Screens.**

- Klein's open column is a lit shaft with arrows at both mouths, so the board no longer opens looking
  like Möbius.
- Victory is printed in gold, with the score in foil and a throw of PLONKS. A loss stays plain paper.
- The board view's buttons are the Shoppe's card stock and bookcloth.
- Mint rack values are ink on paper, and a PLONK in the air fades only its picture.
- Savant ribbons are gilt like every other Legendary's. The Daily shows a Savant's name alone, since
  its rule was too small to read there; a tap opens it.
- Zoom, close, pause, settings, Mint and Seal Shoppe controls take a 44 px touch.

Presentation only, so no rules version change.

## 2026-12-29 · A livelier shop, a cleaner board, and pegs before the drop

Three notes from play on a phone.

**The compass needles are gone.** They read as lines pointing at the edges, not as a field turning round the PLÖNK.
Removing them saves a draw call. The reeded glass, pearl, grade and catcher beam stay.

**The glass no longer breaks up on a fine screen.** Each flute refracted the dark round a peg sideways, which a coarse
screen blurred and a phone showed as a patchwork of hard-edged blocks. The flutes still catch the light, but the
picture behind them is refracted through a flat face (`seeStraight` in `looks/finishes.ts`).

**No drop until the pegs are in.** Pegs arriving at the start of a level used to be seated while the meter was already
live, so a PLÖNK could be dropped through a half-built board. The meter now starts when the last peg has settled.
The pegs come in faster to make up for it, and a tap on the board or Space hurries them; it never spends a drop.

**The shop moves like a table of cards.**

- **Inspect:** the card flies from its place on the shelf into a lit alcove, larger than before, and leaves its plate
  mark behind. Arrows turn through the rest of the shelf without closing. Its name is no longer printed twice.
- **Reroll:** the old cards turn face down and gather, the deck is riffled, and the new ones are dealt face up. Rarer
  cards arrive with light. It takes under a second and blocks nothing: a second reroll ends the first at once.
- **Take:** the card flies to where it lives: a relic to its gallery frame as the camera moves in, a peg or motif to
  the placing bar, a PLONK to the next level. A pack's other cards fall away. A refused purchase moves nothing.
- **Text:** figures wear the colour they are paid in (mult purple, PLONKS blue, cash green, landing bonuses amber),
  what sets a rule off is bold, and each rule has its own line. Speeds and counts stay plain, so colour always means
  pay. The words did not change.
- **The house speaks:** the goals line gives way for a moment after a reroll to name the best new card, once it is
  face up.

Presentation only: outcomes, offers and prices are as they were, so no rules version change.

## 2026-12-29 · Thirty cards are earned

A ladder win used to give nothing but the next step, and 97 cards listed a requirement that nothing checked. Thirty
of them now have to be earned:

- **Levels (12 cards):** clearing levels 2 to 7 on any board, the conditions those cards already listed.
- **Ladder steps (18 cards):** one for each step on each board, picked to suit the board. Möbius gives cards for
  flips and both faces, up to Savant Möbius. The Cylinder gives cards that count crossings, up to Galton. Klein
  gives cards that send a PLONK round again, up to Escher.

The other 67 cards with a listed requirement stay open, marked "Future unlock".

**A run keeps the list it began with.** `RunState.locked` is written at the start, so earning a card cannot change
what that seed offers. The card joins the next run. Retry seed reuses the old list, because it promises the same
offers. The same seed can now offer different cards to two players who have earned different ones.

**Where the player sees it.** The step picker names the card a step earns. A level clear announces its cards. The
end screen shows what is new for the next run, or after a loss without any, the closest cards to earn. The Card Index
marks each locked card with what earns it.

**Earlier play counts.** Reaching a level means the one before it was cleared, and a win counts as level 10 and step 1
on Möbius. Runs already under way have no list, so nothing in them is locked.

**Balance.** Locking cards does not make the game harder for the greedy bot. It won, over the same 240 seeds on each
board at step 1:

| Cards          | Möbius | Cylinder | Klein |
| -------------- | ------ | -------- | ----- |
| Every card     | 19.6%  | 21.7%    | 19.2% |
| A new player's | 21.7%  | 30.4%    | 23.3% |

Each is give or take 5 to 6 points. Only the Cylinder's gap is wider than chance would usually give, and it is one of
three comparisons, so it may still be chance. If it is real, a likely cause is that some earned cards want both faces,
which the Cylinder rarely gives. Earned cards are variety, not power. If the Cylinder feels worse as cards open, add
those to its `unsold` list.

**No rules version change.** A run with nothing locked deals exactly as before.

**Not covered.** Mint Peg Packs can still hold a locked peg, and one carried from the Mint can still be placed. The
daily board uses its own fixed lists.

## 2026-12-29 · A six-step difficulty ladder on each board

New Game now asks for a board and a difficulty step. Each step keeps every rule below it and adds one that can be
said in a sentence. Winning a step opens the next on that board, so a finished board still has five more wins in it
and the three boards are worth learning separately.

1. **Standard:** the game as it was.
2. **Hard Closing:** the last Closing also needs five different columns. This was a separate button.
3. **Thin Purse:** clearing a level pays $2 less.
4. **Early Trouble:** every hazard arrives one level sooner, so level 1 has one.
5. **High Goals:** every goal is 20% higher, and Overkill's thresholds rise with it.
6. **Last Call:** Closing gives three drops, not four.

**Rules, not numbers alone.** Only step 5 is a plain score raise. The others change a choice: which columns to aim
for, what to buy first, where to build, and what to save for Closing.

**Balance.** The greedy bot played the same 240 seeds on Möbius at every step.

| Step | 1     | 2     | 3     | 4     | 5    | 6    |
| ---- | ----- | ----- | ----- | ----- | ---- | ---- |
| Wins | 19.6% | 13.8% | 14.2% | 11.3% | 9.6% | 6.7% |

Each is give or take 3 to 5 points, so the slope from first to last is real but no single step is proven harder
than the one before. Thin Purse in particular did not show. Step 6 won 6.7% of 120 runs on both Cylinder and Klein.
The bot does not aim for columns in the last Closing, so step 2 should cost a person less than it cost the bot.
The numbers live in `LADDER_RULES`.

**Hard Closing now has to be earned.** It used to be open from the first run, and now needs one win on that board.
A saved Hard Closing run loads as step 2.

**Earlier wins.** They count as step 1 on Möbius. Which of them were Hard Closings was never recorded, so they
cannot be credited as step 2.

**No rules version change.** Step 1 plays exactly as before. The daily board and the Mint have no steps.

**Known gaps.** The steps carry on into Endless, which was not tuned for them. Harder steps pay no extra seals.

## 2026-12-29 · Three boards: Möbius, Cylinder and Klein (prototype)

New Game now asks which board to play. Each one changes a single rule about how the board is joined, and keeps the
72 sockets, the catchers and the pegs, so every card and every Mint invention still fits.

- **Möbius:** the board as it was. Rails flip a PLONK. It stays the first choice, and the Mint and the daily board
  always use it.
- **Cylinder:** the rails join without the twist. A PLONK comes back at the same height on the same face, so it
  still falls. Only an Inverter Gate, a red twin or a crit's second PLONK reaches the top row.
- **Klein:** rails flip, and the second column has no floor at either end. The first time a PLONK reaches it, it
  goes through and comes back in at the other end of the same column, on the same face with the same speed. The
  next time, the column catches it. That column pays +40 at both ends, so it reads the same from above and below.

**What the names claim.** The rails join at the same height with a change of face, and gravity follows the face.
That play space is a loop twice as wide as the board, and the Möbius band is what is left when each point is
matched with its mirror half-way round. Joining the ends of a column straight, on both faces, closes that band into
a Klein bottle in exactly the same sense, with the closed catchers as slits in it. Joining the rails straight gives
a true cylinder. The relic called Klein Bottle reflects a PLONK's height at a rail, which is a Möbius join, so it
is now **Half Twist**. Its id is unchanged, so saves keep it.

**Cards that need the twist.** The Cylinder never deals Stitch Pair, Seam Twin or Euclid, because each waits for a
rail to change a face. The list is `unsold` in `content/boards.ts`. Savant Möbius stays, since Inverter Gates pay
it, and so does Half Twist, which needs only a rail. Parity Amplifier and Plumb Bob now count changes of face, not
crossings. A straight crossing still spends the rail allowance, or Aperture Shift could lift a PLONK round the
rails for the whole drop.

**The picture agrees with the rule.** With no twist the band is a plain loop, the sky stays put on a crossing and
the compass needles all stand upright. The open column has no sill and a two-way arrow on its label.

**Balance.** The greedy bot played the same 240 seeds on each board: Möbius won 19.6%, Cylinder 21.7% and Klein
19.2%, each give or take about 5 points. No difference shows at that size, so nothing was tuned. The bot does not
plan around a board, so it says little about how strong a build made for one can get. Single opening drops do pay
more on Klein (about a quarter more at the median).

**No rules version change.** The first board plays exactly as before, and no older save can hold a new board.

**Known gaps.** Changing board reloads the page, as moving between the Mint and an old layout already did. Card
demos always play on the first board. Wins are not yet kept per board.

## 2026-12-28 · Needles, reeded glass, pearl, a graded picture and a catcher beam (presentation only)

Fifteen looks were tried on the running game, three for each of five techniques. These five ship, and the other
ten and their picker are gone from the code (commit `ab1a571` has them).

- **Compass field:** brass needles in the glass swing round each PLÖNK as it falls.
- **Reeded glass:** upright flutes in the board, with the same relief on the brass and the case.
- **Pearl:** a thin film over chips, jewels, parts and the cover pane. Metal parts go without it, because it
  turned the Chain Bell's gold to mud.
- **Gallery grade:** a soft film curve tinted from each level's painting. It tightens on the last two drops while
  the goal is unmet, never on a round's opening drop, and warms when the goal is met or a round is won. A replay
  always shows the plain grade.
- **Catcher beam:** a shaft falls on the catcher a PLÖNK lands in, stronger for cash and strongest for a jackpot.
  Contract drops only: in the Mint, chips land too often for it to mean anything.

**The field is honest about the twist.** A needle's rest angle turns half a turn from rail to rail, so the field
meets itself at the seam as lines but not as arrows. The needles have no heads, because a continuous field of
arrows across the seam does not exist.

**Rules it keeps.** Outcomes are unchanged, light is never added (normal blending, no bloom), and cobalt and
vermilion stay apart under the grade.

**Two three.js facts it depends on.** `envMapIntensity` is ignored on a material lit by `scene.environment`, so
pearl materials are given that map as their own and follow the room as it dims. And a transparent pane fades its
reflections with its body, so the cover's shader gives half of its reflection an opacity of its own.

**Cost.** One more draw call at rest (the needles), two while a beam shows. The colour table has 16 steps a side,
since it is baked again for each painting: at 32 that took about ten times as long. Frame times on a phone have
not been measured.

**A hitch fixed on the way.** The first black PLÖNK built two shaders mid-drop, once in flight and once on
landing, because its bezel is a different recipe from the plain chip's. Both are now built at the start.

## 2026-12-26 · A plumb drop line, and the last animations redrawn (presentation only)

**The drop line hangs straight.** The sweep covers the board and the red ends over its side tunnels. That is
wider than a phone, so the meter was squeezed to fit and the line leaned up to 36 px to reach the real launch
point. The meter now runs at the board's own scale, edge to edge on a phone, with the chip directly above the
launch. Stops, zones and timing are unchanged. The part of a red end that is off the screen is trimmed to a cap
of at least 8 px, where the chip waits, and the whole track lights red. A zoomed board still squeezes the sweep,
since its rails are off the screen, so its line still leans.

The seven animations left over from the last pass:

- **Turning between places:** the cabinet opens out of a line of light in the next place's inks.
- **Sky turn:** light runs up the ribbon with the fold.
- **Meter:** a launch throws sparks from its stop, the notch wakes under the chip, and bolts run down the line.
- **Combination paths:** two strands wind round each other between the pegs.
- **PLONK evolution:** the casing throws off twelve slivers as it locks.
- **Round figure:** a bright point of ink leads the line, which closes with a ring. The triangle turns into place.
- **Tutorial:** the pen lifts and glints as it writes, and the live lamp sends out a ring.

**Screen flashes off** now covers every brightness pulse. Keyframes scale theirs by `--pulse`, which that setting
puts at 0, so the movement stays and the flash goes. The sky's band of light goes out with it. `flashes.test.ts`
rejects a keyframe that brightens by a fixed amount.

## 2026-12-26 · Menus, packs, stamps and scores get real matter (presentation only)

The drop had better light than the pages around it. Those moments now throw something, and land harder:

- **Title.** The word bursts outward as small PLONKS, blue on one side and red on the other, which tumble,
  hang and fall onto the pegs. The page after it opens when the last one lands, about 870 ms (was 620).
- **Packs.** The foil sheds as it tears, light and flakes leave the opening, and cards turn over as they are
  dealt. Each card's light follows its rarity; commons get none, so the rest mean something.
- **Stamps and scores.** The clear, boss and combination plates, rank stamps, minted PLONKS, goal tile, score
  flights and tally strike with sparks. Light behind a figure is soft, so the figure stays readable.
- **Pages.** Pages swing up, leaves turn further, and callouts, catcher labels, toasts and shelves settle.
- **Board celebrations** throw tumbling foil. Moving air keeps the old wisps.

`ui/sparkle.ts` draws every page effect on one canvas, capped at 260 pieces and 1.5 pixels per point. It is
on the page only while something is in the air, takes no taps, and stays off under Reduced motion. With
Flashes off, its rings and rays go and the paper stays.

## 2026-12-26 · Launch, wake, hits, crossings and catches redrawn (presentation only)

Filmed frame by frame, the most-seen moments were the plainest. Same events and timing, better light:

- **Wake.** A PLONK's trail was so short it hid behind the chip until late in a big combo. It now runs up to
  6.5 chip radii, 8 when charged, with a hot core and soft edges, bends round a bounce and closes up as the
  chip slows. Its points are spaced by distance, so it is the same length at 60 and 120 frames a second.
- **Peg hits.** The ring is heaviest on the side the PLONK struck and throws five drops of light that way.
  Pulses, drains and reduced motion keep an even ring. The reward marks (points, mult, brass, refund) are unchanged.
- **Crossings.** A comet follows the riding chip behind the glass. Each stretch keeps the ink of the face that
  crossed it, so it changes colour exactly at the half-twist, where the chip turns over.
- **Launch and catch.** A jet leaves the slot behind the PLONK, and drops leap from a struck catcher's mouth.

Hits and catches use the draws they already had; the comet adds one per ride. Reduced motion shows none of
the new movement.

## 2026-12-26 · Resting PLONKS no longer take taps (presentation only)

PLONKS from earlier drops rest in the catchers, and each was an unmarked tap target for its replay. A tap
low on the board opened a replay instead of launching, and a steering tap that landed as the drop ended
hit one on the results sheet. Replays now open only from **Replay** on the results and from the receipt.
The replay's own list still reaches every PLONK of the round.

## 2026-12-26 · Goals checked against steering, and an update prompt (presentation only)

**The goals stay.** The bot can now steer (`tools/runbot.ts --steer`, `tools/steeringHand.ts`), with a late,
unsteady hand that watches one PLONK at a time. 240 greedy runs per hand on the same seeds, 5000–5239:

| Hand                        | Won | Levels 1–10 cleared, of those who reached them (%) |
| --------------------------- | --- | -------------------------------------------------- |
| None                        | 20% | 91 91 84 80 73 86 87 88 89 82                      |
| Casual, for the catchers    | 18% | 92 89 84 81 75 81 80 86 88 86                      |
| Practiced, for the catchers | 22% | 91 93 88 88 74 86 90 80 89 84                      |
| Practiced, for the rails    | 21% | 91 93 86 81 80 82 82 84 88 89                      |

- The win rates are within sampling error of each other (about 4 points either way on a difference).
- **Rails pay, catchers barely do.** Over 500 opening drops on the starter board, a constant lean toward
  the ×4 moved the median from 722 to 730. Leaning for the nearest rail moved it to 1,172, because each
  crossing adds multiplier. The advantage fades once a run is built on parts and relics.
- **Daily board.** Over 40 days and 320 games a hand, 47–50% of steered games beat the goal, against 41%
  unsteered (`tools/dailyBot.ts`). It stays too.
- Not modelled: the slow-motion finale, which gives a person more time on the last PLONK, and a player
  who buys parts with steering in mind.

**Update ready.** A tab left open kept running the version it had loaded. The game now compares its own
files with the site's when the player returns, at most once a minute, and offers a reload on the title and
the Paused sheet. It is never offered during a drop, and it waits until the run is saved.

**Machines sit on their heads.** The perspective correction for a peg's layers skipped the machines'
batch, so they drifted outward near the board's edges.

## 2026-12-25 · Every part has its machine (presentation only)

The other 56 parts now carry a small object too, so no special peg on the board shows a flat picture.

- **Same subjects.** Each machine is the object its part's picture already showed: the Escrow Peg's
  padlock, the Echo Chamber's horn, the Debt Collector's hook. Wet Paint is now a brush, and Bad Press a
  printing press. Marks beside names in lists keep their pictures.
- **Honest dice.** The Even Peg's die shows only even faces and the Odd Peg's only odd ones.
- **Motion.** A hit plays one of fourteen moves (`MOVES`): dice roll over, coins flip, pendulums swing,
  a turnstile goes round by one arm. Reduced motion keeps them still.
- **Vane Magnet.** The arrow still points where the peg sends a PLONK.
- **Open rings.** The One-Sided and Vanishing Point machines stand inside their rings, with no head.
- **Cost.** A machine is built the first time its part is on the board, and all of them share one
  multi-draw (`MachineBatch`), however many different parts are out. The flat pictures' sheet holds
  only the hazards now.

## 2026-12-24 · The board fills a tall phone (presentation only)

On a tall phone the board was shrunk 7% and pinned under the HUD, which left about a fifth of the screen
empty below it. A run's board now takes the full width. It rests midway between the HUD and the bottom
buttons. Short phones, where height is the limit, keep their size, and so does placing a peg.

## 2026-12-24 · Euclid's pegs (presentation only)

Up to 58 bright brass rings pulled the eye off the special pegs, and most specials shared one dark,
round outline with a small picture on it. The pegs now come from Byrne's Euclid.

- **Plain pegs.** An ivory stud in a black collar. A hit turns it the PLONK's blue or red.
- **Special pegs.** The head says what the part mostly does (`PEG_JOB`): a blue circle scores, a red
  triangle adds or multiplies mult, a yellow square pays cash, a black diamond moves the PLONK. Small
  marks beside names in lists and receipts are the same heads.
- **Little machines.** Mint, Furnace, Seam Magnet, Splitter Prism, Chain Bell, Black Hole, Spring Cup,
  Supernova, Möbius Knot and Jackpot carry a small object that moves when struck: the bell swings, the
  coin flips, the spring squashes and stays down while it holds a PLONK. The Möbius Knot's is a true
  one-sided strip. The other 56 parts keep their pictures until their machines are built.
- **Rarity and rank.** Ivory dots count rarity (none for Common, three for Epic). The border turns
  copper, silver and gold with rank.
- **Motifs.** A rim's bore is round, so a head inside one is a round face in its job's ink.
- **Kept.** Hazards keep their dark domes and iron shards. The One-Sided and Vanishing Point pegs stay
  open rings, because PLONKS pass through them.
- **Bounce.** Heads are looks only. A peg still bounces as the round post it always was.
- **Cost.** Studs, heads, dots and machines share one shader. A machine writes to the GPU only while
  it moves.

## 2026-12-24 · The sky counts flips (presentation only)

The sky shows the parity of the drop's rail crossings: red after an odd number, normal after none or an
even number. Crossings of every PLONK in the drop count. One that comes before a turn has finished turns
the sky round where it is. The sky goes back to normal when the drop ends. This replaces the
once-a-level turn below.

## 2026-12-24 · Motif coats (presentation only)

A card struck with a motif showed it only as a small tag on plain paper. It now wears the motif from
edge to edge: Abstract's point, line and plane, Euclidean's triangles, Surreal's sky, Renaissance gold
leaf, Fractal's nested triangles, Minimalist's two rules, Non-Euclidean's circles.

- **Shine.** The motif's own lines light up in a band that follows the lean, and its colors wash the
  other way. The name ribbon stays above the light and keeps the card's type color.
- **Everywhere.** The Shoppe, the gallery, the album and held cards share it. Only a held card's light
  moves, and album pockets leave the light out.
- **Tilt.** An iPhone shares its tilt only after a tap allows it, so a held card offers **Tilt phone
  to move the card**. A yes is remembered and renewed by the tap that opens the next card. Reduced
  motion leaves the offer out.
- **Savants.** One opened from the gallery is now a held card too.

## 2026-12-24 · The sky turns back (presentation only)

A level's first crossing still turns the sky over, but it no longer stays red for the whole level. The
next crossing sweeps it back once the turn has finished, or the next round does, whichever comes
first. It then rests until the next level, so the turn is seen once.

## 2026-12-24 · The daily board

A reason to come back tomorrow: one board a day, the same for everyone.

- **The board.** The day number alone decides it: the starter cabinet, a working peg combination with
  seven more pegs, a Savant and two cards, and the rule and hazards of a level with no boss or house
  visitor. Nothing a player owns reaches it, and its
  pegs and cards cannot be moved. The day follows the player's own calendar.
- **One try.** Three drops, and every drop counts, past the goal or not. The try is saved from the
  moment it starts and each drop from the moment it leaves, so a reload settles it instead of taking it
  back. A try left overnight closes with what it scored.
- **The goal.** The eighth of twelve unsteered games on that board, played on streams no real drop uses
  and rounded up. Unsteered play beats it a little under half the time.
- **After it.** The result shows each drop, days in a row and goals beaten. **Share result** sends a
  short message with a square per drop: gold for a third of the goal, blue for half of that, red for
  any points. **Share clip** films the best PLONK while its replay is still held.
- **Apart from the run.** It has its own save. It pays no seals, cash or records and leaves the saved
  run alone. Its cards do go in the album.

Scores are kept on the device and nothing checks them, so there is no leaderboard. The board and the
goal can change for a day if a rules update lands on it; a try already started keeps its own.
`RULES_VERSION` does not move, because no other drop changes.

## 2026-12-24 · Cards to hold, an album to fill (presentation only)

The Card Index listed every card as a row of text. It is now an album.

- **Pockets.** Each card a drop is played with goes in: pegs on the board, cards in the gallery, their
  motifs and the loaded PLONK. The Mint's pegs count when the Mint drops. A missing card leaves its
  shadow and name. The six peg combinations have a page of their own and stay unnamed until found.
- **Pages.** Cards are grouped by kind and rarity, each with a count. Light runs down a page the first
  time it is opened complete, and its heading stays gilt.
- **New cards.** The Card Index button says how many are waiting to be looked at, and a dot marks each
  one until its page has been opened.
- **In the hand.** Press a card and it lifts out of its pocket. It leans after a finger on a loose
  spring, the light and film follow, and the figure shifts behind its arch. The arrows go through the
  tab. Cards opened in the Shoppe and the gallery handle the same way.
- A phone's own tilt leans the card where the browser already shares motion. Nothing asks for it.

A missing card can still be opened and read. Prices, rarity filters and planned unlocks stay under
**How to play → Index**. The album is kept on the device and pays nothing. It starts from the first
drop after this change, with any combinations already found and their pegs. Reduced motion holds
cards flat.

## 2026-12-24 · One cabinet, three places (presentation only)

**More** led to a blank sheet with three equal boxes. The title is now the way between places.

- Swipe sideways and the cabinet turns with the finger, rolling as it goes. Edge on, it changes what
  it shows, then swings in as the next place: PLÖNK, Mint, Shöppe and round again. The back never
  faces the player. A short drag springs back; a flick or a longer drag carries over.
- Each place shows its own board and sky. PLÖNK plays the demo, the Mint shows the player's own pegs
  at golden hour, and the Shöppe sets out rare pegs in the clouded gallery.
- Each names what is waiting: the saved level, brass, or seals and a ready Peg Pack. A dot on the bar
  marks brass or a pack to collect.
- The bar at the foot does the same job for anyone who would rather press. The arrow keys work too.
- **New game** sits under the prompt while a run is saved. With no run, the prompt opens the game
  choice directly.
- A new player sees only PLÖNK. The other places appear after the tutorial, after answering **Yes**,
  or once a run is saved.
- Leaving the Mint for the title faces the Mint. A new player who reached it from the walkthrough goes
  back to PLÖNK, since they cannot turn the cabinet yet.

Reduced motion changes places with no turn. This replaces the picker and the **More** button.

## 2026-12-24 · The title is the board, and the score counts itself (presentation only)

**Title.** The Continue button covered the live board, and starting cut from one screen to another.

- A tap anywhere starts the game. Cards, **More** and other controls keep their own taps. The prompt
  under the word is still a real button, for keyboards and screen readers.
- The wordmark breaks into dots, blue to the left and red to the right, and each lands on a peg.
- A saved run that is mid-round opens with no cut: the board slides from its title size to its place
  under the HUD, and the painted sky turns over to the level's own. Launching
  waits until the board settles (0.9 s), so a double tap on the title never spends a drop.
- A new player, a new round or an open Workshop shows a page next, so the dots land first (0.6 s).

**Score.** The recap printed the result at once, so base × mult never felt like anything.

- After a drop, base and mult (or each PLONK's score, the best one last) slam in over the board, then
  the mirror and the audit. The figures are the settlement's own and end on the payout.
- The count takes 0.7 to 1.5 seconds. Its size, shake, sparks and chord grow with the share of the
  round goal the drop paid. Playback above 1× keeps it at 0.6 seconds.
- The sheet hides its totals until the count lands. Its buttons work throughout, and any press
  finishes the count. A skipped drop has none.
- A dark-edge drop counts in red with no sparks.

Reduced motion cuts straight to the run and shows the recap as before. Turning off **Score popups**
also turns off the count.

## 2026-12-23 · A clip to share

A big drop was over once the recap closed, and there was no way to show it to anyone. The recap now
offers **Share clip** beside the replay when the drop set a record, cleared the level or paid a whole
round's goal. The replay page offers it for any PLONK that scored.

- The clip is a portrait video (720 × 1280) of that one PLONK, about nine seconds long. The best hit
  plays at the replay's own speed; the rest runs faster to fit. The score counts up above the board
  and turns gold on landing. The number is the PLONK's own score, as in its replay, not the drop's.
- It records in real time, so the player watches it being made. It then offers the phone's share
  sheet, or **Save video** where there is none. Nothing leaves the device before that.
- The clip carries the hits' own sounds, unless Sound is off. Its level does not follow the volume
  slider, which is set for the player's room.
- MP4 is asked for first, then WebM. A browser that can record neither shows no button.
- Reduced motion keeps the whole board in view with a still camera, and the video does not start by
  itself.
- Hiding the page stops the drawing, so the clip is dropped and the page offers **Try again**.

Scoring, seeds and saves are unchanged.

## 2026-12-23 · Combo paths in the Workshop

Presentation only. Rules stay at 0.81.0 and the six peg combinations are unchanged.

- **While placing.** Lit paths run from a peg on the board to every socket that would complete a combination with the part in hand. Dragging an installed peg shows the same paths. With no partner on the board, choosing a socket draws dashed paths to the empty sockets where its partner would fit, and the note names the part to look for.
- **On connecting.** Light runs from the new peg to its partner. Both pegs spark and the combination's name is struck across the board. The placard explains its effect. Parts that pulse or copy without a combination send the same light to the pegs they reach.
- **Discovery.** The first time a device completes each combination it reads "New combo · 2 of 6 found". The count is a record on this device and pays nothing.
- The paths come from the simulation's own pairing, including a peg the Collector has taken or the Pawn Shop holds. Rings with four gaps mark these sockets, so they do not rely on colour.
- Reduced motion shows the finished paths at once, without flow or sparks.

## 2026-12-22 · Big moments: finale, clear show, boss entrance, sky turn and music

Presentation only. Rules stay at 0.81.0 and the same inputs give the same drop.

- **The last PLONK.** On a round's final drop, once one PLONK is left near the catchers, playback slows to 36%, the board dims and gold frames mark the catchers that would reach the goal from the live tally. The frames count only the printed catcher payment, with the round tax, boss landing rules, jackpots, swaps, shifts and Hard Closing columns. Relic bonuses paid on landing are left out, so an unmarked catcher can still win. A later hazard can also undo a marked one before it lands. Nothing shows if every catcher wins or none does, or if a Rift has the PLONK scoring in reverse. Slow motion spends at most 2.8 real seconds a drop. A miss drains the gold to pewter and holds one second before Run over.
- **Level clear.** The room brightens, a gold wave runs through the pegs in the order they were hit and light leaves the landed PLONKS for the score. A level takes 2.3 seconds, a round inside a level 1.5. Any press cuts to the results.
- **Boss entrance.** The room goes dark, the name is struck across the glass and the hazards slam in one at a time. It plays once, on the boss level's first round. Any press shows the finished board and does not launch.
- **Sky turn.** The first crossing of each level turns the painted sky over like the band: it comes back mirrored, in the arriving face's colour. It stays turned for the level.
- **Music.** A generated bed plays under Contract drops and adds bass, a plucked figure and a tick as the score nears the goal and chains grow. The finale drops to a heartbeat. **Settings → Music** turns it off. It uses its own voices, so it never takes one from a peg hit.
- **Steering.** A ribbon of light joins the thumb to the PLONK, and the PLONK banks into the lean. The "Hold to lean" labels go after three steered drops.
- Reduced motion keeps the gold frames, the dim and the words, crossfades the sky, and skips slow motion, camera moves, the room light and the wave. Turning flashes off skips the bright room, the wave and the bursts.

## 2026-12-22 · Play audit fixes

Presentation and defaults only. Rules stay at 0.81.0 and the same inputs give the same drop.

- Touch steering is on for new players. The practice drop is steerable and teaches the hold, and two labels under the board mark the sides on phones with room for them. A saved Steering choice is kept.
- A dark-edge launch reads as a loss while it falls: chip labels and point popups are negative and red. The recap and Run over say how much was subtracted and when the floor of 0 cut it short.
- The title resumes a saved run in one tap. **More** opens the mode picker. The "Do you know how to PLÖNK?" question is only for players with no save who have not seen the guide.
- Practice leads straight into level 1. The Mint's chapter waits for the first visit there.
- The first moment a live score covers the round goal rings a bell, pulses the phone, laps the case in gold and stamps the goal tile. From there the tile counts multiples of the goal, rounded down, the figure Overkill pays on. The live score can still fall before the last chip settles.
- Placement rings grow and brighten with last level's direct hits. The three busiest open sockets get a gold ring. A diamond still marks a replacement.
- Run over shows the level's best peg, the pegs nothing hit and the hint that used to sit under Run details. **Retry seed** starts again on the same seed.
- The goal tile keeps to two lines in the workshop and at the end of a run. The live cue says "Crossings". Two callouts on a phone show the newest by name, the older by its mark and count. Landscape keeps the live cue clear of Skip and shrinks hazard counters.
- **Level goals are unchanged.** The audit suggested that levels 6–10 get easier, from 75 greedy-bot runs. A batch of 240 (seeds 1000, 2000 and 3000, 80 each) cleared levels 5–10 at 77, 86, 89, 82, 79 and 85%, with 20% of runs won, so the dip was sampling noise. The bot does not steer. Recheck the goals once there are scores from players who do.

## 2026-12-21 · Linked relics, PLONK evolution, landings and peg replays

- A hit that activates multiple relics sends light through their frames in order and back to the scoring PLONK. Replay shows the participating cards alongside the recorded hit.
- When a PLONK passes a score milestone, its casing opens, rotates and closes around the new rim. At one million points and above, two rings orbit the casing.
- Large landings light up the catcher and trace its engraved channels as the score moves to the HUD. A record leaves a longer gold impression.
- The Workshop heatmap shows hits, net value, linked hits and points lost. One strike counts once for synergy, even if several cards respond. Selecting a peg opens its strongest matching moment from the current level. Counts carry through saves. Replay clips stay in memory for the session.
- All effects use recorded contacts and balances. The physics and scoring rules are unchanged.

## 2026-12-21 · Cabinet lighting, moving pegs and score bursts

- A single light follows the strongest recent impact in play and replay. Furnace warms nearby brass, Black Hole bends the glass and Supernova lights the cabinet on detonation. A PLONK carrying a billion points casts a wider pool of light.
- Furnace opens an iris, Supernova spreads its shell, Ouroboros closes its ring and Möbius Knot twists. Black Hole draws in fragments, Mint ejects a coin, an unlocked Inverter Gate exchanges its halves and Quotient breaks the affected hazard's shell. Seeking rebuilds these movements from recorded events.
- Each PLONK's gain sets the score treatment. The milestones are 1K for engraving, 10K for gold lettering, 100K for a metal ring, 1M for a burst with a short impact pause at normal speed, 1B for a glass ripple and 1T for a prismatic star. Small relative gains on a large balance use quieter effects. Live play limits repeated bursts and uses the existing three-pause budget per drop.
- Reduced motion and disabling flashes turn off the new moving parts, impact lighting and distortion. Score labels follow the popup setting. Scoring and simulation are unchanged.

## 2026-12-20 · Moment of the Drop

- The Moment button plays a four-second clip of the highest-scoring peg interaction among the PLONKs in this drop. A hit includes the pulses and Chirico reflection it caused. The clip holds on the result until the player replays it or returns to the full flight.
- Replay lights each neighbor in ledger order and draws the energy back to the chip. The score follows the rows. The camera rides the half twist between rail samples, with shorter turns for rapid bounces. Reduced motion skips the added sequences and shows the result on request.
- Galton branches in gold, Escher builds a staircase, and Magritte splits through glass. Supernova radiates a shockwave, Quotient dissolves the hazard glow and Euclidean draws compass arcs. Each uses the recorded activation.
- Each PLONK earns an illuminated rim at 1K points, orbiting fragments at 10K, a bright tail at 100K, an inclined ring at 1M, full lens distortion at 1B and a rotating star at 1T. The selected chip carries its own effects into replay. The simulation, score rules and saved state are unchanged.

## 2026-12-20 · Peg lights in PLONK replays

- Replay reads the recorded contact and incoming flight sample to light the struck side of the rim. Regular hits glow for 0.55 seconds of recorded time. Special pegs glow for a second, with their fitted motifs and linked effects.
- Chirico lights the reflected socket and marks it on the route guide. The peg hit and mirror bonus share a caption and slowdown. Each score row still shows its own change. Euclid lights the recorded proof in order.
- Rewinding restores the earlier lights and motif state. Replaying a drop leaves the score, board and save unchanged.

## 2026-12-20 · Specials playback

- Specials keeps every score row visible. At 1× the replay runs at 3× between interactions, slows on approach and plays the contact at 0.4× or slower. Closely spaced hits get at least 280 ms each. A gate flip or a set of pulses at the same instant shares one slowdown.
- The parent PLONK's approach and the final landing keep their original timing. The speed button scales the entire sequence. Switching modes keeps the current position and pause state. Turning Specials on after the replay finishes plays it again, unless reduced motion is enabled.

## 2026-12-20 · Replay impacts

- The selected PLONK lights each struck peg and shows the point change with its base and multiplier changes. A gate flip keeps the contact visible. A rescue lights both pegs and draws the link between them. The landing lights the catcher. Pulses on the same tick show the combined change from the triggering peg and its neighbours. Selecting a row shows just that peg's contribution.
- Plain pegs flash briefly. Special pegs, stamped pegs, hazards and rescues get extra time, a burst and a separate Specials filter in the score list. At 1×, the additional time for special interactions is capped at 2.4 seconds per flight.
- When a split creates the selected PLONK during a drop, the replay starts with the parent approaching the split. Its card or peg lights at the recorded fork, then the camera moves to the new PLONK. The score and route belong to the selected PLONK throughout. Reduced motion skips this opening.
- The largest positive peg contact gets a gold star and an extra 410 ms of slow motion at 1× when it has its own time on screen. Half speed, double speed and reduced motion keep their usual timing. Seeking rebuilds the lights from the recorded hits without applying any rewards again.

## 2026-12-20 · Replonk and the peg close-up

- Peg and card previews spend 1.2 seconds framing the item and 1.4 seconds showing its features. The same example plays at half speed, then stays on screen. Next returns to the Shoppe or Mint. Replonk starts the preview again, including mid-flight, using the original search result. Tapping elsewhere on the board leaves it open.
- A motif purchase zooms in on the chosen peg. The previous rim lifts away and the new engraved rim turns into place. A part sold with a motif shows the fitting before its example. Reduced motion shows the fitted design without the movement. The purchase is saved once, even if the player skips or replays the fitting.
- A PLONK selected in a drop recap follows the recorded flight on the 3D cabinet. Its route and score events stay in sync with the playhead. The route guide also works when no flight was retained.

## 2026-12-20 · Fewer draws, and the showcase search off the frame (presentation only)

- The showcase's example search (a dozen preview drops for a peg or a card) runs in a worker. It used to run one preview drop per frame on the main thread during the camera move; on a desktop slowed to phone speed (4×) a single drop took up to 15 ms of a 16.7 ms frame. The main thread now only posts the job and checks for the answer (1.5 ms at worst at 4×), and the answer comes back in 2 to 11 frames, well inside the 1.35 s before the example starts. Without a worker, or if it fails, the search runs on the main thread as before. The example is the same either way.
- The bins' back glass, mist, glints and arch fronts draw as one instanced batch per kind instead of one draw per bin, with each bin's opacity and glow carried per instance. A Contract board's main pass falls from 143 to 90 draws a frame; the four new shaders are built at start-up.
- Chips in flight draw one batch per die piece for every chip in the air, as landed chips already did: a plain chip cost eight draws and three shadow draws, and now all the chips in the air share about seven and three. Three demo chips behind the menu: 218 draws a frame to 195. The chips look the same.
- Reduced motion no longer shortens accent sounds to their first note. It is a motion setting: the whole phrase plays, and only the vibration paired with it is cut to one pulse.
- Lit pair links no longer allocate memory each frame.
- Outcomes are unchanged.

## 2026-12-20 · A card's example counts the whole drop (presentation only)

- A card's showcase example plays a slice of a drop, and playback skips the events before the slice. The gallery's live counts started from zero at the slice, so a count that earlier hits had already built read short: Brass Resonance's frame read 4/6 as its six-hit bonus fired, and Tally Stick's notches read 0 after six crossings. The counts now take in the drop's earlier events before the slice plays, without lighting a frame or playing their sounds, so each frame reads as it would at that point of the whole drop.
- A Savant Escher twin coming home no longer charges Savant Galton's centre count in an example, as in a real drop.
- Fixed with it, in play: Hot Potato's frame names the chip holding the token, and from a level's second drop on it named the wrong one (P9 or P10 for P1 or P2). A level's later drops draw their chips under shifted ids so their landed chips can rest together, and the frame printed the shifted id. It now prints the drop's own chip number.
- Outcomes are unchanged.

## 2026-12-20 · A new card takes a bow (presentation only)

Taking a card (buying it in the Shoppe, picking it from a pack, claiming a Savant) gets the same kind of showcase as placing a peg, skippable at any point:

- The camera moves in on the card's frame in the gallery. A pool of light rings it, the other frames dim, and the card wakes with the sweep it lights with in a drop. The placard names it ("New card · Rare", "New Savant · Legendary"), what it does, and its picture.
- On a Contract board the camera then pulls back out to the whole cabinet and an example drop plays: the player's pegs with this card alone in play, from a separate preview stream (`card-preview`). The card keeps what it reads from the run as the next level opens: the board memory, the last drop's path, its own setting, the chord and launch end. No other card, Savant, card stamp, special chip, boss, round rule or hazard plays, so what the example shows is the card's own doing. The pegs the card works on light gilt, its frame answers as it fires (with its live count, such as Brass Resonance's 6/6), and the placard prints what it did ("Example · +0.80 mult", "On a crossing · +0.35 mult", "Split off a twin"). Where the card both acts and pays, the paying moment is chosen.
- Some cards need a setting to show at all; the placard says so: two chips in flight (Hot Potato, Trading Places and the other pair cards, Bookends), a gold-notch drop (Gold Notch Mitosis), a level's last drop (Twin Hopper), the next level's hazards (Turnabout, Grounding Strap, Safety Pin, Forbidden Fruit), or the player's whole gallery (Hinge, Ditto Mark, which answer their neighbours).
- A card that changes how chips move (Moon Dust, Spring Rim, Heavy Coin, Lodestone, Kick Start, Twin Hopper) and has nothing to point at shows a plain stretch from launch ("Watch the PLONK move"). A card that works in the Workshop or on the meter (Extra Token, Steady Hand, Gilded Notch, Layaway, Pawn Shop) gets the placard alone, as does a card with no turn in twelve tries (on a typical early board: Looking Glass, Full House, Bookmark, Bad Press, All In, Violet Fusion, Grounding Strap without a Rift, and Ditto Mark when the card beside it does not pay).
- A crossing card's example rides the band when the card answers the crossing, and waits for the ride to end.
- Presses on the gallery's frames now skip a showcase, peg or card, instead of opening the card under it.
- Outcomes are unchanged.
- Fixed with it: a showcase example that ended just before a seam crossing drew the chip on the far rail in its other colour for the hold, with no crossing played. The playhead now stops 0.45 of a tick past the slice, short of the halfway point where a crossing's cut is drawn.

## 2026-12-20 · The showcase example is the peg among its neighbours (presentation only)

- The placement showcase's example drop is one plain PLONK on the player's pegs as they stand in the Workshop: their ranks, stamps and facings, and nothing else. Gallery cards and Savants, card stamps, a loaded special chip, the next round's boss, rule and hazards, and the board's memory are left out. Before, it ran the run's whole kit, so Savants fired during an example meant to show the new peg.
- The example records the chip's path, so the PLONK is drawn as it plays. Before, only the hit effects showed.

## 2026-12-19 · A new peg takes a bow (presentation only)

Placing a part used to drop it into its socket with no ceremony. Now each placement gets a short showcase, about 4–5 s on a Contract board, skippable at any point:

- The camera moves in on the new peg over 0.8 s (zoomed up to 2.1×, less for a part whose sockets are far apart, such as a Stitch Pair). The board outside a pool of light round it dims, and the pool closes in as the camera arrives. A placard at the foot of the board names the part, its rarity, what it does, its stamp if it has one, and its picture.
- After 0.55 s the pegs it works with light up, with its field (a Vane Magnet's cone, a Black Hole's pull) and a flash on each socket.
- On a Contract board, a real drop shows the ability: a chip from the preview stream (never a real drop's) that the part acts on, trimmed to 0.7 s before that moment and 1.15 s after. The drop plays on the Workshop board with the usual hit effects and sound. When the part acts, the placard prints what it did ("Example · Red hit · +0.60 mult · +$2"). A drop where the part does its special thing (blocks a hazard, passes on value, bounces a band) is preferred; a plain hit is the fallback. The window never includes a seam crossing, so the band ride never starts.
- The camera pulls back over 0.65 s; the Shoppe returns once it is out.
- Any press on the board, Space, Enter or Escape skips to the pull-back. Leaving the screen ends it at once.
- Reduced motion: the camera stays put and the pool fades in without closing in. The example is named on the placard, not played.
- The Mint shows the placard, pool and links but no example, since its chip flights own the board. A part on either of the two sockets that preview drops never reach gets the placard alone.
- Outcomes are unchanged. The example is simulated with the preview stream on a copy of the run and never fed back.
- Fixed with it: placing the first Black Hole or Rift built a shader on that frame, because the accretion ring's colour buffer appeared with it. The buffer now exists from the start, so the showcase opens without a hitch.

## 2026-12-19 · The Mint in landscape (presentation only)

- On a low landscape screen (wider than 3:2, at most 540 px tall) the Mint uses three columns, like a Contract while aiming: the bank, the PLÖNK key and the Shoppe on the left, the cabinet at full height in the middle, and the rack, its actions and zoom on the right. Stacked, the cabinet got about 80 × 110 px of an 844 × 390 screen.
- The rack holds three slots to a row. Upgrades opens beside the rack, over the cabinet, and scrolls. The Mint's menu, Contract and Shoppe keys and the zoom keys are at least 44 px there.

## 2026-12-19 · Endless cycles and milestone prizes (rules 0.81.0, #193)

#193 shipped these rules without a version; 0.81.0 records them.

- Endless runs in cycles of five levels on the existing boss cadence: the fifth level of each cycle is the boss. Quotas still grow ×2.15 per level.
- Only a Closing clear pays the cycle bonus; Preview and Gala clears pay nothing extra. The bonus is one Seal per level already played in the cycle, plus one per completed cycle (at most three, reached in the fourth cycle), plus three on the boss level. With the usual 3 Seals per Endless clear, the five levels pay 3, 4, 5, 6 and 10 Seals in the first cycle, 4, 5, 6, 7 and 11 in the second, and 6, 7, 8, 9 and 13 from the fourth cycle on.
- The second level of a cycle adds a free card upgrade to the Workshop, the fourth a Rare Peg Pack and the boss a Savant choice. They behave like Overkill's prizes: one claim, kept through reload, placement and undo. If the Closing's Overkill already earned the same prize, the player still claims it once and also gets 2 Seals.
- The run records the extra Seals as `endlessSeals`; the pause sheet's Seal count and the end screen ("Endless bonus seals", "Endless levels cleared") include them. A save claiming more than 12 per cleared level is rejected. Older saves load unchanged.
- The cabinet shows progress (presentation only). Each end cap seats a pair of stones per level, counted within the cycle in Endless, around a clasp with one stone per round. In Endless, silver, rose gold and pale electrum take turns as the case metal, one per cycle.
- Levels 1–10 are unchanged: every pinned scoring replay matched 0.80.0, and only their save hashes moved with the version. A new pinned replay clears the second Endless boss (seed 77): 11 Seals, 8 of them the cycle bonus, and a Savant choice.

## 2026-12-18 · Shoppe paper, type and handling (presentation only)

- Both Shoppes (the Book IV leaf, its card detail sheet and Book V) are printed on one laid paper: a fibre tooth with laid and chain lines, cloudy formation and foxing, oxidised margins, a gutter on the binding side and a key light from the upper left. The textures are seeded tiles made by `tools/shoppePaper.py` and blended over the stock colour. They cost a paint when the page changes, not a frame.
- A thick-thin printer's rule frames the page, with red, blue and gold blocks where the rules meet. The head closes on a broken double rule around a Byrne figure row (red circle, yellow triangle, blue square); the pack reveal uses the same rule.
- The title's capitals are red versals in both Shoppes. Shelf headings open with a red Roman numeral, set the title in spaced capitals and run a rule out to their note. Book V's sections open with their own Byrne figure over a thick-thin rule. Cash is a ruled figure in tabular numerals.
- The sale cards lie by hand, about a degree off square.
- Packs and cards deal in once per visit. A card deals in when its slot shows a new card (a reroll, a shelf page, an undone buy). A bought card's slot takes a red rubber SOLD stamp, and opened packs carry the same stamp. Cash ticks when it moves during a visit, and the amount spent or earned drifts beside the figure. Cards and packs give under a press. Only the slots that changed move, so later updates never replay anything. Transform and opacity only; reduced motion keeps the end states without the motion. This replaces the blind-pressed sold slot and "nothing new moves" in the entry below.
- iOS Safari shows pressed states: the page registers a passive touch listener, which Safari needs before it applies `:active`.

## 2026-12-18 · Shoppe materials: struck cards, plaques, tickets and card stock (presentation only)

- Card plates read as objects lit from the upper left, like the page. The frame is a bevelled moulding with a cast grain, bright along its top face and dark along its bottom. The card stock sits under the frame's lip, so its top and left edges are shaded and its bottom and right edges catch the light. The plate shows its thickness, a contact shadow and a soft ambient shadow. Frames are 2, 3, 3.5, 3.5 and 4 px from Common to Legendary, and the rarity auras are a little smaller.
- The name ribbon is satin over a woven tape and darkens where its notched ends turn under. The arch is sunk into the stock behind a double gilt fillet. Rare and higher engrave fine rays instead of broad stripes, Epic and Legendary at two scales. Glitter is scattered flecks instead of a dot grid.
- A card's price is a plaque struck in the card's metal, pinned to the plinth under the arch and centred. Pack reveals print Keep on the same plaque. Rarity gems sit in a bezel of the card's metal, on Shoppe tiles and on the detail sheet.
- Pack prices are punched card tickets, with Free in red ink. The pack odds print straight on the page. A sold slot is blind-pressed into the page.
- Buttons in both Shoppes and on the card detail sheet are pressed card stock with a printed inner rule. They sink when pressed, and disabled buttons are blind-pressed. Enter Level, the detail sheet's buy button and Open pack are Byrne-blue bookcloth with a tooled gilt rule and gold lettering; Overkill is oxblood cloth. The Mint's upgrade and finish rows and its exhibition chips lie on the page as printed cards.
- The detail sheet's card is 150 px wide, up from 116 px.
- Nothing new moves. Every change is a static gradient or shadow, and the existing glints, film and halo keep their reduced-motion stops.

## 2026-12-17 · Rounds everywhere, a clear board, and steered landings (presentation only)

- The step inside a level is a **round** wherever the player reads it. Card text, exhibit notes, unlock requirements, the status line and the tutorial no longer say "stage". Text that meant the whole level says level: Crucible melts on a level clear, Scaling Core counts levels cleared, Full House's four bins count across a level, and the status after a Closing clear reads "Level cleared". Round stats and the round score cover one round, as before.
- While aiming, the six gallery frames over the board stay hidden until the run owns a relic. The Workshop, peg placement and the title screen still show them, since that is where relics are bought and arranged.
- On a steered drop, a chip that lands while others still fly holds its bin until the drop settles: the glass breathes in the bin's payout colour and the figure gets a dotted underline. Its number then flies with the others. A later chip can still change an early chip's score (a fusion can consume it), so nothing is banked before settlement.

## 2026-12-16 · Supernova credit and charge display (presentation only, #184)

- A hit worth 400 points or more can fill and reset an empty Supernova in one contact. On Endless 6 that left the meter looking stuck at 0/400. Each fired peg now shows its earned percentage during the drop, including remote Quasar activations, and replay, the receipt and peg details show the charge or firing and the realized points.
- When several Supernovas fire on one PLONK, the single additive landing gain is split between their sockets in proportion to rank, rounded so the parts add up to the total. Socket credit survives fusion. Before, the last socket got all of it.
- Scoring and the save format are unchanged: 1,500 seeded launches matched main on settlement, board memory, round score and cash.

## 2026-12-16 · Late-game point scaling (rules 0.80.0, #183)

Flat rewards grow with the PLONK that earns them. At 1 million base and ×1,000 mult, a boosted blue plain hit adds 8,000 base, worth 8 million points.

- Direct base gains scale above 1,000 base and additive mult gains above ×20. Each socket, and each eligible standalone relic, boosts at most three activations per chip. Echo and Fractal repeat the resolved amount.
- After three factor hits at one socket by the same chip, the part of the factor above ×1 is halved: a ×2 pays ×1.5. Catcher factors are unchanged.
- Each card adds one landing reward per chip. Abacus and Keystone can each earn +50%; Polarity Polish, Row Ledger and Column Ledger +25% each.
- Large additive hits show the realized point increase ("+12.3K pts"), and replay labels scaled or reduced hits.
- On 256 matched level 10 openers on a point-heavy test board, the median payout rose from 457,179 to 543,333, and openers of at least 1 million rose from 59 to 80. On a 54-socket stress board, 5 of 256 openers reached the 1 quadrillion subtotal ceiling (was 3); the ceiling is unchanged. These are opening drops, not full-run win rates.

## 2026-12-16 · Savant rework and Magritte's twins (rules 0.79.0, #182)

- Magritte splits a PLONK on a rail or gate flip, or after 16 direct peg hits. The opposite-colour twin copies the original's base and mult at Magritte's place in the gallery. Each chip then scores on its own and doubles its own landing payout. At most two pairs split per drop. Negative chips, twins and originals that already split cannot split, including after an Escher return.
- Escher carries up to ×5 mult through a return. Galton rewards a chip that stays in either centre slot on either row. Dalí wraps splashes at the board's edges. De Chirico unlocks both face rewards on completed mirror pairs. Miró doubles the first eligible revisit per link. Möbius scales flip rewards with the chip's mult. Euclid skips drains during reverse replays and rewards up to ten hits.
- Costs and rarities are unchanged. On 256 matched level 10 openers with the starter board and Magritte as the only Savant, the median payout rose from 548 to 1,601 (2.92×), higher on 225 of 256 seeds. Across all 65 loadouts in `node tools/savantBalance.ts shots 256 1`, none of 16,640 drops hit the simulation cap or the scoring ceiling.

## 2026-12-16 · Level, round and rank; where a drop landed (presentation only)

- A Contract has ten **levels**, and each level has three **rounds**: Preview, Gala and Closing. The HUD said "Round 1 · Preview" while the drop summary said "Level 1 · Preview" for the same thing; both say Level now. The HUD plate reads L3 (Endless stays E2), its spoken label is "Level 3 of 10, Gala, round 2 of 3", and unlocks read "Clear Level N". A peg's upgrade step reads "Rank N" (it said "Level N"), as the rack and the Seal Shop already did. PLONKS stays the score's name, as decided under "PLONKS" below.
- The drop summary names the catchers the PLONKS landed in and the cash the drop earned: "Landed in $3 · +$9 cash". The HUD and its cash counter are hidden behind the summary. Each catcher is read from what it paid, so a Carousel shift or a swapped row still reads right, and a weakened or dark catcher shows what it paid (×1.25, ×0.5). More than four landings shorten to "and 3 more".
- Answering Yes on the cover and then choosing a destination counts as having read the Field Guide, so a first Contract opens on the board instead of on the Guide's index. No still starts the walkthrough, and the Guide stays in the menu.

## 2026-12-15 · Hazard counters and Turnabout (rules 0.78.0)

- [Four counter pegs](../README.md#countering-hazards) cover all eight penalties. Aegis carries a single charge per chip. Fast Pass, Skeleton Key and Gyroscope protect adjacent posts. Each kind banks a personal landing bonus once per chip. The Workshop deals counters for hazards in the next layout and checks the projected board after placement.
- Turnabout reverses exposed hazards and pays once per distinct penalty type per chip. The full pre-hit Rust or Leech drain becomes a gain. A fee becomes +15% mult. A reversed Rift keeps the tunnel without the dark interval. Negative launches and covered frames bypass the relic. Violet Fusion carries the union of reversed types.
- Field Guide demos, guarded post marks and PLONK paths show which saves fired. The Rack sits beside zoom to keep the sweep centered. The marker uses the same scale as the crit and void zones. Its guide connects to the projected launch and catcher positions.

## 2026-12-15 · Overkill, neighboring pegs and Workshop comparisons (rules 0.77.0)

[Overkill](../README.md#overkill) uses the banked Closing score divided by the adjusted target. Crossing several thresholds in a single drop earns each once. The extra Seals travel through the existing durable award transfer. Workshop prizes survive rerolls and saves. Undo restores the unspent prize alongside the item or rank. Choosing a prize peg costs no cash and leaves shelf prices and the free draft unchanged.

The [six pairs](card-index.md#neighboring-pegs) share a socket resolver across the simulation, the cabinet and the placement preview. Both original pegs stay installed. Bonus pulses cannot cause more detonations. The score replay and PLONK path record the new rewards.

Compare runs five matched opening drops for the current board and each of two placements with independent practice seeds. Each sample starts from the same Workshop snapshot, including ranks, stored charges, the selected chip, cash and next level hazards. Practice never consumes a real release. Peg stats uses signed direct score changes from the event ledger over all stages, grouped by socket and part. It reports quiet pegs separately because indirect effects can change the route without a direct gain.

## 2026-12-15 · PLONK rack and peg evolutions (rules 0.76.0)

The rack holds three consumable PLONKs. Buying a copy stores it. Arming a design is free, and choosing Standard saves it for later. A launch uses one copy for the lead chip. A dark launch plays without a special and leaves the selection intact. Old saves start with their previously loaded chip armed. Ranks apply to all copies of the same design for the entire Contract, including Endless. The Workshop lists each stocked design once. Undo restores ranks and copies together.

All eight designs gain personal landing rewards. Rank I adds 15 percentage points when the special pays and rank II adds another 15. Rank III keeps both increases. Split PLONK’s own twins receive their share, while independent launches keep their own scores. Receipts and PLONK paths identify each bonus. See the [card index](card-index.md#special-plonks) for conditions and rates.

The [peg table](card-index.md#peg-cards) lists all twelve rank III changes. Earlier hit bonuses stay in place. A second Compound bank keeps the multiplier and respects the existing base limit. Equalizer compares rounded personal scores with the drop ceiling applied. Wet Paint spreads from each hit dry socket once per drop while a rank III brush is installed. New paint dries next drop. The Mint remembers rank III Tally and Escrow balances and calibrates offline on a copy.

### Paired endgame drops

For each of 256 seeds, equip Sympathetic Bins, aligned Carousel and Kingmaker. Fill the starter sockets with the repeating rank III sequence Glass, Ballast, Glass, Glass, Glass, Compound. Launch one chip at x = 50 + (97 × seed mod 500). Compare each fully upgraded special with a standard launch on that same board. Three standard drops reached the existing quadrillion limit.

| Special     | Higher | Lower | Tied | Median change |
| ----------- | -----: | ----: | ---: | ------------: |
| Carbon Copy |    253 |     0 |    3 |       +149.8% |
| Flywheel    |    161 |    95 |    0 |       +172.8% |
| Washer      |    135 |   121 |    0 |        +59.5% |
| Loaded Die  |    253 |     0 |    3 |       +183.5% |
| Split PLONK |    220 |    35 |    1 |        +65.0% |
| Switchback  |    144 |   112 |    0 |        +60.7% |
| Honeycomb   |    253 |     0 |    3 |       +225.4% |
| Deadeye     |    134 |     0 |  122 |       +230.0% |

These are paired changes for one heavily upgraded board. A different route can miss a valuable chain. Try a special from the rack with **See board → Test drop** before spending it.

## 2026-12-15 · Six placeable pegs (rules 0.75.0)

Rubber Band, Stencil, Bad Press, Vanishing Point, Supernova and Wet Paint moved from gallery frames to the [peg pool](card-index.md#peg-cards). That leaves 62 peg cards, 66 regular relics and eight Savants. Old saves can finish with their existing frames. New stock uses independent peg IDs, so an old frame keeps its rank, stamp and target.

- **Rubber Band** occupies two adjacent sockets. The shop links neighbors in pairs from left to right. Either endpoint installs, upgrades or moves both. Rebounds on the same chip add up before its landing pays.
- **Stencil** compares the score gained from individual direct special hits before echoes, coatings and stamps. A successful print repeats the winning hit’s score operations once per installed Stencil each drop. A print cannot print another print.
- **Bad Press** banks the actual base and mult lost to hazards while installed. Presses share the bank. A direct hit collects and empties it. Blocked and reversed drains contribute nothing.
- **Vanishing Point** lets both faces through and pulses once per chip at each socket. **Supernova** charges from incoming scores and can detonate once per socket per drop. Neighbor pulses never trigger another burst.
- **Wet Paint** coats neighboring sockets once per drop. Each chip can collect each painted socket once starting next drop. Three coats fill its teal ring. The Mint carries coatings while Wet Paint is installed, keeps the previous print and moves a Supernova’s partial charge with the peg. Offline calibration advances its own copy.

Landing bonuses belong to the earning chip. Multiple hits from the same peg type add together. Distinct types multiply before the gallery’s landing bonuses and Kingmaker. Prices and all rank III effects appear in the card index.

## 2026-12-14 · Relics at high scores (rules 0.74.0)

Seventeen interactive relics and Sympathetic Bins keep their original payments and award a percentage of the earning chip’s score at landing. Hits on one card add together, then different cards multiply. For example, three Rubber Band rebounds and a Called Shot bullseye pay 1.75 × 1.75 = 3.0625 times that chip’s landing score, before Kingmaker. A covered frame cannot earn a bonus. Sympathetic Bins tracks each column for the run, paying ×1.1 on the first landing through ×2 on the tenth and later landings.

At the multiplier ceiling, Kingmaker and other personal landing factors can use spare base points. The subtotal limit stays at one quadrillion. The receipt records the operations so the replay reaches the same rounded total.

### Endgame comparisons

On the starter cabinet, repeat Glass, Ballast, Glass, Glass, Glass and Compound in socket order, all at rank III. Equip Sympathetic Bins, aligned Carousel, Supernova and Kingmaker at base rank. Launch one chip at x = 50 + (97 × seed mod 500). All 256 seeds from 1 to 256 followed the same paths and scored higher than 0.73.2. One reached the subtotal limit. This board deliberately stresses the multiplier ceiling.

| Seed |            0.73.2 |             0.74.0 |
| ---: | ----------------: | -----------------: |
|    3 |         7,375,126 |         14,602,751 |
|    2 |     1,553,000,000 |      6,150,000,000 |
|    5 | 4,155,001,000,000 | 16,453,804,000,000 |

## 2026-12-14 · Rubber Band under the Curator (rules 0.73.2)

Automatic Rubber Band anchors skip only sockets that Vanishing Point actually phases. When the Curator covers Vanishing Point, its saved targets leave the band in place during the drop, on the board and in the Workshop preview.

## 2026-12-14 · Interactive relics (rules 0.73.1)

The [card index](card-index.md#relics) lists each reward and rank. Prices, Workshop odds, targets and drop budgets stay the same. Quantum Entanglement and Afterimage keep their payouts.

- **Two chips.** Trading Places compares rounded personal scores before swapping. If one chip lands before a bump and a partner is still flying, both get half the base bonus instead. Binary Star upgrades the multiplier while keeping the same pull time. Hot Potato starts with the second chip of the first pair.
- **Lane choices.** Rubber Band starts across the center gap and pays the first direct hit on each anchor while intact. Vanishing Point keeps the path intact on Auto. Aim it to phase up to two sockets and pulse their neighbors at full strength. Möbius Scissors copies half the parent's base up to 120 without debiting it.
- **Drains.** Auto Forbidden Fruit reverses the first exposed hit. Choose a specific drain to avoid the half-pay penalty. Auto Safety Pin waits for a drain that neither Quotient nor Fruit converted. Manually moving a drain doubles the pin bonus and lets it pay alongside Quotient.
- **Last path.** Bookmark adds a chip once per stage. Stencil copies a previous special hit and Bad Press refunds a loss. On Auto both pay at the first plain hit. Target a particular socket for 12 extra base if reached. Stencil and Forbidden Fruit upgrades increase the percentage as well as the cap.
- **Catchers and pulses.** Trapdoor defaults to the first +40 prize. Carousel pays a smaller bonus while aligned. A same-tick fusion hands pending Supernova pulses to the surviving chip.
- **Cash.** The Pawn Shop advances $4 at base rank. Layaway credits the $1 deposit and discounts the locked price by up to $2 more, with at least $1 due. Existing holds keep the agreed price. A dark launch cancels an All In stake without spending cash or the stage use.

### Paired drops

Each cell counts **higher / lower scores out of 256** against the same board without the relic. Other scores tied. Before uses 0.72.1. The new columns use the same settings. Auto removes manual targeting for the six cards shown, keeping the same releases. These single-drop counts exclude purchase prices, cash gains and future benefits. The two Workshop-only relics have separate transaction, undo and save tests.

| Relic                | Level 3 before | Level 3 new | Level 3 Auto | Mint before | Mint new | Mint Auto |
| -------------------- | -------------: | ----------: | -----------: | ----------: | -------: | --------: |
| Trapdoor             |         17 / 1 |      80 / 0 |            – |       2 / 0 |  54 / 37 |         – |
| Carousel             |      100 / 154 |   154 / 100 |      254 / 0 |   128 / 104 | 163 / 89 |   245 / 5 |
| Winding Number       |         51 / 0 |     113 / 0 |            – |     107 / 3 |  136 / 5 |         – |
| Glass Cannon         |         16 / 0 |     256 / 0 |            – |    153 / 23 |  243 / 6 |         – |
| Called Shot          |         56 / 0 |     146 / 0 |            – |      57 / 1 |  159 / 1 |         – |
| Trading Places       |        52 / 11 |     255 / 1 |            – |     18 / 27 |  210 / 4 |         – |
| Quantum Entanglement |        249 / 0 |     249 / 0 |            – |     244 / 0 |  244 / 0 |         – |
| Hot Potato           |         57 / 0 |     231 / 0 |            – |      43 / 1 |  247 / 3 |         – |
| Binary Star          |      103 / 112 |    136 / 85 |            – |   104 / 105 | 115 / 95 |         – |
| Supernova            |         17 / 0 |     101 / 0 |            – |     208 / 2 |  221 / 2 |         – |
| Wet Paint            |         71 / 0 |     152 / 0 |            – |      72 / 0 |  157 / 0 |         – |
| Afterimage           |        186 / 0 |     186 / 0 |            – |     192 / 0 |  192 / 0 |         – |
| Bookmark             |      107 / 147 |    182 / 71 |            – |    91 / 164 | 164 / 91 |         – |
| Stencil              |         69 / 0 |      69 / 0 |       74 / 0 |     145 / 2 |  146 / 0 |   186 / 0 |
| Bad Press            |         83 / 0 |      83 / 0 |       89 / 0 |     105 / 0 |  106 / 0 |   132 / 0 |
| All In               |        256 / 0 |     256 / 0 |            – |     246 / 0 |  246 / 0 |         – |
| Forbidden Fruit      |        10 / 73 |     123 / 6 |            – |     46 / 45 | 134 / 26 |         – |
| Safety Pin           |        61 / 30 |     62 / 30 |      121 / 0 |     99 / 61 | 100 / 60 |   133 / 0 |
| Rubber Band          |        29 / 16 |     87 / 10 |     119 / 13 |     24 / 17 |  77 / 17 |   70 / 22 |
| Vanishing Point      |      120 / 114 |    147 / 87 |      243 / 0 |    82 / 126 | 91 / 117 |   211 / 0 |
| Möbius Scissors      |       153 / 52 |    166 / 39 |            – |    118 / 89 | 127 / 80 |         – |
| Antipodal Twins      |        137 / 0 |     137 / 0 |            – |     209 / 1 |  221 / 1 |         – |
| Klein Bottle         |        51 / 54 |     63 / 42 |            – |     81 / 75 |  86 / 70 |         – |

Run `node tools/scoring/exhibitAudit.ts 256 early` and repeat with `mint`. Add `--auto` for the Auto columns. For the original scores, copy this script into the same directory on 0.72.1. Seeds 52001–52256 use a separate previous Closing for history. Level 3 has two starter pegs. The Level 10 Mint fixture has 24 upgraded pegs. Pair and collision cards use gold releases. The rest use the mixed aim policy. Settings are fixed before simulating the measured drop.

**Why keep Auto?** On the Mint board, phasing the top plain peg nearest the release improved 91 drops and hurt 117. Leaving the path intact and pulsing neighbors on the first plain hit improved 211 drops and tied 45. Use Compare to try a particular lane. Changing a route can cost a later catcher or special, even when a relic pays immediately.

## 2026-12-14 · Cap the extra cost of preloaded boards (rules 0.72.1)

At Level 10, the 24-peg Mint board in the scoring audit paid the maximum socket penalty on top of the 1.72× level multiplier. Under 0.72.0 its Closing goal reached 254,560. Each extra starting socket still adds 15% of the adjusted goal, but the total increase stops at three times the unscaled base goal. Closing now asks for 63,640 + 3 × 37,000 = 174,640 on that board. Starter boards and both sizes of opening invention keep their 0.72.0 goals.

The table counts independent Level 10 stage clears on the Mint board across seeds 20001–20256. Run `node tools/scoring/rankAudit.ts 20001 256 1 --guard` and repeat with stages 2 and 3.

| Stage   | Before retune | 0.72.0 | 0.72.1 | Required |
| ------- | ------------: | -----: | -----: | -------: |
| Preview |           120 |     64 |     96 |       80 |
| Gala    |            71 |     38 |     68 |       55 |
| Closing |            51 |     17 |     48 |       40 |

## 2026-12-14 · Contract goals and between-drop recap (rules 0.72.0)

A starter board could clear Preview and Gala almost every time on one gold release. Of 400 seeded Contracts aiming for gold, 399 cleared the first Preview on the opening drop, 399 did the same in Gala and 372 did so in Closing. Every one of those Contracts reached Level 4. The first three levels paid out spare Closing drops with little pressure to choose a build.

Preview now asks for 30% of the adjusted level goal. Gala and Closing keep 60% and 100%. The opening goals rise to 420, 840 and 1,400. The first boss keeps its Gala and Closing targets. From Level 6 the goals rise faster as the gallery fills. The final Closing asks for 63,640 points. Endless keeps growing at 2.15× from the higher base. No changes to chip payouts, the 2/3/4 drop budgets, Extra Token, Mint scaling or the value of an unused drop. Staged saves use the new goals on resume. A legacy save without stages finishes its current round on the old scale.

After a drop that leaves another attempt, the settled board shows its paths, the actual score change and the remaining objective. The player can read the receipt or round stats and resume aiming with a single tap. Hard Closing calls out missing columns even when the score goal is met. The save is still committed once at release. Closing the recap keeps landed chips and path history until the stage changes.

### Paired Contract runs

Each column counts the number of Contracts that completed the level out of 400 starts. Mixed aim takes the gold notch with 25% probability and otherwise picks a neutral position. Gold aims at the centre of every gold notch. Both avoid the black zones. These rates describe the two simulated strategies. Actual players can aim and build differently.

| Level | Mixed before | Mixed now | Gold before | Gold now |
| ----: | -----------: | --------: | ----------: | -------: |
|     1 |          399 |       392 |         400 |      400 |
|     2 |          394 |       358 |         400 |      400 |
|     3 |          363 |       291 |         400 |      397 |
|     4 |          269 |       210 |         392 |      383 |
|     5 |          169 |       152 |         351 |      333 |
|     6 |          136 |       116 |         319 |      290 |
|     7 |          117 |        95 |         294 |      261 |
|     8 |           90 |        68 |         247 |      209 |
|     9 |           66 |        44 |         205 |      164 |
|    10 |           52 |        29 |         163 |      101 |

Run `node tools/scoring/rounds.ts 400 mixed 1` and `node tools/scoring/rounds.ts 400 gold 1` for the stage breakdown. The baseline uses the same script with the core at `cd66215`. Each bot takes the first placeable free peg, favours busy sockets, buys a Relic Pack when possible and prioritises extra launches. It spends remaining cash on shelf relics and at most one gallery upgrade per visit. It has no Mint invention, reloads or access to future paths. Late-stage rates are conditional on reaching that stage, so the boards that reach them can differ between versions.

## 2026-12-14 · Struck plates and glass medallions (presentation only)

Special pegs are now domed glass cabochons over an engraved die. The die finish sets the engraving: wavy rings for enamel, a sunburst for gold, a hobnail grid for steel, magma arcs for obsidian and rings for ruby and crystal. The icon is embossed ivory with a lit top edge and a shadowed bottom edge. The glass magnifies it slightly and shows a caustic crescent, a window reflection and a slow glint. Rarity sets the finish: Uncommon gets a pearl rim, Rare a star sparkle, Epic a holo rim and a PLONK rank gold glitter. Hazards breathe a dull ember. Plain brass rings are lathe-turned with a faint pearl film. Medallions remain one instanced draw call, and the glint stops under reduced motion.

Every card plate, including shop cards, pack reveals, the Mint's Peg Pack and the relic vitrine, uses one struck frame. The frame metal shows the rarity: pewter-brass, verdigris bronze, sapphire silver, amethyst with gilt, or gold leaf. The ribbon keeps the type colour: Peg red, Relic blue and PLONK yellow. The art sits in a keystone arch with a ray burst. Rare and higher add a holo film that follows the pointer and drifts when no pointer is over the card. Epic and Legendary add glitter, Legendary adds a halo and the rarity gem is faceted. Every plate tilts toward the pointer. Reduced motion stills the film, glitter, halo and glints.

## 2026-12-14 · Equal relic odds within a rarity (rules 0.71.0)

All 25 additions can appear at the first standard Workshop. A gold release supplies a second PLÖNK, so a permanent second launcher is optional. Replay cards can take their first qualifying hit after purchase. Supernova can appear before the player scores 750 in flight. A board still needs a possible target, such as an exposed drain for Forbidden Fruit.

The Workshop keeps its item categories and separate 28% Savant roll. Regular shelf relics use 60% Common, 27% Uncommon, 10% Rare and 3% Epic. A paid pack retains its printed 58/27/10/3/2 rolls. The Ledger remains one choice. Owned, held and already displayed relics stay out of the pack.

The dealer groups cards by rarity and ability. When a tier gets k slots among n eligible cards, each starts with a k/n chance of appearing. Dependent rounding keeps that chance while spreading the choices across abilities. This replaces swapping out repeated roles after drawing, which penalized cards in larger groups. The roll uses the existing Workshop streams and leaves the drop stream untouched. Saved offers stay in place until the next roll.

## 2026-12-13 · Motion relic payouts and trials (rules 0.69.0)

Redshift pays +6 base for each new row a PLONK hits on red. Rail Jet pays +20, +40 and then +60 per boost for each PLONK. Velvet Rim adds +0.60 mult on hard hits two, four and six per PLONK. Fractal can repeat the score operation while the physics runs once.

Workshop trials let players compare the current board with a fitted relic at the same release position. Switch between both paths, inspect the score difference and see what triggered. Trials leave the live Contract untouched.

## 2026-12-13 · Workshop relic choices (rules 0.68.0)

Shops and paid packs check the next board for usable relics. Packs skip shelf duplicates, including the other Ledger orientation. Repeated roles yield to a different role of equal rarity when possible. Row Ledger grows every five hits up to +7, giving it a higher ceiling than Column Ledger. A Quotient Peg that protects a Rift preserves the Grounding Strap charge and prevents an unearned upgrade payout.

See the [relic audit](relic-audit.md) for matched drops and pack checks.

## 2026-12-12 · Workshop simplification (rules 0.67.0)

Euclid’s Constructions are paused. Continuing an older Contract refunds the full purchase price of each active plan once, including plans with some launches used. Workshop undo keeps the other purchases. House visitors, the Curator’s covers and the Auctioneer’s bids still work as before.

## 2026-12-12 · Mid-drop relics (rules 0.66.0)

Rail Jet’s violet fins boost slow exits to 340 units per second toward the board. Each chip gets 2, 3, 4 or 5 charges. Fast exits, toll blocks and locked-rail rebounds do not spend them. Redshift’s ruby arrow increases gravity on the red face by 40%, 50%, 60% or 80%. It stacks multiplicatively with Moon Dust, Iron Heart and Ballast. A flip back to blue removes only the red bonus.

Skipping Stone adds three turquoise stones to the rim. Each chip gets 3, 4, 5 or 7 skips. A scoring tap on a plain peg below 180 units per second of inward normal speed leaves at 155 units per second along the normal before scatter. Special pegs, pass-throughs, cooldown contacts and locked-rail pockets never spend skips.

Wishbone’s ivory forks mark an opposite-face split on a solid middle-row hit by a launch chip. On the starter board this is row 6 from either end. Only launched chips can trigger it. The drop shares one split or two at max rank. A full board keeps the charge until the next qualifying hit. Each twin starts its own account and receives any upgrade points and Inheritance transfer. The six-chip limit and gallery reading order still apply.

## 2026-12-12 · Six motion relics (rules 0.65.0)

A fitted chip keeps its printed face and shows its hardware on the meter, in flight and at rest. Gold fins mark Kickstart, a blue crescent marks Moon Dust and a copper weight marks Iron Heart. Spring Rim adds mint pads and Velvet Rim adds rose pads. Sidecar fits two pearl studs. Covered frames lose both the visual and the rule. The artwork shares one texture across chips.

Kickstart changes launch speed from 30 to 240 units per second at base rank. Rift dives keep their own entry speed. Moon Dust multiplies gravity by 0.65. Iron Heart multiplies the result by 1 + 0.1 × solid hits, up to 1.5, before Ballast. Each chip earns 20 base on its fifth solid hit. Pass-throughs and pulses add no weight. Each newborn starts at zero stacks.

The rims change the velocity normal to the peg. Spring Rim adds 18 percentage points of restitution. Velvet Rim removes 24 on impacts of at least 180 units per second and adds 8 base when that contact scores. Together they keep 56% on hard hits and 80% on light taps. The locked rail pocket keeps its standard bounce so a chip can escape. Chip collisions and special peg impulses retain their own rules.

Sidecar uses the full stage allowance, including Extra Token. Preview, Gala and Closing each get a fresh opener. The new chips launch one lane apart toward the centre on the selected face. They each start their own account. Read competing launch cards in gallery order and stop at six live PLONKS.

## 2026-12-12 · Individual PLONK scoring (rules 0.64.0)

Every PLONK begins at 8 × 1, including red launches and splits. It carries its tally across both rails. Direct hits, pulses, painted sockets, active relics, penalties and actual catcher landings use that chip’s account. Each real landing gets its printed factor, including a return to an occupied slab. Cash stays in one wallet. Kingmaker doubles the best chip. Sum the individually rounded points, then apply settlement editions, Galton, House adjustments, Looking Glass and tax once. A whole-drop negative launch still debits the stage. The Mathematician compares total base with total mult before these group effects.

Violet Fusion combines both rounded values into a fresh ×1 base before its existing reward. Inheritance grants at most 500 extra base to the next child. Vampire transfers at most 200 base on each hit. Equalizer divides base with whole-point remainders in launch order. Conductor shares its mult only within range. Compound banks once per chip. Pulses and proofs receive these parts’ normal payments without moving points between chips.

The live bar and receipt read the same ledger. The receipt ranks the surviving accounts before drop bonuses. Source comparisons replay recorded awards and the original route. They do not re-run physics.

Rounds 1 and 2 retain their goals. Rounds 3–10 use base quotas of 1,900, 3,600, 7,500, 10,200, 12,800, 15,800, 20,000 and 25,000. The stage shares and Mint socket rules are unchanged. Compare `node tools/scoring/hazardBalance.ts 192 96201` with 0.63.0. The level 8 multiball median opener fell from 24,413 to 13,508 and the full round cleared 168 times, previously 170. Level 10’s ranked fixtures still cleared 192/192. The Mint fixture fell from 8 clears to 4 out of 192. Check the three stages separately with `node tools/scoring/rankAudit.ts 20001 256 <stage> --guard`.

## 2026-12-12 · Peg abilities and impact feedback (rules 0.63.0)

Peg rims now show the kind of reward earned. The etched icon stays visible. Red chevrons draw attention to penalties, while green plus signs show a successful Quotient conversion. Local sparks replace the board-wide wash on ordinary part hits. Only a new link in a special combo briefly slows playback.

- Spring Cup sends a half-strength pulse on a new catch. Turnstile pays PLONKS on a left kick and mult on a right kick. Seam Magnet pays extra before a chip crosses a rail. Inverter Gate rewards opening the drop with a flip, which can still shorten the route.
- Keystone counts its own socket. Tally pays its stored growth before red resets it. Lantern and Jackpot keep the plain reward while building their long-term bonuses.
- Odd Peg, Even Peg and Stitch Pair pay as plain on an unmatched direct hit. Mirror and Tracing keep the plain hit plus their fallback when no part can be copied. A successful Mirror still uses the copied face.
- The penalty schedule and drains are unchanged. Paired runs of `node tools/scoring/hazardBalance.ts 192 96201` on 0.62.0 and 0.63.0 kept starter clear counts at 187/192 on level 2 and 148/192 on level 3. Level 10 opening medians rose from 141,397 to 146,267 on the ranked board and from 674,469 to 701,427 on the ranked board with Quotient. These two builds still cleared almost every trial.

## 2026-12-12 · Stronger penalties for high scores (rules 0.62.0)

Larger flat losses made early boards harder and had little effect on large combos. Rust now takes an extra 20% of PLONKS above 500. Leech does the same for mult above 10. The level rates still use the full tally. Converting the whole loss into a reward made Quotient builds stronger as the penalties increased, so adjacent Quotient Pegs cancel the full loss but pay at most 80 PLONKS or 1 mult per hit, including Double Drain and Euclid replays.

Turnstile Toll now charges 15% of mult after two notches, Crowd Control charges 15% when it holds a new visitor and Wet Ink pays once per marked peg per drop. Closing the Shutter after one repeat disproportionately hurt the Mint board. It still allows two. The fixed placement plan, base peg values, quotas and Rift duration are unchanged.

### Paired simulation

Run `node tools/scoring/hazardBalance.ts 384 92301`. For the comparison, run the same script on 0.61.0. Each setup starts at the indicated level with the same 384 seeds and the scoring audit's aim policy. Payouts are for the opening drop. Clears count all three stages. The results describe these specific boards. Player win rates may differ. Only the Mint fixture pays the extra starting socket quota.

| Board             | Level | Median payout, old → new | 90th percentile, old → new | Clears out of 384, old → new |
| ----------------- | ----: | -----------------------: | -------------------------: | ---------------------------: |
| Starter           |     2 |            1,176 → 1,176 |              6,823 → 6,823 |                    375 → 375 |
| Starter           |     3 |            1,254 → 1,254 |              8,552 → 8,456 |                    303 → 303 |
| First boss        |     5 |            2,880 → 2,853 |            15,438 → 15,183 |                    150 → 146 |
| Mixed             |     6 |          20,490 → 18,618 |           101,890 → 87,710 |                    384 → 383 |
| Multi-chip        |     8 |          27,181 → 23,325 |          201,812 → 150,842 |                    361 → 357 |
| Plain + Polish    |    10 |            9,223 → 8,630 |            41,526 → 37,212 |                    213 → 166 |
| Mint              |    10 |          14,320 → 13,420 |          131,965 → 112,676 |                      24 → 20 |
| Ranked            |    10 |        228,727 → 106,672 |        1,103,565 → 649,824 |                    383 → 382 |
| Ranked + Quotient |    10 |      1,850,662 → 542,164 |     21,069,155 → 2,083,739 |                    384 → 384 |

The ranked boards still clear almost every trial. The plain board with Polarity Polish lost the most clears, so watch that build in playtests before raising the drains again.

## 2026-12-12 · Plan around penalty pegs (rules 0.61.0)

The fixed [level schedule](../README.md#bosses-and-hazards) replaces the house roll. Each level after the first adds one penalty up to nine. Boss selection still varies, but it cannot change the layout. Customs House uses the scheduled Toll and Counterweight. Double Drain doubles losses without adding extra Leech Pegs. Existing saves keep their current level intact.

The Workshop previews the next board, including the effect of a pending placement. An occupied target moves the hazard to the closest eligible opening, with earlier socket IDs winning ties. Future homes and the second pan get priority over a shorter detour. The level opens on a full-screen opaque quota page. When it closes, only the new hazard gets a cue.

## 2026-12-11 · Readable drops and catcher balance (rules 0.59.0)

Only occupied peg geometry is drawn. The phone track holds one scoring cause while the chip falls. The settled receipt includes the visitor verdict, Looking Glass adjustment and chip-producing cards. Multiplier catchers pay their printed factor once per slab to a chip from the launch group. Mid-drop copies collect +0.50 mult and Dalí splashes add a neighbor’s excess over ×1. Cash and chip slabs keep their usual payout.

The Toll Peg pays $3 for 20 PLONKS or $4 after a physical crossing. The Workshop offers the two Ledger orientations as one choice. Previously installed Ledgers retain their counters.

Decisions that change or settle something in the design document
([GDD v0.1](Mobius_Plonk_Game_Design.pdf)). Newest first. The code follows this log where the
two disagree.

## 2026-12-11

### A one-row phone HUD; the score rides the quota fill

On a phone the live equation (PLONKS × mult = payout) no longer has a row of its own. While a
PLONK falls it takes the quota track's place in the stats row; between drops the quota is back.
The row keeps one height either way, so the drop track still never moves under a thumb, and
the top bar is about 44 px shorter. The quota readout rides the fill's edge: flush left with
nothing scored, sliding right as the round's score grows, flush right at the quota. It is one
readout now; the second copy drawn over the fill had slipped beside the first on phones and
showed as a stray figure after the quota.

### The house's roll: one more hazard a round, revealed like a slot machine (rules 0.54.0)

Every round after the first plants one more hazard than before: 0, 2, 2, 3, 3, 4, 4, 5, 5, 6,
and 6 in each Endless round. Round 1 stays clean so the seam is learnt on an empty board. Where
and what they are still come from the round's own stream, `('hazards', round)`, under the same
limits: never in the first row or on a part, at most one Rift, Toll on an edge, Shutter on a
catcher row. On a Customs House round the third hazard is drawn as usual beside the boss pair.

When the round banner comes up, one light per hazard runs over the open pegs in random hazard
colours, slows down, and the lights lock one by one onto the planted pegs (about 1 s for the
first, then 0.32 s apart). The spin is presentation: its flicker uses effects randomness, the
lock order is shuffled so the first stop gives nothing away, and the drop is always simulated
against every planted hazard (launching locks any still spinning). Reduced motion skips the
flicker and shows them together after the same pause. The Field Guide pauses the spin while it
owns the board.

Run bot, greedy, 100 runs, seed 1: wins 19% → 18%, median rounds cleared 4 → 4. Median drops
fall from round 3 on (round 8: 123,884 → 64,956). The win rate moves within noise at this sample;
the cost lands in the median drop, not yet in clears.

## 2026-12-09

### One free Peg Pack per workshop (rules 0.52.0)

Rerolls can change the three offers until the player keeps a peg. Taking a peg or trading the pack for a Mint delivery spends the free pick for that visit. The next workshop grants a fresh pick.

### The colour table

One meaning per ink, recorded at the top of `src/ui/bookPages.css`:

| Ink    | Means                                                                                   |
| ------ | --------------------------------------------------------------------------------------- |
| Blue   | The PLONK's blue face (and PLONKS, which blue scores). Nothing else.                    |
| Red    | The red face (and mult), and anything that takes: Nega-PLONK, hazards, losses, Abandon. |
| Yellow | Brass and score: totals, the quota fill, the payout.                                    |
| Green  | Cash ($) only.                                                                          |
| Black  | Ink: text, rules, the primary action, focus, and "on".                                  |
| Rarity | Gems and the arch glow only, never a fill.                                              |
| Type   | Peg red, relic blue, PLONK yellow, only as the printed band on a card and on its pack.  |

The cover's three destination tiles (PLÖNK red, Mint blue, Shoppe yellow) keep their colours
as the book's chapter colours. Switches, selected options and "on" toggles moved from blue to
ink; the Mint's upgrade level moved from blue to brass.

### One card face

Every plate (the Shoppe, pack reveals, the gallery frames above the board and on the title,
upgrade previews) prints the same card: paper stock with a fine grain, an outer rule whose
weight is the rarity, a band across the top in the card's type colour carrying its name, the
figure in a paper arch, and a cut gem for rarity. Type colour no longer fills the whole card.
The Mint Shoppe's exhibition chips and reveal cards use the same paper, band and rule.

### Brass and paper chrome

The run's top bar, the Mint's top bar and dock and the board zoom are printed labels in brass
frames (`src/ui/chrome.css`): paper surface, brass and ink rules, book numerals. The PLONKS ×
mult = payout strip keeps blue and red figures (the faces that score them) on paper cells with
a brass payout. Empty rack slots are dotted rules. Board placards and the drop's verdict are
paper labels; a special peg's placard keeps its part colour.

### One Shoppe

The Mint's seal shop is the "Avante Garde Carde Shoppe" too (Book V · The Shoppe), rebuilt on
the between-rounds page: the section index wraps onto the page, headings lose their embossing,
the Peg Pack comes first and sits on the first screen, prices are ink tags, and "Place on board"
is the ink primary button.

### Lettering rules

- One typeface: the whole game is set in EB Garamond. `--body` and `--mono` now point at it;
  figures are lining and tabular wherever they count.
- Ö appears only in display capitals (running heads, titles, tabs, buttons set in capitals),
  never in running text. Every running head goes through the same lettering.
- Books are numbered in one sequence: II The Mint, III Field Guide, IV the between-rounds
  Shoppe, V the Mint's Shoppe.
- Keycap hints (Esc) show only where there is a keyboard: hidden on touch and no-hover devices.

### Sparks print as ink flecks

Particles are solid rounds with a darker rim that hold full strength for most of their life,
so special-peg strikes and bin bursts read on the lit glass.

### Mint inventions in Contracts (rules 0.51.0)

Keep building the whole idle Mint. At the opening, take the stock Mint Peg and Furnace and choose at most one additional invention. After round 3, the original free pack can be traded for a second unused invention before a reroll. The exchange commits previous shop actions. A linked pair travels as one invention, keeps its rank, and uses one charge from the pair. Anchored parts still occupy a selection. A distinct copy of the opening design is eligible. Existing full-board Contracts finish under their original loadout.

The [first-shop cash experiment](balance/mint-first-shop.md) compares a 500-seal collection under both rules against a starter-only board.

### Charged Contract starts, shelf prices and shared forks (rules 0.50.0)

Galton has two forks to spend across the entire drop. Returns, crit pairs and other additional chips share them. Magritte can split at a rail or Inverter Gate, subject to the shared two-second cooldown and the one-split limit. A gate twin gains no rail crossing credit.

The first shelf price is unchanged. Each completed paid purchase adds $8 to subsequent shelf prices until the next workshop. Rerolls keep the purchase count and undo restores it. Free drafts and pack sticker prices are unchanged.

### A special peg's strike is a set piece

- Striking a special peg (any part but the Black Hole, whose orbit tells its own story) stops the
  board for a beat (0.13 s at 8% speed), runs two shockwaves and a braided ripple out in the
  part's colour, throws a fountain of sparks with deep-toned flecks and a white-hot core, washes
  the screen in the colour, shakes the camera, and strikes the part's name over the peg on a
  placard in its colour.
- Each further special strike in the same drop is a chain: the placard reads "Mint Peg ×2", the
  stop holds a little longer and the wash, shake and sparks build, up to the fifth.
- Sound: a bell and glassy shimmer over the pluck that climb the scale with the chain. Haptics: a
  firm knock with a ringing after-buzz.
- Presentation only: the stop is a playback speed, so outcomes for a seed are unchanged. The Mint's
  calm staging and reduced motion skip the stop and particles.

### Packs look like sealed foil; cards print on card stock

- Pack wrappers gain ribbed foil crimps, pillow shading, a diagonal gloss, crease lines and a fine
  grain, so they read as sealed packets rather than flat plates.
- A pack is labelled by its kind alone, set large: PEG, RELIC, PLÖNK (Mint: Peg). Screen readers
  still hear the full pack name.
- Card faces carry a paper grain, a linen weave and a soft print sheen over the type colour; the
  arch interior and the Mint reveal cards get a lighter grain on their paper.

### PLÖNK on the cover starts a new game; special pegs arrive last

Choosing PLÖNK on the opening cover starts a fresh game straight away (asking first if it would replace a saved one), instead of going through the Mint. A new game opens on the plain board; once the round banner clears, each special peg pops into its socket in order with a flash and a placing click (1.6 s, then 0.35 s apart). A board reload carries this through the `contract-new` boot entry. Launching completes the reveal first, so a drop is never simulated against a special peg still drawn as plain. For a first-time player the Field Guide opens first and the reveal starts when it closes; if the Guide is opened mid-reveal, the reveal waits while it owns the board. The three cover destinations are large touch tiles (PLÖNK red, Mint blue, Shoppe yellow), each with a Byrne mark and a line on what it is.

### Rarity glow on card plates

Uncommon and rarer plates light up in their gem colour: the drawn icon gets a halo, and the arch's rim line glows outward (the recess stays unlit). The glow grows with rarity (3, 5, 7, 9 px); Epic and Legendary arches pulse slowly unless motion is reduced. Common plates stay plain.

### Uncapped Shoppe; rerolls restock the free Peg Pack (rules 0.49.0)

The workshop's two-paid-pick limit is lifted for now: buy as many packs and cards as cash allows, and reroll as often as you can pay for. Every reroll also deals a new free Peg Pack (stream `draft/nextRound/rerolls`; reroll 0 keeps the original `draft/nextRound` stream, so a workshop's first draft is unchanged). Purchases are still counted. Payouts are unchanged; the baseline's save hashes moved with the version.

### Avante Garde Carde Shoppe; legible Mint pack reveal

The between-rounds shop is titled the Avante Garde Carde Shoppe; the Mint's seal shop keeps its name. The Mint Shoppe's Peg Pack reveal now takes the whole folio (the masthead and exhibition hide while it is open) and prints each curio as a full-width paper card in book ink: art, rarity pill, name, the summary in sentence case, then a full-width Place on board. The workshop's reveal styles are scoped to `.shop-leaf` so they no longer leak into the Mint. The title-screen cabinet is drawn 7% larger than its Mint-style fit (`TITLE_BOARD_SCALE`).

### Title screen in the Mint's window

The title screen uses the Mint's bright window backdrop and the Mint's framing (sky above and below the cabinet) instead of a random round backdrop filling the screen edge to edge. Rounds keep their own backdrops.

The dark pool behind the wordmark and the screen vignette are lighter (about a third of their old strength), and the Play button's orbiting coil and portal are 15% brighter.

### The book asks first

Play always opens the Euclid cover with one question: "Do you know how to PLÖNK?" No starts the first-time walkthrough (the guided drop, then Book II · The Mint). Yes offers three pages: PLÖNK (the New Game / Continue page), the Mint, and the Avante Carde Shoppe, plus Back to the question. Returning players are no longer sent straight to the Mint, and the `opening-book/v1` marker is no longer read or written. When the Mint lives on a different board, the board reload carries the chosen page (`mint-run`, `mint-shoppe`) through its boot entry.

Book copy is short: one sentence or point per line. A word that names a colour-coded thing (blue, red, PLÖNK, Mint, Shoppe, brass, cash, mult) is printed bold in its ink, everywhere the book narrates.

### Legible book type

EB Garamond replaces Fraunces (display), Fondamento (the narration hand) and the blackletter titles throughout. Weights drop a step (bold 700–800 → 600, 600–650 → 500) and display type is set upright, not italic. Tutorial and run-guide running text is set in sentence case; the book's capitals with Ö stay on labels, tabs, buttons and running heads only. Page and dialog titles keep their full stop and the woodcut headpiece.

### Packs in the Shoppe (rules 0.48.0)

The between-round Avante Carde Shoppe sells packs. Each reveals three cards and the player keeps one or skips.

- **Peg Pack** (free, one per workshop): the draft, now dealt by pack odds. Its first-workshop routing guarantee and the physical-routing guarantee before an Auditor round still hold. Keeping a peg goes straight to placement, as the draft did.
- **Relic Pack** ($6) and **PLONK Pack** ($4): bought with one of the workshop's two paid picks. A Relic Pack never shows a relic already owned and can deal a Savant. A PLONK Pack's kept PLONK is loaded for the next drop, so it cannot be opened while one is loaded; a Relic Pack cannot be opened with a full gallery.
- **Odds** per revealed card: Common 60%, Uncommon 27%, Rare 10%, Epic 3%. A Relic Pack takes a 2% Legendary (Savant) share out of Common. A rarity a pack has no card of shares out its weight (PLONKS have no Epic, so a PLONK Pack prints 62 / 28 / 10). Rarity follows `itemRarity`, the same tier the card shows. Each pack prints its odds.
- Opening a paid pack locks undo, like a reroll, so its cards cannot be seen and refunded. Keeping or skipping can be undone back to the open pack. The workshop cannot be left or rerolled while a pack is open. A reroll restocks both paid packs.
- The singles shelf is three slots of pegs, relics and motifs. PLONKS are sold only in PLONK Packs.
- Packs draw from their own stream, `(seed, 'pack', kind, round, rerolls)`, so buying one never moves the shelf, the draft or a drop. Drop outcomes for a seed are unchanged; workshop stock changed, hence the version bump.

### Byrne type colours

Each card type prints in one of Byrne's inks: pegs red, relics blue, PLONKS yellow, motifs on plain paper. Rarity moved off the fill to a cut gem in the plate's corner (grey, green, blue, violet, gilt) and to the weight of the rule round it (hairline, heavy, double, gilt double). The Shoppe, the pack reveal and the Card Index use the colours; the packs' wrappers carry them too, each with its own Byrne figure (Book I, Prop. I's two circles for pegs, a gallery square for relics, a split PLONK for PLONKS) and a foil crimp.

### Every dialog is a page of the Elements

Pause, settings, records, the card index, how to play, the run chooser, confirmations and the Mint's upgrades print on the same leaf as the tutorial: cream paper, black ink, a woodcut headpiece, a double rule round the type area, and a title closed with a full stop. Primary actions are ink-filled; switches fill Byrne blue. Each tutorial plate opens like Book I, Prop. I in Byrne: headpiece, chapter title, small-caps book and plate lines, and the plate's statement in italic beside a woodcut initial. Each index section opens on a headpiece with its chapter title. The Mint's seal-bought Peg Pack wears the run's Peg Pack wrapper.

## 2026-12-07

### Stamps are Motif cards

On screen the stamps are now Motif cards, or motifs: “give a peg a motif”, the Motifs tab in the card index, “Includes the Abstract motif”. The word fits styles of art and mathematics better than a rubber stamp or a seal. Code keeps `stamp` (`StampId`, `STAMPS`, `cardStamps`), so saves are untouched. The Mint's PLONK stamp, a die that strikes more brass into each PLONK, keeps its name and its Patronage & Stamps shelf, since it is not a card. No rule changes.

### Stamps become styles of art and mathematics (rules 0.36.0)

Each stamp is now a school of art or mathematics and pays the way that school sees the board, reading faces, crossings, parts and neighbours instead of paying a flat amount. Prices and rarities are unchanged.

- **Euclidean** (was Foil, $3): a hit pays +40 PLONKS while the PLONK has never physically crossed a rail, +20 once it has. On a gallery card: +40 per drop if no PLONK crossed a rail, +20 if one did.
- **Surreal** (was Lacquer, $3): a plain peg reversed. A blue PLONK adds +0.40 mult and a red one +40 PLONKS. On a card it reads the last PLONK to land.
- **Abstract** (was Gilt, $5): ×1.35 mult on a hit while the peg is bare, ×1.15 if a part is on it. On a card: ×1.25 per drop.
- **Renaissance** (was Gold Leaf, $3): +$1 per hit, +$2 from a red PLONK. On a card it reads the last PLONK to land.
- **Fractal** (was Echo Seal, $4): the peg's scoring repeats at half size, then at quarter size, part and all, instead of once at full size. Cash is not repeated. A ×mult is scaled by its excess over ×1, so ×1.25 repeats as ×1.125 and ×1.0625. On a card it repeats the card's first bonus the same way. Its PLONK capstone also repeats the first operation at full size.
- **Minimalist** (was Steel, $4): ×1.3 mult at the end of a drop in which PLONKS struck a neighbouring peg but never this one (was ×1.2 for any drop that missed the peg). Its upgrade bonus reads "Minimalist pays"; the capstone pays $2 when it does. On a card: unchanged, ×1.20 if the card earned nothing of its own.
- **Non-Euclidean** (was Annex, earlier Negative, $9): card only, a seventh gallery frame while held. The gallery holds more inside than out. Same effect.

Upgrade bonuses for a stamped hit read "Styled peg hit". The ids change with the names (`foil` → `euclidean` and so on; `negative` → `nonEuclidean`); saved runs, undo snapshots, shop stock and card stamps are renamed on load. Each style has new workshop art (Euclid's two circles, an apple before a cloud, point, line and plane, a perspective arch, a Sierpinski triangle, a quiet peg grid, nested frames) and its own colour on the board.

### PLONKS

The score and the thing you drop are both called PLONKS. Card text, HUD, receipt, popups, tutorial, help and the Mint say “+40 PLONKS” for what they said as chips or points, and “a red PLONK” for what they called a disc, chip or coin. A negadisc is a nega-PLONK. Mult keeps its name for now. Only player-facing words change: identifiers (`addChips`, `disc`, the `chips` bin kind), save keys and CSS classes keep their old names. No rule changes.

### Renames: Annex, Curfew Lamp, Preview · Gala · Closing, Patronage

Words that read as borrowed from Balatro are replaced; no rule changes. The Negative stamp is now Annex, and it looks like a new wing in patinated bronze rather than a card in inverted colours. Dusk Lamp is Curfew Lamp. A round’s three stages are Preview, Gala and Closing (were Opening, Raise and Showdown). The Salon’s Vouchers & Stamps shelf is Patronage & Stamps. Saved runs keep working: the ids behind the names (`negative`, `duskLamp`) are unchanged. `docs/divergence-notes.md` lists what still overlaps.

### The gallery reads both ways (rules 0.35.0)

The gallery is an ordered row of frames. A blue chip reads it left to right and a red chip right to left: when several cards answer the same peg hit, crossing, landing or launch, they pay one after another in that order, using the face the chip has at that moment. Settlement (card stamps and end-of-drop cards) reads in the direction of the last chip to land. This replaces “left to right at settlement” from rules 0.33.0. Because adding mult and multiplying it do not commute, +mult before ×mult pays more than the other way round, so the same two cards can pay differently on blue and red.

Cards can be rearranged freely while aiming, in the workshop and while placing, and lock when a drop launches. Drag a card along the rail, long-press it and tap another to trade places, or use Enter and Shift+arrows. Rearranging costs nothing and takes no undo step; undoing a sale puts the card back in its old frame. Brass end caps show the reading direction (blue › on the left bracket, red ‹ on the right), and during playback the cards answering one event light in reading order. The receipt tags each card’s line with its frame and how often it was read each way.

Four relics use position. Frontispiece (Common, $5) gives +0.40 mult when read first on a landing. Colophon (Epic, $8) gives ×1.25 mult when read last on a landing. Hinge (Uncommon, $6) gives +0.15 mult for each card that paid before it on the same event. Ditto Mark (Rare, $7) repeats what the card read just before it paid: its left neighbour on blue, its right on red. Ditto Mark and Hinge listen to every reading rather than an event of their own.

Galton’s closing check (rules 0.34.0) now runs the settlement once without committing it to see whether the drop clears the quota, so the check sees the same order the drop will pay in.

## 2026-12-06

### Möbius flips and Galton’s center count (rules 0.34.0)

August Möbius adds 10% of current mult per band flip, up to +20. Francis Galton keeps two generations of splits. Chips bounce independently. Escher returns carry the chip’s remaining splits. Each chip that stays in slot 3 or 4 on either row counts once across the round. On quota clearance or the last available drop, the closing drop’s mult scales by that count, with a floor of ×1. The next quota starts a fresh count.

### Gallery stamps (rules 0.33.0)

Loose stamps can go on a peg or an owned gallery card. Each card holds one edition. Read the card effect before striking it. Gallery editions pay left to right at settlement. Echo Seal repeats the card’s first recorded score or cash bonus, and Steel pays when the card has none. Negative is a card-only shop stamp costing $9. It opens a seventh frame while held. A full seven-card gallery must free a slot before overwriting Negative. Selling the Negative card itself closes the extra frame.

### Six gallery slots (rules 0.32.0)

Relics and Savants share the six frames above the board. The Shoppe pays half a card’s base price in run cash, rounded down. Selling frees its slot immediately and costs no shop pick. Undo restores its rank. Older saves retain their visible cards and receive resale cash for overflow.

### Stacking hazards and The Customs House (rules 0.31.0)

The Toll tracks crossings on one rail. Wet Ink gives each marked peg two paid activations per drop. Crowd Control holds every third distinct visitor for one second. The Shutter closes a catcher to extra triggers until a chip physically lands there. Counterweight pairs two pans and tips on three net hits. The Customs House pairs a Toll with a Counterweight. Board markings show the live charges, and hazards cast a slightly wider pool of their own light than installed parts.

### Miró links six pegs per drop (rules 0.30.0)

All discs in a drop share the first six distinct pegs they strike. Starting with the third link, hitting a member pays 25 chips and 0.25 mult per linked peg. Gold rings mark the members and hairlines connect them until settlement. The gallery card traces each new link, and the scoring peg pulses on payment.

### Mint Peg pays on either face (rules 0.28.2)

A direct hit pays $2 on blue or red. PLÖNK raises that payout to $4. Neighbor pulses still award chips only.

### Avante Carde Shoppe and peg inspection (rules 0.28.1)

The Mint now presents seal purchases in the Avante Carde Shoppe. Tap a peg for its art, rank and stats. Between drops, move an installed part to an open socket, upgrade it, or confirm its removal. Paired parts stay together, and stamps stay on their sockets.

### Avante Carde Shoppe and one-billion-chip drops (rules 0.28.0)

Installed run parts cost $4, $7, and $11 to upgrade. Mint peg upgrades cost 25,000, 2,500,000, and 150,000,000 Brass. The per-drop ceilings of one billion chips and ×1 million Mult allow one quadrillion points before Looking Glass and tax. PLONKed Looking Glass can double that payout.

### Four-times options (rules 0.27.0)

Run playback cycles through 1×, 2× and 4×. The bottom-right catcher and its top-left mirror apply ×4 mult. The Seal Shop sells two hours of 4× drop brass for four seals, including disc stamps and eligible time away. It shares a timer with Double Discs.

### Upgrade the installed card (rules 0.26.0)

Mint brass pays for two upgrades and a third PLONK purchase on one installed peg. The two upgrades deliver two and three of the original stat increments respectively. Existing cards move up to the first rank that preserves their strength, including PLONK and workshop undo history. An anchored
peg keeps the investment. A temporary peg carries it for its remaining runs. The starting run
board copies the installed levels before temporary charges are consumed. New drafts,
replacements and purchases start unlevelled. The endpoints of one paired part level together.

Run cash pays for workshop upgrades to the selected peg, stamp, owned relic or loaded disc.
These upgrades can be undone, and expire with that instance. Each upgrade shows its cost,
rank effect and PLONK ability before purchase. A PLONKed Black Hole holds for twice as long
and rearms after the disc clears its field; a Wormhole Pair can transport a returning disc.

### A painted sky, not a neon void

The two faces had stopped meaning anything because they were everywhere: cobalt and vermilion
edged every dialog, split the wordmark, swept the drop meter, glazed the Contract key and
haloed the pause screen, the bins were set in a neon-tube face with coloured glows, the
workshop cards were saturated slabs, and the cabinet hung in a black void with stars. It read as
a generic neon game. The new direction borrows the vocabulary of the surrealists (Magritte's
painted skies and objects that should not float, Dalí and de Chirico's raking afternoon light)
without quoting any painting.

- **The cabinet hangs in a painted day sky.** Cerulean deepening toward the top, paling to a
  warm haze, crisp-topped cumulus shaded blue-grey underneath. Square and cropped to cover the
  window, so clouds never stretch. The apparatus stays dark graphite and nickel steel, as "The
  case is dark" requires: a dark object against a light sky.
- **The faces are pigments.** The sky face is a painted cerulean and falls; the earth face is a
  terracotta and rises. Still cool against warm, so "blue falls, red rises" and every line of
  copy hold. They appear only where they mean a face (chips, the band, trails, the tally, the
  tutorial), never as decoration.
- **Everything else is gallery.** Warm umber placards, plaster-white ink, gilt hairlines. The
  half-twist edge on panels is one gilt line that still crosses itself. Focus rings are gilt. The
  one action on a screen is a plaster key. Apple green is money, gold leaf is what pays, brass is
  the Mint's, crimson is danger (danger keys were terracotta, a face colour).
- **No glows.** Every coloured halo, chromatic split and neon outline is gone; only dark
  legibility shadows remain. Parts, stamps and Mint tiers keep their own hues with the neon
  taken out, and workshop cards keep their kind's hue as a deep glaze (verdigris, gilt, plum,
  lapis).
- **Type.** Fraunces, a soft old-style serif, replaces the wide geometric display face and the
  neon-tube bin face. Bins are painted italic figures that take their payout pigment on a hit.
- **The wordmark states the rule without colour.** Ivory letters throw long shadows under an
  impossible light: P and L (the falling face) cast down, N and K (the rising face) cast up.
- **Light.** The key is a low afternoon sun, so pins throw long shadows across the glass; the
  fill is sky from above and a little earth from below.

Still to come, roughly in order of impact:

- **Day and night faces.** Make the band a strip of day sky on one side and night sky on the
  other, so the half-twist turns day into night: "the sun sets, the moon rises". Chips would
  carry a cloud on one face and a crescent on the other. This renames the faces in copy, so it
  is a decision, not a restyle.
- **Shadows that disagree.** A chip on the rising face casts its shadow upward: the rule, drawn
  as impossible light, on the board itself.
- **The sky keeps time.** Morning at round 1, dusk by the boss rounds, night for the last; the
  Mint idles in a long afternoon.
- **Soft objects.** Under reduced-motion rules: a bin sags under a big payout, the drop total
  drips into its bin, the meter's red zones droop like wax.
- **Placards and catalogue.** The HUD as gallery labels, a Contract's end screen as a catalogue
  page, the codex as a catalogue raisonné, seals as wax.
- **Hazards as holes in the picture.** A Rift cut through to the sky behind the board; a Black
  Hole as an eclipse.

### Contract stages (rules 0.23.0)

Each level has three separately scored stages. Opening gives two drops to reach 25% of
the level target, Raise gives three for 60%, and Showdown gives four for 100%.
Extra Token adds a drop to each stage. Cash, board growth and the run score carry forward.
Only Showdown pays the level reward, melts Crucible neighbours and opens the workshop.

The level target is its base quota multiplied by 1 + 0.08 per completed standard level
(up to 1.72×) and by the starting Mint load. Each occupied starting socket beyond the
cabinet's starter count adds 15% to the load factor, capped at 4×. Buying more parts during
the Contract keeps the starting load factor. Endless uses all three stages too.

Each workshop offers one free draft and two paid items. Rerolling keeps the remaining
picks. Canceling placement preserves a pick, and undoing a purchase refunds it.
An existing save finishes its current round or shop under its previous terms.

### Gold Leaf (rules 0.22.0)

Gold Leaf pays $1 on every scoring hit, including repeat hits on the same peg in one drop.
The same rule applies to parts that come stamped from the shop.

### Split Disc and late-round hazards (rules 0.18.0)

The $5 Split Disc forks on a blue-to-red rail crossing. Both discs rise, collide and score
on the shared tally. It splits once per drop and respects the six-disc limit.

Starting in round 6, Rust takes a share of the drop's current chips and Leech takes the
same share of its multiplier, on top of their flat penalties. The share starts at 10%,
rises five percentage points per round and stays at 30% in Endless. Rounds 6–10 plant
three, three, four, four and five hazards respectively. Double Drain doubles both losses.

### Boss rounds (rules 0.14.0)

Rounds 5 and 10, then every fifth Endless round, are boss rounds. Each run draws its bosses from
its own ('boss', round) stream, never the same one twice in a row, so the workshop before a boss
can name it and the player can build against it. Beating a boss pays $5 on top of the clear.

| Boss           | Rule                                                                           |
| -------------- | ------------------------------------------------------------------------------ |
| The Auditor    | A drop with no rail crossing pays half (the old Parity Audit).                 |
| The Seamstress | Crossings still flip the disc but add no chips or multiplier.                  |
| The Blank      | Plain pegs score half.                                                         |
| The Leech King | Every hazard takes twice as much, and he plants two extra Leech Pegs.          |
| The Tyrant     | The meter sweeps 1.5× as fast with two extra red zones.                        |
| The Pendulum   | The board leans left, then right on alternate drops (16% of gravity sideways). |

The boss is derived from the seed, so saves need nothing new. Ordinary drops are unchanged (the
golden tests hold); only boss-round drops play differently.

Run bot, 200 runs each: greedy wins 43% (was 48%) and clears round 5 74% of the time (was 81%).
By boss, greedy clears the Leech King 69%, the Seamstress 72%, the Blank 84% (it first took plain
pegs to nothing, and only 62% cleared), the Pendulum 84%, and the Auditor and Tyrant 89%. The
Tyrant is likely harder for people than for a bot that never mistimes a stop.

The bot's previews now vary the drop index instead of the run seed, since the seed picks the boss.

### The Möbius Knot counts three crossings, and the tally has a ceiling (rules 0.13.0)

The run bot (`tools/runbot.ts`) found drops paying up to 10^118. A Möbius Knot multiplied ×1.25
once per crossing the disc had made, on every hit, so in a drop with 60 crossings one hit was
worth ×10^6, and an Echo Seal under it doubled that. The scores ran far past exact integer
arithmetic.

- The knot now counts at most 3 crossings per hit (×1.95 at most).
- The drop tally stops at 1,000,000 chips and a ×1,000,000 multiplier (`TALLY_CAP`), so chips ×
  multiplier stays below 10^15 and settlement stays exact whatever a future combo does.

Over 200 bot runs, no drop reaches the ceiling and win rates are unchanged (greedy 48%, random
23%).

## 2026-12-05

### An engine of parts: 26 new parts, rarity and stamps (rules 0.12.0)

The workshop becomes deck-building, in the way Balatro builds jokers: some parts grow chips, some
grow the multiplier, a few rare ones multiply it, and the best boards combine them.

- **Rarity.** Every part is common, uncommon or rare, weighted 6 : 3 : 1 in the draft and the
  shop part. Only rare parts multiply on a hit (Fuse Peg, uncommon, burns out after three drops).
- **Chips engines:** Abacus Peg, Tally Peg, Plumb Bob, Keystone, Ballast.
- **Mult engines:** Ember Peg, Climber, Lantern, Even Peg and Odd Peg.
- **Multipliers:** Möbius Knot (once per crossing), Antipode (on the other face's half: the right
  half for cobalt, the left for vermilion), Glass Peg (shatters 1 in 6), Dusk Lamp (last drop
  only), Fuse Peg.
- **Combo parts:** Echo Chamber makes the next part on another peg score twice. Relay fires one
  peg in the next row along the disc's gravity at full strength. Tracing Peg copies the part to
  its right (through the seam at a row's end); Mirror Peg copies the part across the row, read as
  the disc's other face. Copiers and pairs are never copied, and a copy reads its source's memory
  without changing it, so a copied Sugar Peg cannot last for ever.
- **Burn-outs and sacrifices:** Sugar Peg melts 15 chips a drop and is used up at nothing.
  Crucible melts the part to its left when a round is cleared and keeps its price as chips and
  mult. Toll Peg costs chips and pays cash.
- **Rule-benders:** Two-Faced Peg pays both faces. Wormhole Pair takes a peg and its mirror and
  sends a disc out of the other socket once per disc. Quotient Peg turns a neighbouring hazard's
  loss into a gain and stops a neighbouring Rift darkening the disc. Shadow Peg gives a dark disc
  ×2, undarkened.
- Used-up parts leave the board after the drop (`DropResult.spent`) and the player is told.

**Stamps** upgrade the pegs themselves, plain or not: Foil (+30 chips), Lacquer (+0.40 mult),
Gilt (×1.25), Gold Leaf (+$1 the first time the peg is hit in a drop), Echo Seal (the peg scores
twice, part and all) and Steel (×1.2 at the end of a drop that never touches the peg). Two are on
the shop shelf each visit, after the relics and the part, and reroll with them. One per peg; a new
one replaces the old. They stay when parts come and go, and sleep under a hazard for its round. A
dark disc's stamp gains are darkened like any other gain. Saves from before stamps load with none.
Stamps are drawn last from the shop stream, so a seed's relics and part are unchanged.

Medians rose about ×1.49 with nine rows; quotas are ×1.4 (see below). The new parts were not
balanced beyond their unit tests and need playtesting.

### Nine rows (rules 0.12.0)

The starter cabinet grows from the prototype's seven rows (45 pegs, 680 tall) to nine (58 pegs,
804 tall), so the board fills a portrait phone and a rising disc has a longer climb. The two new
rows go at the bottom, so peg ids 0–44 are unchanged and saved placements keep their sockets; the
bins move down with them, keeping the same clearance. `PROTOTYPE_CABINET` stays at seven rows for
harness comparisons.

Balance (`npm run balance --seeds 200`): median opening payouts on the four centre chutes rose
from 269–317 to 364–524 (about ×1.49), contacts about ×1.35; the two edge chutes are unchanged.
Round quotas are scaled ×1.4, rounded to the nearest 50 (500, 1200, 2100, 4750, 10500, 12600,
15400, 18900, 23100, 28000), a little under the measured lift because bins and cash do not grow
with the board. Endless 1 follows at 60200.

### A Rift is a two-second spell, not a wipeout (rules 0.12.0)

A Rift used to cost three times over: the touch halved the multiplier, the disc was sent on a
forced dive, and every point it scored for the rest of the drop, bin included, went into a
separate debit tally that settlement subtracted, often leaving the drop negative. One unlucky
pull turned the player's own parts against them.

- The touch costs nothing. The dive stays.
- The negadisc is dark for **240 ticks (2 s)** counted from the crossing back in, so the distance
  to the rail never eats the timer. While dark, its gains become losses on the one live tally:
  +chips and +mult are subtracted, a multiplier above 1 divides. Losses stay losses. The tally
  floors at zero, so a Rift can cost a drop its points but never take it below zero.
- After the spell it scores normally again, including its bin.
- Grounding Strap ends the spell at the far rail (0 s). A splitter twin born dark gets the rest
  of its parent's spell.
- The separate Rift debit tally and the "After Rift −N" HUD label are gone; the live payout shows
  the loss directly. Tracks carry `negadisc` spells (`from`, `until`) for playback.

### Objects are lit, not painted

The cabinet's objects read as toys. Metals were half paint (metalness 0.72, roughness 0.55), so
the pins were evenly lit white beads; chips lit themselves with an emissive copy of their print
and had a highlight painted into the texture; shadows were tinted; a flat hemisphere fill lit
every side of everything; and the cover pane laid a 14% white veil over the board.

- **Metals are fully metallic** with tool marks as roughness maps: turned steel pins (concentric
  rings on a shallow domed head), brushed lacquered brass for blades, lips, inlays and bezels.
- **Chips** have no emissive and no painted highlight. Satin enamel under a thin lacquer, print
  embossed through a bump map, a lit ceramic nick.
- **Bin cells are coloured glass**: transmission with attenuation in the payout colour, so the
  board shows through and the tint deepens with thickness. The painted diagonal streaks are down
  to a faint reflection.
- **The case** is powder-coated (a bump grain, no added sheen) with radiused edges on the caps and
  rail housings.
- **Light**: hemisphere fill 0.7 → 0.28 with a dark ground, a sharper environment for crisper
  reflections, neutral shadows under pins and chips, the cover pane at 0.05 opacity.
- **The band** is enamel under the same light lacquer as the chips.

### Quiet chrome, struck figures

The interface had every control in an ink rim with a hard bottom edge, the display face at
800–900 on about thirty-five word labels, saturated fills in the HUD, cream gradients in dialog
heads and cards, and overshooting motion everywhere. It read as generated. A redline pass (after
the unslop method by @heydamir, CC BY 4.0) keeps the board as the one bright thing and makes the
chrome around it quiet. This supersedes the rims, hard edges and punch motion of the entry below;
its bin cells, gold total and ribbed interior stand.

- **Type.** Big Shoulders is for numbers only (round, bins, tally, quota, brass, stats), at 600.
  Every word is Archivo at 400–600: dialog titles, the Drop and Mint keys, card and item names,
  banners, the end headline. Counts and meta (stats, quota, rates, levels) are mono. Labels are
  0.75rem minimum.
- **Surfaces.** Keys, chutes, meter, switches and tabs are paper with an ink hairline at 12–22%.
  One ink key per screen is the action. Dialogs, toasts, banners and the upgrade drawer float on
  a soft neutral shadow. No gradients on cards, item details, dialog heads or toasts; no tilted
  stamps.
- **The tally** is paper cells with chips printed in cobalt and the multiplier in vermilion; only
  what the drop pays sits on gold.
- **Bins and popups** are solid colour tags with no rim, edge or text shadow. Words over the board
  are set in Archivo; figures stay struck.
- **Motion.** One curve, `cubic-bezier(0.22, 1, 0.36, 1)`. Popups and the total fade and rise; a
  bin hit or changed figure lifts 3–4px; a press scales to 0.98. The wordmark flip plays once on
  arrival instead of looping every nine seconds.
- **Copy.** No exclamations ("Negadisc", "New best drop."), "non-orientable" on a first crossing
  became "Face flipped", the copy-stamp glyph became "Copied", "Seals · 0" became "0 seals", and
  the arrow after "Enter the Mint" went. The house-claimed bin marker is a dot, not ◆. Arrows that
  mean "from → to" in upgrade text stay.

### Scoring is struck, not captioned

A hit was a 0.72rem caption, the bins were a deeper shade of their own pale tint, and a drop
ended with no verdict on the board at all. Everything that pays now uses one build — white display
figures on a solid payout colour, an ink rim and a hard bottom edge, the same build as a key.

- **Bins** are solid cobalt, vermilion and green plaques sized to the viewport, over cells carried
  most of the way to the payout colour (0.56 → 0.82) at a higher rest opacity (0.40 → 0.55), with
  a thicker strip. A landing strikes the plaque: it jumps and settles.
- **Popups** are plaques too, 1.15rem (1.75rem for bins and rail arrivals). They punch in
  oversized and settle before rising, so a hit reads as an impact.
- **The drop's total** is struck large in gold over the middle of the board when the last chip
  lands (red for a negadisc), and the camera gives a short shake. Contracts only; the Mint stays
  calm.
- **The HUD readout** is built like keys, figures up to 2.5rem, the payout cell in the same gold,
  and its bump is harder than a counter's elsewhere.
- **The interior floor and ceiling are ribbed**, the ribs running front to back so perspective fans
  them into diagonals; laid at 45° they foreshortened into hairlines the frosted glass blurred out.

### A round's chips stay in the bins

A chip used to vanish the moment the next drop launched, so the board forgot the round as it
went. Every drop in a round now leaves its chips where they landed, and they pile up in the
bins until the round ends.

- **Presentation only.** `playback.ts` keeps the landed states in a resting set and hands them
  to `discsView.sync` alongside the live drop, the same way `flights.ts` already does for the
  Mint's concurrent chips. No rule, seed or ledger is touched, and outcomes are unchanged.
- **Ids.** Each drop's discs are drawn as `drop × DROP_STRIDE + disc id`, so drops in a round
  never share a disc. Its ledger events reach the director with the same offset (twins
  included), as the Mint's lanes already did, so a band ride hides the chip in flight and
  effects find it, not a chip an earlier drop left resting. The counter restarts when the board
  is swept, which keeps the pool of chip objects bounded.
- **Swept** when the round ends, after the Round cleared banner, so the workshop and its
  placement previews start from a clear slab; also on any move between the Mint, a Contract and
  the title screen, and before each attract-mode drop behind the title menu, which no round
  end ever sweeps.

### Three faces, one job each

"A light look" below specified Archivo for labels, Big Shoulders for names and big numbers, and
monospace for keycap hints. That was never implemented: `--display` and `--mono` both aliased
`--body`, so all 26 display sites and both mono sites rendered in Alegreya Sans and the whole
interface spoke in one voice.

The three faces are now real, and the interface is **struck, not printed** — this is a Mint, and
coins are struck, so the display voice is die-stamped signage against ledger paper.

| Token       | Face                   | Job                                            |
| ----------- | ---------------------- | ---------------------------------------------- |
| `--display` | Big Shoulders Variable | Wordmark, names, big numbers, keys, bin values |
| `--body`    | Archivo Variable       | Labels and prose                               |
| `--mono`    | JetBrains Mono         | Keycap hints and machine-set data              |

- **Sizes, not weights.** Every display site was already at weight 800–900, so the condensed face
  had to grow instead: the Drop key to 1.95rem, chute keys to 1.6rem, Mint action keys to 1.4rem.
  Condensed type buys that height without costing width.
- **No synthetic italic.** Big Shoulders has no italic, and the wordmark and Enter the Mint key
  were asking for one, so the browser sheared them. Both are upright now, which suits a stamped
  face better than a slant would.
- **Tabular figures** on every counter, price and quota, so a digit rolling from 1 to 8 never
  shifts the number beside it.
- Alegreya Sans is dropped, and the shipped licences follow the fonts.

### Bins, board and rack carry their own weight

With the type system in place, three things were still under-executed.

- **Bins are struck plaques.** A bin is where a chip pays, and it read as a table header: a pale
  cell with a hairline rule and a 0.8rem label. The value is now the display face at 1.15rem, the
  tint is carried further toward the payout colour (0.36 → 0.56) at a higher rest opacity
  (0.29 → 0.40), and the colour strip is thicker. The lit and target states are clamped so the
  stronger rest value cannot push opacity past 1.
- **The board was losing to its own background.** The Möbius band behind the glass covered most
  of the play area in two saturated washes, and the brass posts sat at almost the same value on
  top of them. The glass is milkier and more frosted (transmission 0.60 → 0.52, roughness
  0.20 → 0.32), so the band stays visible as soft colour and the pegs win. The ride still clears
  the glass, as before.
- **Posts are anchored.** With the band calmed down, the posts' shadow wash could do its job:
  deeper and a little darker (0.38 → 0.52), so a brass post reads against the colour behind it
  instead of floating on it.
- **The rack shows its tier.** A tier lives in the bezel metal and the ring, and at 27px those
  were a 3px rim, so bronze, silver and gold were one pale disc. The chip is 33px, the bezel and
  ring bands are wider, and the face is smaller; counts are set in mono.
- **A primary key looks the same everywhere.** In-game action keys (Drop, Contract, Start Round)
  were ink-filled and set in the display face, but the dialog keys (Resume, New Contract,
  Continue) were ink-filled and set in the body face, so the fill and the face disagreed about
  what counted as the action. `.btn-primary` now takes the display face too: ink fill plus
  display means "this is the action", and a plain `.btn` is navigation.
- **The Mint has a primary key.** Buy chip, Merge, Upgrades and Contract were four keys of equal
  weight. The Contract is the Mint's one outward action, so it takes the ink fill that already
  means "go" on Drop and Enter the Mint.

### The case is dark, because glass needs something to read against

Every glass element added to the board — the cover, the casing round the band, the slab itself —
was invisible, and the reason was the palette, not the material. Pale enamel on a pale room
gives glass nothing to catch against: its edges and highlights are the same value as what is
behind them, so there is nothing to see. The band's cobalt and vermilion washed out for the
same reason.

The casing is a dark moulded plate now. The cover reads because its edges do: seen through its
thickness glass is green-cyan and far denser than its face, so the pane carries that colour on
its four sides and the flat front stays near-clear. Against the dark case the board is a lit
field, the steel pins carry, and the band's two colours are the strongest thing on screen —
which is right, because the face is the rules.

This is the one place the enamel-and-paper direction gives way. Everything printed — the HUD,
the workshop, the cards — is unchanged; it is the apparatus itself that is dark.

### The enclosure has a rim, and the ride is a light

The casing round the band was glass on all four sides, so it had volume but no edge — nothing
read as a border. A solid bar is now swept along each edge of the band, standing off it both
ways, in the same graphite as the board's case, so case and band are one enclosure with a rim
the whole way round. The glass between the rails stays plain.

The rails are what a ghost lights as it passes, and that light is no longer the disc's face
colour. Lerping graphite, which is already blue-grey, toward cobalt only ever made lavender.
It is a lamp instead: a white-yellow core falling off through a cooler blue at the edges of the
lit stretch, so the ride reads as something travelling round the ring rather than as the band
changing colour.

### One casing, wrapped round the whole loop

The board sat in a frame that stopped at its own edge, and the band ran through 36 separate
tunnel frames. Two unrelated objects: a slab hanging in space beside a row of loose boxes.

There is one enclosure now. A channel is swept the whole way along the band — closed behind it
and along both its edges, open on the outward face — so the band runs through a casing and the
board is the window in its front straight. The casing is glass rather than a solid shell: its
walls turn with the half-twist, so an opaque one hides the band wherever the open face points
away from the camera. The stretch a ghost is passing still takes its face colour, so the light
now travels round the ring instead of jumping between frames.

This supersedes "The tunnel frames rest just under the room" below; there are no frames left to
rest.

### The board is an instrument, and it fills the screen

The board read as an animated toy rather than as the Möbius Galton board `research/galton-board`
describes. Three causes, three fixes.

- **It was small.** `#app` capped at 560px, and the camera frames the board inside that slot, so
  on anything wider than a phone the board sat in a narrow column with dead room either side.
  The cap now grows with the viewport (to 820px, or whatever the board's own height allows).
  Portrait phones never reached the cap and are unaffected.
- **The posts were glossy.** Brass at metalness 0.9 / roughness 0.38 is near-mirror, and read as
  a lattice of marbles. It is machined now (0.72 / 0.55) — instrument hardware set into a board.
  The same recipe dresses a chip's bezel, which is struck metal for the same reason.
- **The defining marking was missing.** A Galton board is printed with the curve its rows
  predict, to read the landings against. The glass now carries it: the normal a binomial over
  this board's rows tends to, faint, against both bin rows, because a disc's face decides which
  way it falls. It is the instrument's prediction, not a forecast of payouts, and it is drawn
  smooth — interpolating the binomial coefficients directly draws a tent at seven rows.
- **The pins are steel, and brass means something is installed.** A field of identical brass
  beads read as a toy. Plain pins are nickel steel with their own material (the cap inlay and
  bin blades keep the shared brass); a peg carrying a part or a hazard is tinted back to brass
  per instance, with the corroded Rust and Leech tints mixing on top. Their heads are machined
  flat at 1.25× the cap radius, where a domed crown at 2.2× read as a marble.
- **The slab is ruled glass, not a plate.** Transmission rests at 0.30 — translucent, so the
  band sits behind the board as colour rather than flooding it — and the old dot field is now
  graph-paper ruling, fine lines with a heavier one every fifth. Both the ruling and the
  reference curve had to be drawn far heavier than they looked in the canvas: anything under
  about 4px on a 2048-tall texture minifies away to nothing on screen.

### The tunnel frames rest just under the room

The frames round the band were warm grey steel at rest, and their material is unlit, so that
colour reached the screen unchanged: a row of grey rectangles flanking the board that read as
stray geometry rather than as a tunnel. They now sit a shade under the room behind them, so at
rest the tunnel is a faint tracery. A ghost still lerps the frames it passes the whole way to
its face colour, and the quieter rest makes that arrival land harder than it did before.

### Workshop pictures show what the item does

![The phone Workshop shelf beside every part, relic and disc picture](workshop-item-art.jpg)

The enamel illustrations were decorative badges that said little about their items. Each
picture is now a small diagram drawn from the board's own pieces: cobalt and vermilion discs,
pegs with the jewel the part has on the board, slabs, rails and coins. A dotted line is a
disc's path, a solid arrow is a kick, pull or payout, and a short label carries the number
that matters (×2, +50, +0.6). Mint Peg shows coins leaving a struck peg, Chiral Bumper kicks
cobalt one way and vermilion the other, Loaded Die rolls from one pip to five, and so on.

The pictures are flat, with no gradients, rings or shadows, and stay readable from the
60 px cards down to the 20 px relic tray. Part jewels must match `render/palette.ts`, and
`app/art.test.ts` checks that they do.

### Illustrated Workshop shelves

Each part, relic and consumable has an enamel illustration and a visible shelf price. Inspecting an item opens its description and purchase button under the shelf. This keeps long effects readable on phones and leaves buying as a separate action. The same illustrations appear in the codex, the placement bar and the owned relic tray.

### Contract seals and the Mint shop (rules 0.11.0)

A clear pays one seal plus the round number, capped at ten seals per clear in both Contract and Endless. Workshop cash still pays separately. Existing brass and previously earned brass awaiting a deposit keep their value. New clears go to a separate seal wallet after the Contract save succeeds.

| Purchase           | Seal price | Mine effect                                                                                                                                                                     |
| ------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Disc stamp         | 4 / 8 / 12 | Three permanent ranks. Each adds 2 brass per chip released, including the second chip during double discs.                                                                      |
| Aurora / Porcelain | 3 / 5      | Permanent finishes, equip or switch back to tier metal for free.                                                                                                                |
| Double discs       | 2          | Two discs launch from each occupied rack slot per drop for two real hours. Away earnings use the two-disc calibration only for time within the boost and the ordinary away cap. |

### Workshop discs, pegs and relics (rules 0.10.0)

The Workshop now stocks four single-use discs. One purchase loads the lead chip of the next drop. Extra chips from a crit, Twin Hopper or Splitter Prism keep their ordinary finish. Undo refunds the purchase, and continuing a saved Contract keeps the loaded chip.

| Disc        | Price | Effect                                                                                        |
| ----------- | ----- | --------------------------------------------------------------------------------------------- |
| Carbon Copy | $3    | Stamps the first scoring peg and repeats its chips and multiplier operations on landing.      |
| Flywheel    | $3    | Spends one of three spokes on each of its first three hits for +15 chips and a sideways kick. |
| Washer      | $4    | Passes straight through the first peg and takes its contact reward.                           |
| Loaded Die  | $4    | Cycles from one through six on bounces. Landing pays 10 chips per pip, or 80 on six.          |

| Peg        | Price | Effect                                                                                 |
| ---------- | ----- | -------------------------------------------------------------------------------------- |
| Turnstile  | $5    | Alternates left and right kicks. Its arrow remembers the next direction between drops. |
| Spring Cup | $5    | Holds a chip for 0.2 seconds and launches it against gravity, once per chip per cup.   |
| Escrow Peg | $5    | Banks 15 chips each hit. The opposite face collects the pot including its own deposit. |
| Bank Shot  | $4    | Cross a rail before three further contacts to collect 50 chips.                        |

| Relic           | Price | Effect                                                                                                                        |
| --------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------- |
| Looking Glass   | $7    | The last landing lights the mirrored slab on the opposite row. Landing there next drop multiplies the net payout by 1.5 once. |
| Full House      | $7    | Landing on the fourth distinct slab in a round earns $5 and 60 chips.                                                         |
| Grounding Strap | $6    | The first disc ejected by a Rift each round loses its black finish at the far rail and earns ordinary points again.           |
| Bookends        | $7    | Ordinary discs landing on both rows in one drop add 1.00 multiplier once.                                                     |

### Rifts eject negadiscs (rules 0.9.0)

A Rift halves the multiplier on contact and sends the disc through the nearest rail.
It comes back black and plays through to a bin. Its subsequent chips and multiplier
build a separate tally that comes off the drop payout. Other discs still earn points,
splitter twins inherit their parent’s finish, and cash pays normally.

### The meter keeps only the crit notch, for now

- **No red zones.** Every round's meter, Endless included, has only the gold +1 notch, so a
  drop is never a negadisc. The rules for red zones, negadiscs and the dive stay in the code.
  They are tested with red zones switched on (`run/redZones.test.ts`), ready for when they come
  back: set the counts in `content/aim.ts`.
- **Grounding Strap is shelved.** It takes away a red zone, so it has nothing to do. The shop
  and the codex leave it out (`SHELVED_RELICS`); a save that owns one keeps it.
- **Rules 0.8.0.** The same seed now lays out its meter and stocks its shop differently.
- **A smaller Black Hole.**
  - Its spiral covers 55% of the reach of its pull, so it no longer spreads past the
    neighbouring pegs.
  - Fainter arms, a smaller accretion ring and a dimmer glow when it catches a disc.
  - A catch strikes like a plain peg (no part flare, no shake), and the fling is a small
    burst, so the throw itself is what you see.
  - Its pull is unchanged.
- **Turning a magnet on a phone.** A tap anywhere on a Vane Magnet's mark turns it, and never
  needs to be closer than 22 px to its centre. Before, the tap had to land within about 43
  units of the peg while the arrow reaches 61, so a tap on the arrow's tip dropped the disc
  instead.

### Magnets you turn, black holes, and a board that fights back

Two new parts, hazard pegs the house plants each round, and a harsher red zone on the drop
meter. Rules 0.5.0.

![Phone screens, left to right: the round banner naming the hazards the house planted; the board with a Vane Magnet's arrow and chevrons, a Black Hole's violet spiral, a Rift's ragged crimson spiral and the hatched rings of a Rust Peg and a Leech Peg; a disc whipped round the Black Hole; and a solid black negadisc diving for the rail](magnets-hazards.jpg)

- **Vane Magnet** ($5, routing). +20 chips on a touch, and a field (62 units) that pushes
  passing discs the way its arrow points. A disc that touches it leaves along the arrow. The
  arrow takes eight directions and starts facing the nearer rail. Turn it 45° clockwise by
  tapping it, while placing it, in the workshop, or on the board between drops (a `turnMagnet`
  command, so a turn is part of the run's inputs). Under a middle drop, pointing it left or
  right moves where discs leave its row by more than 30 units on average.
- **Black Hole** ($6, routing). A wide pull (90 units). A disc that reaches it is caught: it is
  whipped one and a half times round the core and flung out along its orbit, fast, on the same
  side of the board (+0.75 multiplier). Each hole slings a disc once per drop. Later touches
  give +10 chips, and a pulse gives the multiplier scaled as usual. In the middle of row 3 it
  catches 40% of drops on a fresh board and lifts the median from 228 to 320.
- **Hazard pegs.** At the start of each round the house plants hazards on empty pegs below the
  first row, from the round's own stream, and they go when the round ends. The banner names
  them, and the board marks them, so you aim around them. None in round 1, then 1, 1, 2, 2,
  and 3 in each Endless round, with at most one Rift.
  - **Rift**: pulls discs in like a Black Hole, but swallows any that reach it. The disc
    leaves the board (no bin) and the multiplier halves. Mid-board it swallows about a third of
    drops.
  - **Rust Peg**: −20 chips per touch, and a dead bounce that keeps 35% of the disc's speed.
  - **Leech Peg**: −0.30 multiplier per touch.
  - Chips and multiplier can go down now. A deduction stops at zero (the multiplier at zero
    too), and a part on a peg always wins over a hazard. Hazards are not pulsed.
- **The red zone dives.** Every drop stopped in a red zone is a solid black negadisc. It touches
  nothing on the way: it shoots straight for the nearer rail at the height between the two
  middle rows, through the twist, and comes back in flipped from the far rail. Whatever it then
  scores comes off the round score, as before. Skipping the top half, it scores less than a
  plain drop (median 143 against 228 on a fresh board), so a negadisc costs less than the full
  drop it replaced would have paid.

## 2026-12-04

### The drop meter

A Contract drop is no longer aimed by picking one of six chutes. A disc sweeps along the top of
the board on the drop meter, from the left rail to the right and back, and the player presses
Drop (or Space, or taps the board) to let it fall from where it is. The meter is printed on the
glass along the launch line, and the same meter sits in the bottom bar at thumb height.

![Phone screens, left to right: the marker on the meter's gold notch with two discs waiting and the Drop key gold, the crit drop falling with a struck peg flaring white-hot in amber, the marker in a red zone with a negadisc waiting and the Drop key dark red, and the negadisc falling with its payout shown as a deduction](drop-meter.jpg)

- **Zones.** Each drop's meter is laid out from its own stream, `(seed, 'aim', round,
dropIndex)`, before the drop: one gold crit notch (+1) and some red zones, in a random order
  with the spare room shared out between them. Red zones: one in rounds 1 and 2, two in rounds
  3 to 5, three in Endless.
- **Crit: one more disc.** Stopping on the notch adds a disc beside the first, as Twin Hopper
  does, and both score into the drop. On the Twin Hopper's last drop a crit makes three.
- **Negadisc.** Stopping in a red zone plays the drop as usual, in a blackened chip with a
  crimson ring, but its payout comes off the round score, which stops at zero. Its cash still
  pays, so the board's money is never taken back; it does not count toward the best drop.
- **What changes it.** High Tension now also runs the meter 35% faster. Three relics work on
  it: Steady Hand ($5, 30% slower), Gilded Notch ($6, the notch twice as wide) and Grounding
  Strap ($6, one fewer red zone).
- **Feel.** A sweep takes 1.5 s rail to rail. The notch is 7% of the line (about 0.1 s at
  normal speed) and each red zone 11%. Over a zone the waiting disc shows what a drop there
  would be (two discs on the notch, a negadisc in red) and the Drop key turns gold or crimson.
  A badge on the key counts the discs, because changing its label would resize the meter under
  the marker.
- **Determinism.** The stop is part of the launch command as a whole number of thousandths of
  the launch line, so a drop is still decided by its seed and its inputs. The sim now takes a
  launch point (`x`) instead of a chute; the Mint and the balance tool pass their chute's
  centre. The launch line stops 40 units inside each rail so a three-disc drop clears it, which
  puts its ends slightly further out than the old edge chutes.
- **Rules 0.4.0.** The launch point, the new relics in the shop and the faster High Tension
  change what a seed does, so the rules version moves on. Saves from 0.3.0 still load; the
  chute they kept is dropped.

### Pegs that ring when struck

A struck peg now flares and moves instead of only swelling. Its brass post brightens toward
white and its jewel whitens; a flare blooms over it, a white-hot core in a body of its colour
(deep amber for brass, a part's own colour for a part), while a wash and a ripple ring run out
across the glass under the discs; and the peg rocks in its socket away from the disc that hit
it, a fast damped swing with a buzz on top, harder for parts, the flare riding it. Points now
rise from just above the peg, so they never cover its flare. A pass through an open One-Sided
Peg flares but is not knocked. Reduced motion keeps the glow and drops the rock and the ripple.

On phones the drop is felt as well (Android browsers; iOS Safari has no vibration): a tap per
peg strike, heavier for a part and throttled so a busy drop stays a rhythm, a double pulse for
a seam crossing, a thud for a landing, a flourish for a crit and a long buzz for a negadisc. It
is on by default and has its own switch in Settings. Mint and demo drops never vibrate.

### Workshop cards turn over

Workshop cards are two-sided, like playing cards. The front shows only the part or relic: its
emblem and name. Pressing it turns the card over to what it does and a Take or Buy button with
the price; pressing the back turns it face up again. Taking or buying is now that button, not a
press anywhere on the card, so reading a card never spends anything. Any number of cards can be
turned over at once, and they stay that way through a purchase or an undo; a reroll lays the
new stock face up. A card the player cannot take right now is dimmed on its front, and its back
says why ("Need $2", "Taken"). With reduced motion the card changes sides without turning.

### Parts that care which way a disc faces

A disc that has been round the band an odd number of times shows its other face, and that is
the twist's whole consequence on the board. Gravity and plain pegs already read the face, and
so do the Mint Peg, Furnace, Parity Amplifier and Stitch Pair. Until now, though, no part sent
a disc somewhere different, or let it through, because of the face it showed. Two new parts do,
so a player plans for a disc to arrive flipped or unflipped.

![Phone screens, left to right: the workshop offering a Chiral Bumper and a One-Sided Peg, placing a Chiral Bumper with its split jewel previewed on a socket, a board with Chiral Bumpers and One-Sided Pegs installed, and a cobalt disc passing straight through a One-Sided Peg](orientation-parts.jpg)

| Part          | Price | Effect                                                                                                           |
| ------------- | ----- | ---------------------------------------------------------------------------------------------------------------- |
| Chiral Bumper | 5     | +25 chips and a sideways kick on direct contact: cobalt goes left, vermilion goes right                          |
| One-Sided Peg | 5     | Cobalt discs pass straight through for +40 chips, once per pass; vermilion discs bounce off for +0.60 multiplier |

- **Chiral Bumper.** The same bumper sends a disc the other way once it has turned over. Like
  the Seam Magnet, the disc leaves with a little speed against its own gravity. Its jewel is
  split, cobalt on the left and vermilion on the right: the side it sends each face. On the left
  half of the board it pumps cobalt discs into the left rail, so they come back vermilion on
  the right, and it sends vermilion discs back toward the middle. On the right half it does the
  mirror image. It counts as a routing part and as physical routing for the draft guarantees.
- **One-Sided Peg.** It has no brass post, only a vermilion ring: it is solid for vermilion
  discs only. A cobalt disc keeps its path through it, so the peg opens a lane for unflipped
  discs and catches flipped ones as they rise. A pass is a contact for relics and the contact
  cap, and the ledger marks it (`passed`). It shows as a ring of the disc's colour and a soft
  brush sound, with no strike or shake. When a neighbour pulses it, it gives the multiplier.
- **Value.** Each part was tested on the same sockets of the starting board, 3,000 drops each,
  every chute. Median payouts (the mean is dominated by rare big drops):

  | Sockets                 | None | Mint Peg | Brass Bumper | Seam Magnet | Chiral Bumper | One-Sided Peg |
  | ----------------------- | ---- | -------- | ------------ | ----------- | ------------- | ------------- |
  | Three mid-board pegs    | 254  | 304      | 336          | 375         | 309           | 288           |
  | Three pegs by the rails | 254  | 263      | 256          | 268         | 268           | 290           |

  By the rails, One-Sided Pegs also raise the share of drops that cross from 64% to 69%,
  because cobalt discs slip past the outer pegs to the rail. A first version without a pass
  bonus paid less than an empty peg, so the pass now scores.

- **Rules 0.3.0.** Two more parts in the pool change which parts a seed's workshops offer, so
  the rules version moves on. Saves made under 0.2.0 still load.

From the same brainstorm, left out for now:

- **Parity scoring** (bonuses after an odd number of crossings) is already the Parity
  Amplifier, the Stitch Pair, Pocket Magnet and the plain pegs.
- **A "full loop" set piece** is the seam ride: slow motion, the ghost riding the band, both
  rails flashing.
- **Orientation arrows etched on the glass** would add a third thing to read. The split jewel
  and the ring carry the handedness on the part itself.
- **Relics that switch the flip off or halve it** ("Handedness Lock", "Double Cover") remove
  the game's one rule for a whole run. They may suit a single round's rule later.
- **A flip that spreads to resting chips** needs chips that rest on the board, which a drop does
  not have.

### Brass while away, and a light look

![Phone screens, left to right: the light title screen, the While you were away screen crediting 216,720 brass for three hours away, the Mint after collecting, and the workshop with its part and relic cards](light-look.jpg)

**Brass while away.** The Mint keeps earning while it is closed, and while a Contract or the
title screen is up. On return a "While you were away" screen shows how long the player was gone
and what the Mint made; closing it, by Collect or any other way, banks the brass, and any
level-up is announced after.

- **Pace.** Away brass is 50% of what the hopper would have made on screen with the same rack,
  chute, hopper level, Polish and level bonus. It counts like any other brass toward lifetime
  and levels.
- **Cap.** An absence counts for at most 2 h. **Night shift** adds an hour per level, up to 8 h:

  | Purchase                | First price | Each time | Limit    | Opens at |
  | ----------------------- | ----------- | --------- | -------- | -------- |
  | Night shift (+1 h away) | 1,500       | ×3        | 6 levels | level 3  |

- **Nothing for short gaps.** Under a minute away pays nothing and shows no screen, and so do
  the first visit and a clock that went backwards: the count starts again from then.
- **Measured, not guessed.** The on-screen rate comes from 400 drops down the current chute on a
  calibration seed stream that no real drop uses: their mean brass and mean flight time. The
  hopper drops a chip every interval unless too few are back from their flights, with at most
  eight in the air. Payouts are heavy-tailed (rare drops carry much of the mean), so no drop is
  left out. Against a simulated hopper over the same time, the estimate lands between about
  half and 1.3 times what the hopper made, and slightly low on average. It takes about 80 ms, once per return.
- **When the clock runs.** While the Mint is open it notes the time every 10 s, and again when
  the tab is hidden or closed or the player leaves for a Contract or the title screen. A crash
  costs at most 10 s of the count.
- **Contracts are untouched.** Away brass is Mint-only, and drop outcomes do not change.

**A light look.** This replaces the near-black interface of "A glass board and a new look" and
the dark room of "The band behind the board". The first pass still read as generic: neon on
black, mono uppercase labels, a numbered menu, striped banners.

- **Enamel and paper.** Warm off-white cards on a paper ground, ink text, 2 px ink outlines,
  and keys with a solid ink bottom edge that presses down. Colour still means one thing each:
  cobalt and vermilion for the faces, green for money and go, brass for brass and relics, amber
  for a taken socket.
- **Type.** Labels are Archivo in sentence case; names and big numbers stay in Big Shoulders;
  monospace only for keycap hints. No gradients, glows or striped edges. Banners are stamped
  cards, set slightly askew for a cleared round, a win and a loss.
- **Title screen.** One large Enter the Mint key with the Mint level and bank, and three plain
  keys under it: How to play, Settings, Records.
- **The cabinet in a lit room.** A paper backdrop and warm light. The glass is milky at rest,
  so the band reads as soft colour behind it, and turns clear while a ghost rides the band.
  Etching is ink rather than light. Chips, the ghost and lit posts cast soft ink shadows instead
  of pools of light; trails are chalk-tinted; a post's halo shrinks as it cools. There is no
  bloom and no additive blending (light added to a light ground vanishes); screen flashes
  multiply.

Still to come, in order: stamping a Contract's board into the Mint; turning the band (a reset
for Twist tokens, around level 12–15); a Seam storm event and a daily Contract.

### PLONK, and the Mint as home

The game is called **PLONK**. The repository and the GitHub Pages address keep their old name,
and saves made under the old name still load. "Möbius" stays as the name of the geometry and of
the top chip tier.

The game now opens on a title screen, and entering goes to **the Mint**, an idle and merge home
screen built on the same board. Contracts (the five-round score attack) start from the Mint and
return to it. This replaces GDD §7's Night Mint (blueprints archived after a Contract, brass
accruing overnight) as the place where idle progress lives; stamping a Contract's board into the
Mint brings that idea back in a later step.

![Phone screens, left to right: the PLONK title screen, the Mint with a chip being dragged onto another of its tier, the upgrades drawer, and a late Mint with all nine tiers in the rack and gem chips on the board](mint.jpg)

- **The hopper.** Chips wait in a rack under the board and drop on their own, one every 2.4 s
  at first, down the chute the player picks. Every drop is a real single-chip drop on the Mint's
  board, simulated from the Mint's own seed stream (`(mintSeed, 'mint', drop number)`), so the
  rules, the seam and the bins are the Contract's. A chip in the air comes back to its slot
  when it lands, and the hopper skips it until then. A tap on the board, Space or the Drop key
  releases the next chip at once. At most eight chips fly at a time.
- **Brass.** A drop pays its payout × the chip's tier value ÷ 100, doubled if the chip
  physically crossed the seam, plus Polish and level bonuses (rounded half up, at least 1). Like
  a Contract drop, it is banked and saved the moment the chip leaves the hopper; the bank on
  screen counts it when the chip lands, with a popup at the bin.
- **Tiers.** Bronze → Silver → Gold → Sapphire → Ruby → Amethyst → Emerald → Diamond →
  Möbius. Two chips of a tier merge into one of the next, worth three times as much: drag one
  onto the other, tap one then the other, or press Merge for the lowest pair. Gold is open from
  the start; each tier after it opens at a Mint level (3, 5, 7, …, 13). A chip's faces stay
  cobalt and vermilion; its tier shows in the bezel metal and the ring inlaid in each face, and
  gem tiers glow.
- **What brass buys**, all for the Mint only:

  | Purchase                       | First price | Each time | Limit     | Opens at |
  | ------------------------------ | ----------- | --------- | --------- | -------- |
  | Bronze chip                    | 50          | ×1.2      | rack room | level 1  |
  | Rack slot (6 to start)         | 500         | ×2.5      | 12 slots  | level 1  |
  | Hopper (−12% between chips)    | 200         | ×2.2      | 10 levels | level 2  |
  | Polish (+20% brass every drop) | 1,000       | ×2.6      | 20 levels | level 4  |

- **Levels.** Lifetime brass sets the Mint level (thresholds from 150 to 1.5 billion over 15
  levels). Each level adds 10% to every drop and opens something: a tier, the hopper, Polish.
- **Fair to Contracts.** Nothing bought in the Mint reaches a Contract. Every Contract starts
  from the same board with the same cash, so records and seeded runs stay comparable.
- **Pacing.** A simulated player who merges and buys at once reaches level 5 in about 3
  minutes, level 8 in about 10, level 10 in about 35 and level 12 in about 3 hours. Real players
  will be slower; the numbers live in `core/content/mint.ts`.
- **Effects.** With several chips in the air the board stays calm: crossings flash both rails
  without the band ride or slow motion, and per-peg score popups give way to one brass popup
  per landing.
- **No ads** for now. GDD §9's rewarded Mint claim is on hold.

Brass earned while away and the return screen came next (above).

### A glass board and a new look

The first pass looked generic: an opaque cream board hid the band except during a crossing, the
discs were plain coins, and the HUD was a stack of translucent gradient boxes in a default
serif. This pass changes the art direction in GDD §8 where the two disagree.

![Phone screens, left to right: the title screen over the demo board, a chip mid-drop with the two-toned band behind the glass, the Round cleared stamp, and the workshop with paper part cards and dark relic cards](visual-overhaul.jpg)

- **The board is glass.** A clear slab, so the half-twist is always visible behind the pegs,
  not only while a disc rides it. Markings (socket rings, chute marks, the seam lanes with
  chevrons pointing out through the rails) are etched into it as faint light. Brass posts run
  through the glass.
- **The band is two-toned.** Cobalt on one side, vermilion on the other. Through the glass the
  back straight shows one colour on the left and the other on the right, meeting at the twist,
  which is the board's rule drawn at full size. A tunnel of frames twists with it, and the
  frames light up in the ghost's colour as it passes. Both edges carry a line of light; with
  the board's caps they are the strip's single edge.
- **Chips, not coins.** Each face is printed enamel with twelve edge inserts, a brass ring and
  the face's mark (one dot, two bars) behind a brass bezel. The edge is cobalt on the front half
  and vermilion on the back, so a chip seen edge-on, mid-flip, shows both faces. A chip throws a
  pool of light in the colour of the face showing onto the glass under it, and leaves a light
  trail. Chips are drawn slightly larger than their collision radius and post caps slightly
  smaller, so contacts still look exact.
- **Crossings light the room behind the band.** The glow sits behind the band, in the colour
  of the face that left, so the band stands out against it. The ghost's silhouette is thrown
  onto the glass as light rather than as a shadow.
- **Interface** (since replaced by the light look above). Flat solid panels on near-black with hairline rules, no gradients or blur.
  Names and big numbers are in a condensed display face (Big Shoulders Display), reading text
  in Archivo, counters and labels in IBM Plex Mono. Colour carries meaning only: cobalt chips,
  vermilion multiplier, mint money and go, brass relics, paper white for the action. The HUD
  leads with a round plate (R1 of 5), shows drops as pips and the quota as a segmented meter,
  and the drop readout is three labelled cells. Drop is a paper key with its keyboard hint.
  Parts are paper catalogue cards and relics dark cards edged in brass. The title screen sets
  the name large and lists the choices with numbers. Banners are solid ribbons with striped
  edges.

### The game around the board

The Contract now runs from a title screen through five rounds and the workshop to a win, a
loss or Endless. Where GDD §3–5 left details open:

![Phone screens, left to right: the title screen over the demo board, the workshop, placing a part with teal rings on open sockets and amber rings on occupied ones, and the Contract complete screen](game-loop.jpg)

- **Workshop.** The draft offers three parts and one is free. The shop holds two relics and
  one part. A shop part is paid for when it is placed, so backing out of a placement costs
  nothing. Placing on an occupied peg asks first and the old part is gone, with no refund. A
  Stitch Pair takes both outer pegs of a row; replacing either end removes the pair.
- **Undo.** Every purchase and placement can be undone until the player rerolls or starts the
  round. A reroll shows new stock, so it locks in what came before. (GDD §3 says undo lasts
  until the next paid drop; leaving the workshop is that point.)
- **Endless.** After round five the player can continue. The clear pay for round five is paid
  on continuing. Endless quotas are the previous quota × 2.15, rounded to the nearest 50, and
  carry no round rule.
- **Saves.** A drop is committed and saved when it is launched, before it plays. Quitting
  mid-drop cannot undo it. A lost Contract deletes its save. A won one keeps it, so Endless
  stays open from the menu. Records (best drop, furthest round, best total, wins, crossings)
  are kept on the device.
- **Title screen.** The board behind the menu plays demo drops on random seeds that no
  Contract uses, with no sound, on a showcase board with a Stitch Pair, magnets and a prism.
- **Comfort.** Motion follows the system setting unless the player picks Full or Reduced.
  Screen flashes and score popups can be turned off, and drops play at 1× or 2×.

### The band behind the board

The cabinet now sits in a dark room (lit since; see "A light look" above) and the rest of the Möbius strip is built in 3D: the board
is the front of a loop, and a band leaves each rail, curls behind the board and carries the
half-twist across the back. With the board's top and bottom trim, the band's brass edges close
into a single edge. GDD §8's art direction still holds for the cabinet itself (pale enamel,
machined brass, cobalt with one dot, vermilion with two bars, a bright nick on the rim, rails
flashing as a pair). The dark surround and the band are additions.

![A seam crossing, left to right: the left rail flashes as the disc leaves; the board turns translucent and the ghost's shadow crosses it; the ghost reaches the right loop; the disc re-enters vermilion on the right](seam-crossing.jpg)

A physical crossing is staged as a ride:

- The exit rail flashes in the old face colour and playback drops to 3% speed.
- The board turns translucent and lit from behind. A ghost of the disc rides the band round the
  back. It keeps its height round the loops and crosses the band's axis mid-twist, so it comes
  back at the height it left at. The twist turns it over.
- A lamp behind the band casts the ghost's silhouette onto the board. The silhouette narrows to a
  line as the coin passes edge-on through the twist.
- The entry rail flashes in the new face colour and the disc reappears there.
- A disc's first crossing in a drop rides for 0.95 s; later ones ride for 0.5 s. With reduced
  motion there is no ride: both rails flash and the disc carries on.

Slow motion is a playback speed, so none of this changes an outcome.

### Free-to-play

The business model follows GDD §9–10: free entry, a rewarded ad at the Night Mint, direct
cosmetic purchases. The Night Mint (GDD §7) is in scope as Milestone 2; ads and purchases
arrive with the commercial soft launch (Milestone 4). A full Contract still plays through
without a commercial interruption.

### Flipped discs fall upward

Gravity follows the visible face: cobalt discs fall, vermilion discs rise. This replaces GDD §4's
"keep gravity pointing down so a player can plan the catch".

![An edge drop: the cobalt disc crosses the left rail, re-enters on the right as vermilion and floats up into the top-left bin](flipped-disc-rises.png)

- Rising discs land in a new top row of bins: the bottom row mirrored left to right (×1.5, +40,
  ×2.0, +$3, +40, ×1.5). The centre-bin crossing bonus applies in both rows.
- A disc's landing row always matches its face. Pocket Magnet ("+2 cash for each disc that lands
  vermilion side up") therefore pays for every top-row landing.
- An Inverter Gate now sends a disc back up. A Splitter twin heads the opposite way from its
  parent.
- "Upward" for Brass Bumper, Seam Magnet, twins and stall nudges means against the disc's own
  gravity.

Opening drops on a fresh board (`npm run balance`, 1,000 seeds per chute). The last column is
the same simulation with gravity always down, which matches the prototype:

| Chute | ≥1 crossing | Lands in top row | Median payout | Median, gravity always down |
| ----- | ----------- | ---------------- | ------------- | --------------------------- |
| 1     | 100.0%      | 82.5%            | 98            | 679                         |
| 2     | 52.5%       | 31.7%            | 272.5         | 274                         |
| 3     | 41.0%       | 21.8%            | 283           | 256                         |
| 4     | 38.0%       | 22.3%            | 299           | 265                         |
| 5     | 52.2%       | 30.2%            | 352.5         | 295                         |
| 6     | 100.0%      | 81.9%            | 98            | 725                         |

Edge chutes go from the strongest opening to the weakest: they cross almost at once and float
back into the top row after a handful of contacts. The middle chutes gain, because rising discs
pass back through the pegs. Consequences to follow up:

- The GDD §3 lesson (an edge drop that clears the first quota) no longer works as written; the
  teaching drop needs a different route.
- The GDD §5 Round 1 note ("the first edge drop should make the seam unmistakable") still holds
  visually, but the payout no longer rewards it.

### Pulsed Parity Amplifier gives base points

A pulsed Parity Amplifier gives +10 chips, scaled by pulse strength, and never multiplies. This
settles the gap in GDD §6 ("a pulsed part awards base points only"). A pulsed Stitch socket gives
nothing.

### Combo callouts print in a lane above the board

A chain of special pegs, worse with several PLONKS in play, stacked name placards over the pegs
and buried the board. Named callouts (a special peg's placard and its combo depth, Echo, Warp,
Split, Bank Shot, Face flip, a Savant's line, the meter's Crit or Nega verdict) now print in a
strip under the drop track, between it and the board. It holds two tags; a newer one pushes the
oldest out, and the same callout again (a chain on one part) bumps its own tag instead of adding
another. Each tag leaves after 1.4 s. The peg still gets its rings, sparks and hit-stop, so the
board shows where; the lane says what. Score figures and the Mint's brass stay on the board, and
when the run HUD is not on screen (the Mint) every callout stays on the board as before.

Once a PLONK leaves the drop track its chip drops out of the track, instead of standing still at
the launch point for the whole drop. Screenshot: `docs/screenshots/23-combo-lane.png`.

Each lane tag is a printed ribbon with notched ends: a lozenge and top and bottom rules in what
fired (the part's own colour for a special peg, blue for seam words, gold for Crit, red for
Nega), the name in small capitals on paper, and an ink badge for the count ("Combo ×3", "×2")
that punches when a chain bumps it. A sheen crosses the ribbon as it lands. Screenshot:
`docs/screenshots/24-combo-ribbons.png`.

### Peg hits blow wisps of air, not round flecks

Every burst from the particle system (peg hits, special strikes, launches, rings, streaks) now
draws curls of moving air instead of solid round flecks. Each wisp is a comma-shaped tendril
pointed along its heading, with a thinner strand peeling off it, a pale core and a soft darker
shade so it reads on the lit glass. In motion each one curls (its velocity turns at a random
rate, either way), drifts upward a little, gathers quickly, then spreads and thins out. The
harmonic ripple's two closed rings are now two open gusts half a turn apart that unwind outward
and fade at both ends. The ambient motes keep the old round sprite. Same draw calls as before;
the update loop allocates nothing. Screenshot: `docs/screenshots/26-wisp-hits.png`.

### A PLONK falls in from the drop track

A Contract drop used to appear just under the top bins and plunge a few units to the launch line,
so a player barely saw it fall. Now a top-launched PLONK starts just under the drop track (or
under the Skip bar and equation on a phone) and falls past the gallery and the top bins to the
launch line before the drop's tick 0. The distance is measured on screen at each launch, capped
at 420 cabinet units; the time is three quarters of free fall over that distance (about half a
second on a phone), scaled by the speed setting. The curve starts at rest and arrives at the
plunge's own speed, so there is no jolt at the slit, and the slit flashes as it arrives.

Presentation only: the simulation still starts at its launch point at tick 0, ledger events wait
for the fall (only when the drop has a top launch: an Antipode Launcher or even Pendulum drop that
launches only from the bottom starts at once), Skip ends it at once, and reduced motion turns it off. The Mint's chutes, practice
shots and the Field Guide's demos keep their old entry. Over the gallery the PLONK is drawn in
front of the 3D glass; the empty card slots are page elements over the board, so it shows through
them, faintly dimmed. Screenshot: `docs/screenshots/25-drop-from-track.png` (slowed).

### Peg icons are pictograms, two-tone

The cap icons were thin white line marks, and whole families looked alike: arrows (Chiral
Bumper, Turnstile, Climber, Mirror, Tracing, One-Sided, Vane), rings (Wormhole, Shadow,
Ouroboros, Inverter, Antipode), diamonds (Lantern, Glass) and chevrons (Brass Bumper, Bellows).
Every part and hazard is now a real object where one fits (a ladder, a hand mirror, a padlock,
a die, a bomb, a hand bellows, an eclipse, a camera shutter, a balance), so no two share a
silhouette. Each also carries an accent ink for what it does: green cash, gold banks and brass,
red mult, blue PLONKS, the two face colours where a part cares about the face, teal for kicks
and warps, violet for copies and echoes, orange for heat, and red with dark cut-outs for
hazards. The dark backing under each icon is a little stronger so the accents hold on any
jewel. Same 8×8 atlas and one draw call. Sheet: `docs/screenshots/27-peg-icons.png`.

### Special pegs wear a braided frame

Plain pegs are gold rings, and every special peg's frame was gold too, so a built board read as
a field of gold rings and the special pegs blended into the plain ones. The frames keep their
shapes, which still sort the pegs by family (hexagon: money; diamond: mult and topology; portal:
warps; round: the rest), but are about a third slimmer and are now a twisted cord of gold,
silver and white strands in turn, with a dark lay line between them and a dark setting either side. The cord is
drawn in the frame's shader from its local position, so it adds no geometry and no draw calls;
it is a little less of a mirror than plain brass and carries a touch of its own colour as light,
so gold and silver keep their hue on a dim stretch of the board; the white strand glows more,
so it reads as white rather than pale steel. Hazards keep their iron star. On the phone layout the peg faces are
widened 1.38× in place; the frame's shader divides that scale back out of its local position, so
the band keeps its twist there instead of clamping to the outer wall.
Screenshots: `docs/screenshots/28-braided-frames.png` (before and after),
`docs/screenshots/28-braided-frames-zoom.png`.

### Victory is a page of the book

The Contract victory dialog kept the old dark rail-lit panel from before the book pages, layered
under the paper tokens, so it showed dark ink on a dark panel: an unreadable title, grey stat
tiles and dim figures. It now prints like every other dialog: the paper leaf, the headpiece and
a large centred "Victory." The total score is a black plate with brass numerals inside a double
rule; best drop is a wide ledger row in brass ink (it is a score); the other figures are ruled
ledger rows with small-caps labels, cash earned in the cash green. Continue to Endless is the
black primary button, New Game and Mint are paper buttons ruled in ink. The Run over dialog was
already on paper and is unchanged. Screenshot: `docs/screenshots/29-victory-page.png`.

### Four relics that change the board

Most relics were small flat bonuses that never grew and never showed on the board, so beside
the Savants they felt like rounding errors. Four new relics either change the physics you can
see or grow over the run. Rules 0.53.0 (the shop's relic pool grows, so shops differ by seed;
drop payouts for the same loadout are unchanged).

- **Heavy Coin** (uncommon, $6): PLONKS are 20% wider (30% at max rank), in the simulation and
  on screen. They strike more pegs and slip through fewer gaps. `discRadiusMilli` in
  `content/upgrades.ts` is the one rule both the simulation and the renderer read.
- **Lodestone** (rare, $7): every special peg pulls a passing PLONK toward it, 900 units/s² at
  the peg falling linearly to nothing at 70 units (105 at max rank). Only pegs whose part is
  still standing pull (a shattered Glass Peg stops).
- **Return Trip** (rare, $7): a PLONK that lands after exactly two rail crossings and on the
  face it was launched on gets ×1.5 mult. Two crossings is the shortest closed loop on the
  band (the flip is an involution), and the face check keeps it honest when an Inverter Gate
  also flipped it. At max rank any even, non-zero number of crossings pays.
- **Tally Stick** (epic, $8): every rail crossing carves a notch, kept in board memory between
  drops and rounds. The first landing of each drop pays +0.05 mult per notch (+0.08 at max
  rank). A drop with no crossing breaks the stick back to zero, so it rewards an unbroken
  streak.

## The drop track holds still

On a phone the live PLONKS × Mult = Payout row sits between the stats and the drop track. It used
to be removed while aiming, with the space reserved as padding under the HUD so the board stayed
put. That kept the board still but moved the track: about 49px down when a drop started and back
up when it ended. A Skip, or a quick next Drop, landed where the bar had been and did nothing.

The row now stays in place while aiming, invisible, so the track never moves; the board keeps
its position because the padding that used to reserve the row is gone. The track also gets an
invisible touch pad inside its button, about 11px above and 13px below the drawn bar, so a tap
just off the thin track still drops (screenshot: `30-drop-track-holds-still.png`).

## A crit is timed from touch-down

A tap on the drop track, or on the board, launches on release (the browser's click), which on a
phone comes 80–150 ms after the finger lands. The meter kept sweeping in between, and the drop used
the marker's position at release. At normal speed that is 50–100 thousandths of the line, more
than the 70-wide crit notch, and High Tension and the Tyrant sweep faster still. So a tap that
landed on the notch often missed it.

The game now notes the meter's clock when a finger or button goes down (plus the time since the
last frame drew the marker, at most 100 ms) and launches from there. The record belongs to that
drop only, and a key press or a cancelled touch clears it, so Space still launches from the
marker as drawn. Outcomes for a given stop are unchanged; only which stop a tap produces moved.

## Contract difficulty and Hard Closing (rules 0.56.0)

Rounds 4 and 5 accounted for 78 of the 107 losses in 256 starter runs with a bot prioritising
Savants. Their base quotas move from 4,750 to 4,200 and from 10,500 to 9,000. All other base
quotas, stage shares and Mint factors stay the same.

Escher shares one return across the whole drop. A returning chip keeps its spent Magritte split.
When parts crowd out the house, the boss can act on direct catcher landings. Without a Toll,
Customs halves Mult in the outside columns. Without any hazards, Double Drain takes 20% of
Mult per landing. On a fully installed board, Dull Steel halves the bonus above ×1 on multiplier
slabs and the additive bonus for repeat visits. These effects leave parts installed.

Standard and existing Contracts keep score-only goals. Hard Closing adds one objective in the
last stage of Round 10. Meet the score quota and land in five different physical columns, from
either end, across the available drops. Count every actual landing, including a chip that Escher
returns. Splash and copied rewards do not count. The lights are separate from Full House.
Galton still pays on the last drop or when the drop would clear both requirements without him.
The objective ends before Endless.

In the same 256 seeds (30001–30256), the legendary-first bot swept Round 10 in three drops
113 times before the changes, 110 on Standard and 19 on Hard Closing. On a synthetic mixed
board with all 72 sockets occupied at base rank, Galton and Escher swept 253 times on Standard
and four times on Hard Closing. The pair still won 251 Hard Closings. This objective mainly
changes pacing for very strong builds.

## Each round opens on a Prop. I plate

Rounds 2 and 3 of a level opened with only a status line. Now "Next round" on the
completed page turns the same projected leaf into the next round's plate, so the camera stays
on the page. The plate builds Euclid's Book I, Prop. I across the level in Byrne's inks:
Round 1 is the circle on A (red), Round 2 adds the circle on B (blue), and Round 3 joins the
equilateral triangle (yellow). Earlier steps print already inked, and only the new step draws.
The only text is what must be hit: the target and the drops, plus Hard Closing's columns on
its last round, which replaces the old toast. The leaf is at 0.78 opacity so the board shows
through. A tap opens the round, or it opens by itself after 2.6 s. Reduced motion prints the
figure finished. Round 1 gets its plate too, on its own leaf once the level banner clears (only
at the start of a level, and not while the Field Guide or another dialog is open). Outcomes are
unchanged.
