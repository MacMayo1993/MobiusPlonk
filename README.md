![PLÖNK — Earlier title screen featuring the floating Möbius cabinet, full 6-card relic gallery (Salvador Dalí, Bookends, Ghost Reel, Steady Hand, Klein Loop, Full House), PLÖNK wordmark, and orbiting Play button.](docs/screenshots/01-title-screen.png)

# PLÖNK

**Blue falls. Red rises.** Send a PLONK off either side of the glass and the Möbius band brings it back on the opposite rail, flipped and heading for the other row of catchers.

[Play PLÖNK in your browser](https://macmayo1993.github.io/MobiusPlonk/) · [Browse all 103 cards](docs/card-index.md) · [Architecture](docs/architecture.md) · [Design Log](docs/design-log.md)

---

## Table of Contents

1. [Core Physics: The Möbius Band & Polarity](#1-core-physics-the-möbius-band--polarity)
2. [The Drop Bar: Crit Torus & Non-Orientable Dead Zones](#2-the-drop-bar-crit-torus--non-orientable-dead-zones)
3. [PLÖNK RUN: 10-Round Contracts, Bosses, Hazards & Receipts](#3-plönk-run-10-round-contracts-bosses-hazards--receipts)
4. [The Workshop: 51 Peg Parts, Stacking Pegs, PLONKS, Motifs & PLONK Upgrades](#4-the-workshop-51-peg-parts-stacking-pegs-plonks-motifs--plonk-upgrades)
5. [The Gallery Vitrine: 29 Relics & 8 Legendary Savants](#5-the-gallery-vitrine-29-relics--8-legendary-savants)
6. [Card Index & Unlock Progression](#6-card-index--unlock-progression)
7. [The Mint: Idle PLONK-Dropper & Merging](#7-the-mint-idle-plonk-dropper--merging)
8. [Avante Carde Shoppe (Meta-Progression)](#8-avante-carde-shoppe-meta-progression)
9. [Controls & Local Development](#9-controls--local-development)

---

## 1. Core Physics: The Möbius Band & Polarity

PLÖNK uses a flat peg simulation and gives each disc an orientation. On the starter cabinet an ordinary rail exit preserves height, swaps sides, and flips the disc. With no other flips between crossings, one trip reverses its face and two restore it. The visible Möbius band illustrates this rule. The face determines both gravity and what a plain peg scores.

- **Two faces, two gravities:** Every PLONK has a **blue** face (falls downward toward the bottom catchers) and a **red** face (rises upward toward the top catchers).
- **Rail crossings:** Exiting through the left or right brass rail sends the PLONK riding around the twisted crystal Möbius band behind the glass. It re-enters on the opposite rail **flipped**, reversing its gravity and firing crossing bonuses.
- **Scoring (`PLONKS × Mult = Total`):**
  - **Blue hits** on plain steel pegs add **PLONKS**.
  - **Red hits** on plain steel pegs add **Multiplier**.
  - **Catcher bins** along both the top and bottom rows (`×4.0`, `+40`, `×2.0`, `$3`, `+40`, `×1.5`) settle the drop. Centre bins pay an extra crossing bonus to PLONKS that physically crossed a rail.
- **Visual feedback:** Every peg strike emits a tight **braided sine-cosine harmonic ripple** with an orbiting spark orb in the continuous color of what was hit (Blue/Red on plain steel, or the part's own jewel color on special pegs). Large tallies automatically switch to crisp Swiss horological scientific notation (`1,000+` PLONKS, `100+` mult, `10,000+` totals).

![Contract Mid-Drop Action — a blue PLONK bouncing through the Galton pegboard, triggering braided harmonic peg ripples, +8 popups, and live top HUD scoring.](docs/screenshots/07-contract-mid-drop.png)

---

## 2. The Drop Bar: Crit Torus & Non-Orientable Dead Zones

In **PLÖNK RUN**, your aiming reticle sweeps smoothly across a rail-to-rail drop bar aligned directly above the cabinet and its curved glass side tunnels:

- **Safe interior (`7.5%–92.5%`):** Spans rail-to-rail over the Galton pegboard. Stop anywhere inside to launch a normal PLONK straight down the guide beam.
- **Gold Crit Torus:** Stopping inside the glowing gold torus notch launches an **extra PLONK** side-by-side (`+1` PLONK) and fires the dual sine-cosine particle-collider pulse across the bar.
- **Pitch-Black Non-Orientable Dead Zones (`0%–7.5%` and `92.5%–100%`):** Active on **every round**, sitting flush at both ends of the bar directly over the left and right curved Möbius side tunnels. Dropping in a dead zone launches an automatic **Nega-PLONK** — the dark obsidian PLONK drops slowly from the top, gets sucked inward into the side Möbius tunnel, flips through the twist, and **subtracts** its payout from your round score (never below zero). Risky on its own, but intentionally exploitable with nega-PLONK synergies like **Debt Collector** and **Shadow Peg**.

![Contract Aiming & Drop Bar — rail-to-rail drop meter with glowing gold Crit torus, pitch-black Non-Orientable Dead Zones over the curved side tunnels, and live quota HUD.](docs/screenshots/06-contract-drop-bar.png)

---

## 3. PLÖNK RUN: 10-Round Contracts, Bosses, Hazards & Receipts

Each Contract is a 10-round escalating score challenge, followed by **Endless** mode once Round 10 is cleared.

### Three-Stage Rounds

Every round is divided into three stages; your score resets to `0` at the start of each stage:

| Stage   | Target Quota  | Drops |
| ------- | ------------- | ----: |
| Preview | 25% of round  |     2 |
| Gala    | 60% of round  |     3 |
| Closing | 100% of round |     4 |

- **Mint pressure:** Each starting peg socket unlocked above the starter board raises targets by `+15%` (capped at `4×`).
- **Clear payout:** Clearing Closing awards **Seals** for the Mint, pays `$4 + $1` per unused drop, and opens the **Workshop**.

### Bosses, Round Rules & Hazards

- **Round Rules & Bosses:** Special rules (such as _High Tension_ faster meter sweeps or _Auditor_ requiring a rail crossing) spice up mid-run rounds, with dedicated **Bosses** on Rounds 5 and 10 (e.g., _The Pendulum_ leaning PLONKS left then right, _The Tyrant_ speeding up the meter).
- **Hazards:** Starting in Round 2, hazards (**Rust**, **Leech**, and **Rift**) appear on empty pegs below the first row and clear when the round ends. From Round 6 onward, Rust and Leech drain a growing share of your drop's PLONKS or multiplier, while a **Rift** corrupts a PLONK into a temporary dark Nega-PLONK that dives through the twist.

### Drop Receipt & Contribution Breakdown

After any drop, open the **Receipt** button below the HUD to inspect the exact deterministic ledger broken down by source (`Plain pegs`, installed `Parts`, `Bins`, `Seam crossings`, `Relics`, and `Motifs`), along with your biggest catcher hit before and after.

![Drop Receipt — deterministic score breakdown showing Plain pegs (+184 PLONKS, 23 hits) and Bins (+40 PLONKS, 1 hit) totaling 224 × 1.00 = 224.](docs/screenshots/08-drop-receipt.png)

---

## 4. The Workshop: 51 Peg Parts, Stacking Pegs, PLONKS, Motifs & PLONK Upgrades

Between rounds, the Workshop lets you **draft 1 free part**, **buy up to 2 items** from a unified rerollable shelf (Parts, Relics, Special PLONKS, Motif cards, and parts that arrive with a motif), relocate or rotate installed parts (like **Vane Magnets**), and **Undo** purchases before leaving.

### Peg Part Archetypes (51 Parts)

- **Routing & Physics:** _Seam Magnet_, _Vane Magnet_, _Black Hole_, _Wormhole Pair_, _Stitch Pair_, _Turnstile_, _Spring Cup_, _Inverter Gate_, _Brass Bumper_, _Chiral Bumper_, _Ballast_.
- **Polarity, Copiers & Multipliers:** _Parity Amplifier_, _Möbius Knot_, _Antipode_, _Glass Peg_ (×2 with 1-in-6 shatter risk), _Two-Faced Peg_, _Echo Chamber_, _Relay_, _Tracing Peg_, _Mirror Peg_, _Quotient Peg_ (inverts adjacent Rust/Leech into payouts and blocks Rift corruption), _Shadow Peg_ (×2 on dark PLONKS).
- **Permanent Stackers:**
  - **Monolith** _(Epic)_ — Starts at `×1.0` mult; permanently gains `+×0.15` every time you install, upgrade, or add a motif to any peg in the Workshop.
  - **Ouroboros** _(Epic)_ — Starts at `×1.0` mult; permanently gains `+×0.10` for every 5 physical Möbius rail crossings across the run.
  - **Bellows** _(Uncommon)_ — Permanently gains `+12 PLONKS` whenever two PLONKS collide anywhere on the board.
  - **Debt Collector** _(Uncommon)_ — Permanently gains `+0.15 mult` whenever a nega-PLONK or a Rust/Leech hazard takes score.
  - **Pendulum Weight** _(Common)_ — Every peg struck afterward by that PLONK permanently gains `+4 PLONKS` stored on that peg.
  - Plus **Abacus Peg** (banks `+3` PLONKS per prior contact), **Tally Peg** (blue grows, red resets), **Ember Peg** (heats on hit, cools on miss), **Lantern** (distinct bins), **Crucible** (melts the part to its left on round clear), **Jackpot Peg** (permanently upgrades the nearest blue bottom bin by `+10`), and **Scaling Core**.

### Special PLONKS (8) & Motifs (7)

- **Special PLONKS:** Single-drop loaded PLONKS including _Carbon Copy_, _Flywheel_, _Washer_, _Loaded Die_, _Split PLONK (Seam Twin)_, _Switchback_, _Honeycomb_, and _Deadeye_.
- **Motifs:** Art and geometry finishes for pegs and gallery cards. Euclidean adds 30 PLONKS, Surreal adds 0.40 mult, Abstract applies ×1.25, Renaissance pays $1, Fractal repeats scoring, and Minimalist multiplies the drop when its peg goes untouched. The $9 **Non-Euclidean** motif opens a seventh gallery frame while held. One motif per peg; it stays when the part changes.

### Individual Card Upgrades & PLONK Rank

Open **Upgrade cards** in the Shoppe to see your installed peg parts, eligible gallery cards, and currently loaded PLONK. Paired pegs share one purchase. Each listed item has three upgrade ranks. Motifs stay attached as modifiers.

| Target                  | Upgrade Costs (Ranks 1 → 2 → 3) |
| ----------------------- | ------------------------------- |
| Contract Installed Peg  | `$4` → `$7` → `$11`             |
| Contract Cards / Relics | `$2` → `$4` → `$9`              |
| Mint Installed Peg      | `25k` → `2.5M` → `150M` Brass   |

Reaching **Rank 3** unlocks that card's signature **PLONK** capstone ability (for example, a PLONKed _Black Hole_ spins twice as long and recaptures returning PLONKS; a PLONKed _Glass Peg_ stops shattering; a PLONKed _Ember Peg_ never cools on a miss).

---

## 5. The Gallery Vitrine: 29 Relics & 8 Legendary Savants

Above the cabinet sits a 6-frame glass **Gallery Vitrine** (expandable to 7 with a Non-Euclidean motif) holding passive **Relics** and **Legendary Savants**. A blue PLONK reads the gallery left to right and a red PLONK right to left, so the order you hang cards in matters; rearrange them between drops by dragging, long-pressing to swap, or with Enter and Shift+arrows:

- **29 Standard Relics:** Span economy, aim-bar mastery (_Steady Hand_, _Gilded Notch_), red-face launches (_Antipode Launcher_, _Pendulum Drop_, _Solar Inversion_), portal & crossing chains (_Twisted Ribbon_, _Euclid's Chord_, _Klein Loop_, _Aperture Shift_), copy generation (_Twin Hopper_, _Gold-Notch Mitosis_, _Prism Cascade_, _Bin Echo_, _Ghost Reel_), multi-chip payoffs (_Billiard Resonance_, _Chorus Effect_, _Sympathetic Bins_), and position in the reading order (_Frontispiece_, _Colophon_, _Hinge_, _Ditto Mark_).
- **8 Legendary Savants:**
  - **René Magritte** — Turns a rail or gate flip into a second twin PLONK.
  - **Salvador Dalí** — Splashes every catcher landing onto its neighboring bins too.
  - **M. C. Escher** — On a PLONK’s first landing, send it back to the top for a second drop.
  - **Giorgio de Chirico** — Each peg hit also triggers its mirror peg across the board.
  - **Joan Miró** — Connects struck pegs into a glowing scored constellation web.
  - **August Möbius** — Each band flip adds 10% of current mult, up to +20 mult per flip.
  - **Euclid (_The Return Proof_)** — Cross the Möbius band and every peg struck since your last crossing fires again in reverse order on your new face, tracing an ink proof line back across the glass.
  - **Francis Galton** — Up to two PLONKS fork per drop. Count the PLONKS that finish in slots 3 and 4 on either row across the round. Four center finishes give the closing drop ×4 mult. Zero or one gives ×1.

![Card Index — Legendary Savants filtered view showing August Möbius, Euclid, and all 8 Legendary Savants with unlock conditions.](docs/screenshots/05-savants-legendary.png)

---

## 6. Card Index & Unlock Progression

Open **Pause (`‖` / `Esc`) → Card Index** (or **Records → Card Index**) from either the Mint or a Contract run to browse all **103 cards** in a collection grid:

- Filter by category (**All Cards**, **Parts**, **Relics**, **PLONKS**, **Motifs**) and rarity (**All**, **Base**, **Common**, **Uncommon**, **Rare**, **Epic**, **Legendary**).
- Every card lists its base price, full rule text, and progression unlock rule — from **Base Cards** unlocked on Run 1 up through Contract win conditions and Legendary Savant mastery feats.
- All 103 cards are currently kept open (`Beta · Open`) for beta testing while preserving the full unlock roadmap.

![Card Index — All 99 cards with rarity filter pills, base-card indicators, and progression unlock rules.](docs/screenshots/04-card-index.png)

---

## 7. The Mint: Idle PLONK-Dropper & Merging

**The Mint** is your home board between Contracts:

- **9 PLONK Tiers:** Progress from **Bronze** through **Möbius** by buying PLONKS and merging any two matching tiers (drag, tap both, or click **Merge**) into a PLONK worth **3×** as much.
- **Auto-Hopper & Manual Drops:** PLONKS drop automatically as cooldowns finish, or queue any PLONK into chutes `1`–`6` manually. Every peg hit, rail crossing, and bin burst in the Mint flashes in the **PLONK's own tier color**.
- **Levels & Offline Progress:** All minted brass raises your Mint level (`+10%` per level) and unlocks new tiers and upgrades. While you are away (or playing a Contract), the hopper continues earning offline brass up to your cap (extended by _Night Shift_).

![The Mint — idle PLONK-dropper board with chute selector, PLONK rack, Buy/Merge/Upgrades dock, and live brass counter.](docs/screenshots/02-the-mint.png)

---

## 8. Avante Carde Shoppe (Meta-Progression)

Spend **Seals** earned from clearing a Contract round’s Closing stage in the **Avante Carde Shoppe**:

- **Mint Board Exhibition:** Keep your full collection installed in the Mint. A new Contract opens with the stock Mint Peg, Furnace and up to one invention at an empty socket you choose. Paired parts travel together.
- **Peg Pack:** Spend 10 seals and keep one of three parts. Only taking a part into a Contract uses one of its five charges. Anchored parts have unlimited uses. After clearing round 3, you can exchange the original free Peg Pack for a second, unused Mint part before rerolling.
- **Patronage & Stamps:** Unlock meta-upgrades: the PLONK stamp (more brass per drop) and timed boosts.
- **Atelier PLONK Finishes:** Unlock visual finishes (_Aurora_, _Porcelain_) for your Mint PLONKS.

![Avante Carde Shoppe — seal shop showing Mint Board Exhibition, Peg Pack, Patronage & Stamps, and Atelier PLONK Finishes.](docs/screenshots/03-avante-carde-shoppe.png)

---

## 9. Controls & Local Development

### Controls

| Where    | Action                                                                     |
| -------- | -------------------------------------------------------------------------- |
| Mint     | Tap a chute or use `←` / `→` arrows. `Space` drops.                        |
| Run      | Press `Space` or tap the Drop Bar to stop the reticle. `Space` skips.      |
| Workshop | Tap a socket to install a part, or use `←` / `→` arrows and `Enter`.       |
| Magnets  | Tap an installed Vane Magnet to rotate it 45° between drops or in shop.    |
| Pause    | Press `Esc` (or `‖`). While placing a part, `Esc` cancels placement first. |

### Fullscreen on phones

Tap the **PLÖNK** title to start. Supported touch browsers also enter fullscreen. Use **Settings** in the Mint or Pause menu to enter or exit fullscreen. On iPhone, open PLÖNK in Safari, tap **Share → Add to Home Screen**, enable **Open as Web App** if shown, and launch it from the new icon.

### Run Locally

Requires Node.js 22.18+ and npm 11.6+:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Append `?seed=123` to start a reproducible seeded run.

| Command                                           | Purpose                                 |
| ------------------------------------------------- | --------------------------------------- |
| `npm run check`                                   | Type checks, lint, formatting and tests |
| `npm run build`                                   | Build the browser game into `dist/`     |
| `npm run preview`                                 | Serve the production build locally      |
| `npm run balance`                                 | Compare opening drops across seeds      |
| `node tools/runbot.ts --runs 100 --strategy both` | Compare greedy and random full runs     |

The simulation is 100% deterministic TypeScript (`src/core/`); Three.js (`src/render/`) plays back the recorded ledger and PLONK tracks.

---

### Behind the Glass

The floating cabinet nods to **René Magritte**, while **Salvador Dalí** and **Giorgio de Chirico** inspired the low afternoon light throwing steel peg shadows across the glass — and the title lettering itself, where `P` and `L` cast shadows down while `N` and `K` cast theirs up.

[Architecture](docs/architecture.md) · [Design log and art direction](docs/design-log.md) · [Original game design (PDF)](docs/Mobius_Plonk_Game_Design.pdf)
