# PLÖNK

Blue falls. Red rises. Send a disc off either side of the glass and the Möbius band brings it back on the opposite rail, flipped and heading for the other row of catchers.

[Play PLÖNK in your browser](https://macmayo1993.github.io/MobiusPlonk/)

![First Contact in PLÖNK RUN. A dark glass-and-steel pegboard hangs against a painted blue sky and banks of clouds, with the two-tone ribbon visible at its edges.](docs/first-contact.jpg)

## Avante Carde Shoppe

Draft pegs, buy special discs, and build a gallery of up to six relics and Savants. Tap an occupied frame in the Shoppe to inspect its card or sell it for half its base price, rounded down. A $9 **Negative** stamp opens a seventh frame while its card is held. Other stamps can go on a peg or a gallery card. Check the effect before applying one.

**August Möbius** adds 10% of your current mult on a band flip, up to +20 per flip. **Francis Galton** forks chips twice. Count chips that finish in slots 3 and 4 on either row across the round. Four center finishes give the closing drop ×4 mult. Inspect Galton to see the running count.

[Browse all 99 cards, with effects, rarities, and base prices](docs/card-index.md)

## Behind the glass

The floating cabinet owes a nod to **René Magritte**. The clouds look ordinary enough that a heavy machine hanging among them feels stranger. **Salvador Dalí** and **Giorgio de Chirico** inspired the low afternoon light that throws the steel pegs’ shadows across the glass. Look at the title lettering, too. The P and L cast their shadows down, while the N and K cast theirs up.

## Play

**The Mint** is your home board. Choose a chute and queue a coin, or watch the hopper release coins as their cooldowns expire. Drops earn brass. Spend it on new coins, rack space, upgrades, or merging two matching tiers. Bronze is the first of nine tiers and Möbius is the last.

**PLÖNK RUN** is the ten-level score challenge. Time your drop on the meter. Pegs build chips and multiplier, and the catcher settles the drop. A multiplier catcher is worth aiming for when you already have a pile of chips.

| Stage    | Target                  | Drops |
| -------- | ----------------------- | ----: |
| Opening  | 25% of the level quota  |     2 |
| Raise    | 60% of the level quota  |     3 |
| Showdown | 100% of the level quota |     4 |

The score starts fresh each stage. On the round breakdown, Bins shows the score before and after your biggest catcher hit. Clear Showdown to earn seals for the Mint and build between levels. In the workshop, draft a part, choose its socket, and spend run cash on gear or a special disc. Try a **Split Disc** near a rail. On its first blue-to-red crossing, two red discs rise out of the band and can knock each other onto different paths.

Levels 5 and 10 have bosses. From level 6, Rust and Leech take a growing share of the chips or multiplier you have built on that drop. Inspect a hazard for its current penalty. Clear the tenth level to unlock Endless.

### Upgrade an individual card

In the Mint, open **Upgrades → Upgrade pegs** and spend brass on an installed peg. A permanent peg keeps its levels across runs. A five-run peg keeps them until it expires. Both ends of a Wormhole or Stitch Pair share one level.

In a run, use **Upgrade Installed Parts** for pegs ($4, $7 and $11). Use **Upgrade cards** for stamps, standard relics and the loaded disc. Those cards cost $2, $4 and $9. Mint pegs cost 25,000, 2,500,000 and 150,000,000 Brass. A fresh copy starts at level zero. The third purchase unlocks its **PLONK** ability. A PLONKed Black Hole spins twice as long and can recapture a returning disc.

## Controls

| Where    | Action                                                           |
| -------- | ---------------------------------------------------------------- |
| Mint     | Tap a chute or use the left and right arrows. Space drops.       |
| Run      | Press Space or tap Drop to stop the meter. Space skips playback. |
| Workshop | Tap a socket to install a part, or use arrow keys and Enter.     |
| Pause    | Press Esc. While placing a part, Esc cancels placement first.    |

## Run locally

Use Node.js 22.18 or later and npm 11.6 or later.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Add `?seed=123` to start a reproducible new run.

| Command                                           | Purpose                                 |
| ------------------------------------------------- | --------------------------------------- |
| `npm run check`                                   | Type checks, lint, formatting and tests |
| `npm run build`                                   | Build the browser game into `dist/`     |
| `npm run preview`                                 | Serve the production build locally      |
| `npm run balance`                                 | Compare opening drops across seeds      |
| `node tools/runbot.ts --runs 100 --strategy both` | Compare greedy and random full runs     |

The simulation is deterministic TypeScript. Three.js plays back the recorded drops. GitHub Actions checks pushes to `main` and publishes passing builds to Pages.

[Architecture](docs/architecture.md) · [Design log and art direction](docs/design-log.md) · [Original game design (PDF)](docs/Mobius_Plonk_Game_Design.pdf)
