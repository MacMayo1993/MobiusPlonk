# Gameplay smoothness and readability audit

## Where playback spent time

On a round-10 Mint with 19 rank-three pegs, a single drop paid 241,352 points and $64. The game ran its full screen update 240 times between launch and the receipt. Most of those calls rewrote the quota, drop controls and other elements that already showed the right values. Restarting the score animations also read element widths between DOM writes.

There was a separate cold-start hitch. The first appearance of a peg symbol on the score line synchronously encoded a 64 × 64 canvas as a PNG. In a diagnostic software-rendered run, two exports took 20.4 seconds and 230 milliseconds. That first call accounted for 98% of the time inside the update loop in that sample. Software rendering exaggerates GPU waits, but a synchronous readback blocks input and painting for its full duration on whichever device executes it.

## Matched replay results

The baseline is `87c1e9b62f7946a7162aaa67e52700bfa54cdd90`, rules 0.38.0. Each pair used the same save, aim, viewport and 4× playback speed. Each arrow shows baseline → updated build. A full screen update includes the settlement view.

| Replay                    | Full screen updates | HUD DOM mutations | Synchronous element-width reads | Payout / drop cash |
| ------------------------- | ------------------: | ----------------: | ------------------------------: | -----------------: |
| Fresh, seed 42            |              18 → 1 |         934 → 181 |                          49 → 1 |           160 / $0 |
| Mint, seed 42             |              45 → 1 |       2,309 → 189 |                          88 → 1 |             0 / $0 |
| Same Mint, immediate Skip |              45 → 1 |        2,191 → 59 |                          54 → 0 |             0 / $0 |
| Mint, seed 48             |             240 → 1 |   13,145 → ~1,500 |                         622 → 2 |      241,352 / $64 |

In the seed-48 drop, the score line and receipt requested four PNG exports on the baseline and zero afterward. This drop exercised Dalí, Abstract and Renaissance motifs, repeated income, and a final multiplier of 60.55. The wallet finished at $99. The saved run, final HUD equation and receipt text matched across each pair, including Skip.

## What the player sees

- The wallet and tally advance to the latest event in each displayed frame. A multiplier anywhere in the frame can accent the multiplier cell. Peg flashes, sound, haptics and the receipt still consume the ordered events.
- The HUD digits stay upright during a hit chain. The accent can finish while the numbers continue to update.
- Repeated identical motif rewards at one peg share a tag such as `+$1 · 6 hits`. A loss, a different sequence of operations, and a hit on another peg each get their own tag. Starting a drop clears the previous tags.
- On emulated 320- and 390-pixel phones, motif reward text measured 11 CSS pixels. A reduced-motion check covered the six-hit label, a separate loss and a second peg through expiry. A comparison of the Mint emblem at its original resolution found no color-channel differences greater than one level after switching from PNG export to a cached canvas drawing.

## Measurement method and limits

Use `auditRun` in `tools/scoring/fixtures.ts`. For the first three rows set `dropIndex: 1` on the seed-42 fresh or Mint run. For the fourth use the initial seed-48 Mint fixture. Launch at aim 495 of 1,000. The ledgers contain 18, 45 and 241 events respectively, including tick-zero events delivered during launch.

The browser probe used a 390 × 844 touch viewport. After launch it drove the game's frame callback in 1/60-second steps until settlement or issued Skip immediately. It counted calls to the full app render, mutations below `#hud-top` and reads of `HTMLElement.offsetWidth`. It flushed HUD layout on each step and compared the serialized run state and visible receipt at the end. Probe code was confined to audit builds.

These counts measure main-thread work. The stepped replay does not include GPU presentation or give animations and wall-clock timers a normal interval between steps. Live WebGL checks used Chromium's software renderer. Sustained frame rate, thermal throttling and touch latency on physical phones remain unmeasured.
