# Prototype

`mobius-drop.html` is the original single-file prototype ("Möbius Drop") that the design
document measures. Open it in a browser to play. It is kept frozen as the reference for
porting physics and rules into `src/core`; don't develop it further.

`harness.mjs` runs the prototype's own code in Node with the design document's seeded
generator and prints the opening-drop table from GDD §2:

```sh
npm run prototype:baseline              # reproduces the GDD table exactly
npm run prototype:baseline -- --span7 420   # outer pegs of 7-peg rows moved inward
```

Baseline output (1,000 seeds per chute):

| Chute | ≥1 flip | ≥2 flips | Median payout |
| ----- | ------- | -------- | ------------- |
| 1     | 100.0%  | 86.0%    | 725           |
| 2     | 52.9%   | 35.5%    | 272.5         |
| 3     | 39.9%   | 22.1%    | 245.5         |
| 4     | 40.1%   | 23.5%    | 286           |
| 5     | 52.3%   | 35.6%    | 301.5         |
| 6     | 100.0%  | 85.3%    | 750.5         |
