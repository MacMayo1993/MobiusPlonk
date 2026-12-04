# The Möbius Galton board

Toss a coin four times and take one step left or right on each toss. Six of the sixteen paths end at zero. Put a wall two steps away on either side, and only four can return before touching a wall. A four-column board measures that same fraction while every disc keeps moving. The disc has two faces. It flips whenever it passes through the seam joining the last column to the first.

| Start here                                                                                                                              | What to look for                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Counting Returns with a Möbius Galton Board (PDF)](papers/Counting_Returns.pdf) · [LaTeX](papers/Counting_Returns.tex)                 | Start with the six paths, count two successive rows on the board, then prove that the counts agree.                                                                             |
| [Interactive reflection lab](lab/index.html)                                                                                            | Download the HTML file from GitHub and open it in a browser. Select **Watch RRLL**, then **Reflect the rest of this path** at the wall. Try the other wall with **Watch LLRR**. |
| [The Möbius Galton Board (PDF)](papers/Mobius_Galton_Board.pdf) · [LaTeX](papers/Mobius_Galton_Board.tex)                               | Derive the exact parity spectrum, the first finite-width correction and the diffusive crossover. Table 1 compares the spectrum, integer path counts and seeded simulations.     |
| [Building the two-walk demonstration (PDF)](experiment/Board_Demonstration_Plan.pdf) · [LaTeX](experiment/Board_Demonstration_Plan.tex) | Build a five-row test with two-faced discs, calibrate the peg after the seam, and score the same disc at two rows. The numbers are predictions for a proposed experiment.       |

## Where did the two missing returns go?

Write R for a right step and L for a left step. Start RRLL and follow it to the right wall at step two. Keep RR and reverse each remaining step. The path becomes RRRR and ends at +4. At the left wall the same operation pairs LLRR with LLLL. Doing it twice restores the original path.

| Endpoint after four steps |  Paths | Weight per path in the board count | Total |
| ------------------------- | -----: | ---------------------------------: | ----: |
| 0                         |      6 |                                 +1 |    +6 |
| −4 and +4                 | 1 each |                                 −1 |    −2 |
| −2 and +2                 | 4 each |                                  0 |     0 |

These weights average over the four starting columns and the two possible fifth steps. Each reflected pair cancels in the board count. On the line, each wall-touching return is stopped. Both experiments give $(6-2)/16=1/4$. The signed change of one particular disc can differ from the success or failure of its companion walk.

## What the board measures

Launch each disc front up in a uniformly chosen column. Let $p_h$ be the back-face probability at row $h$. On a separate line, start a walker at zero and write $\tau_{W/2}$ for the first step at which it touches either wall at $\pm W/2$. For every even width $W\ge 2$, every integer $h\ge 0$, and independent fair steps,

$$
W(p_{h+1}-p_h)=\Pr(S_h=0,\ \tau_{W/2}>h).
$$

The left side can be read from one camera. Score a front-to-back change as +1, a back-to-front change as −1, and a disc keeping its face as 0. Sum these scores, divide by all launches with complete observations in an ideal balanced run, and multiply by the width. On the line, every original trial stays in the denominator, including a trial that hit a wall. For missing observations or unequal readable counts by column, use the stratified protocol in the experiment plan.

| Four-step experiment       | Raw board change $p_5-p_4$ | Scaled change $W(p_5-p_4)$ | Surviving line returns |
| -------------------------- | -------------------------: | -------------------------: | ---------------------: |
| Four columns, walls at ±2  |                       1/16 |                        1/4 |                   4/16 |
| Eight columns, walls at ±4 |                       3/64 |                        3/8 |                   6/16 |

A walker may touch a wall at step $W/2$. Its earliest return after a wall hit is step $W$. That makes eight columns an unrestricted-line control at row four. To see why fairness matters, set the right-step probability to 75% in the lab's Research view. At width four and row two, the scaled board change is 5/8 and the line probability is 3/8.

## From coin tosses to fractional calculus

On the open line a return at step $2m$ needs exactly $m$ right steps. Its probability is $b_m=\binom{2m}{m}/4^m$, and the generating function of those probabilities is $(1-z)^{-1/2}$. Convolving this sequence with itself gives coefficients of $(1-z)^{-1}$, all equal to one. Applying the first filter twice therefore gives an ordinary cumulative sum. This is the precise discrete half-integral realized by the board before the first wall correction. The introductory paper derives the finite-width filter and its diffusion limit.

The technical paper also uses complex numbers to describe a lap around the board. Write a wave as $e^{iqx}$. The parity contrast changes sign after one lap, so $e^{iqW}=-1$. This gives the allowed angles $q=(2k+1)\pi/W$. A disc's face takes only two values. A quaternion could describe the orientation of a 3-D rendered disc, but the probability calculation only needs the face and the column.

## Using the reference in Möbius Plonk

- **Test the seam.** Crossing in either direction toggles the face exactly once. An immediate return across the seam restores the original face. At width two the two possible steps lead to the same column but only one crosses the seam. Use the attempted step and starting column to distinguish them.
- **Check a fair test board.** Give each starting column equal weight, turn off peg effects and use one independent fair choice per row. Across the four starts and all 32 five-step strings, the row-four/row-five face pairs are FF = 60, FB = 20, BF = 12 and BB = 36. This is a deterministic test fixture.
- **Interpret a playable drop.** Chute selection changes the launch distribution. Face-dependent gravity, peg effects and scoring bins change which paths reach a given row or reward. For those rules, log each crossing and face and use the game's own transition and scoring rules to calculate odds. The 1/4 above is a return probability for the reference experiment.

## Reproduce the results

From the repository root, run the following with Python 3.10 or newer. The two numerical checkers use only the standard library. The third check also requires Chrome or Chromium.

```sh
python3 research/galton-board/checks/verify_board.py
python3 research/galton-board/checks/verify_galton.py
python3 research/galton-board/lab/check_lab.py
```

The first checker compares two independent exact counts at 1,296 even-width/row combinations. The second reproduces the spectral paper's Table 1, including 200,000 seeded launches at each listed width. The browser check plays both reflections and compares 504 combinations of width, row, wall setting and coin bias against direct enumeration. You can also open the HTML offline and run its 13 built-in checks.

For physical observations, include one CSV row for every assigned launch, even when a face reading is missing. Use the header `particle_id,start_column,odd_row4,odd_row5`. Number columns from 0 to 3 and encode faces as front = 0, back = 1. Leave an unreadable face empty. Run `python3 research/galton-board/checks/verify_galton.py --pairs drops.csv` for per-column counts, an equal-weight estimate, its paired standard error and worst-case missingness bounds. The standard error assumes independent launches.

Compile each paper with Tectonic from `papers/` and the demonstration plan from `experiment/`. The two figures used by the introduction ship as vector PDFs. Running [the plotting script](papers/figures/draw_walks.py) with Matplotlib recreates both.

The board materials are by Mac Mayo. The source project distributes its papers and figures under CC BY 4.0. Its repository license is included with the research materials. [Board project](https://github.com/MacMayo1993/MobiusGalton) · [Upstream license](UPSTREAM-LICENSE.txt) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
