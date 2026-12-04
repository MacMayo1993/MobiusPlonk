"""Exact checks for Counting Returns with a Möbius Galton Board. Standard library only."""
from collections import Counter
from fractions import Fraction
from itertools import product
from math import comb, sqrt


def board_history(width, last_row):
    """Enumerate path counts on labeled columns. Every column starts front face up."""
    states = Counter({(column, 0): 1 for column in range(width)})
    history = []
    for row in range(last_row + 1):
        backs = sum(n for (_, back), n in states.items() if back)
        history.append(Fraction(backs, width * 2**row))
        new = Counter()
        for (column, back), n in states.items():
            for step in (-1, 1):
                target = column + step
                crossed = target < 0 or target >= width
                new[target % width, back ^ crossed] += n
        states = new
    return history


def uniform_front_fraction(width: int, height: int) -> float:
    """Expected front-face fraction for a fair board with equiprobable starts."""
    return float(1 - board_history(width, height)[-1])


def killed_returns(half_width, last_step):
    """Absorb at either wall. The denominator counts every original path."""
    active = Counter({0: 1})
    history = []
    for step in range(last_step + 1):
        history.append(Fraction(active[0], 2**step))
        new = Counter()
        for site, n in active.items():
            for target in (site - 1, site + 1):
                if abs(target) < half_width:
                    new[target] += n
        active = new
    return history


def four_column_pairs():
    """Order a pair as (face at row 4, face at row 5); front=0, back=1."""
    output = []
    for start in range(4):
        pairs = Counter()
        for steps in product((-1, 1), repeat=5):
            column, face = start, 0
            for row, step in enumerate(steps, start=1):
                nxt = column + step
                face ^= nxt < 0 or nxt >= 4
                column = nxt % 4
                if row == 4:
                    at_four = face
            pairs[at_four, face] += 1
        output.append(pairs)
    return output


def main():
    for width in range(2, 34, 2):
        p = board_history(width, 81)
        returns = killed_returns(width // 2, 80)
        for h in range(81):
            increment = width * (p[h + 1] - p[h])
            assert increment == returns[h], (width, h)
            if h <= width:
                baseline = Fraction(comb(h, h // 2), 2**h) if h % 2 == 0 else 0
                deficit = Fraction(2, 2**width) if h == width else 0
                assert baseline - increment == deficit
    print("Exact return and board probabilities agree for 16 even widths and 81 heights (1,296 pairs).")
    p = board_history(4, 5)
    assert (p[4], p[5]) == (Fraction(3, 8), Fraction(7, 16))
    strata = four_column_pairs()
    counts = sum(strata, Counter())
    assert sum(counts.values()) == 128
    assert counts == {(0, 0): 60, (0, 1): 20, (1, 0): 12, (1, 1): 36}
    conditional_means = [Fraction(s[0, 1] - s[1, 0], 32) for s in strata]
    assert conditional_means == [Fraction(1, 8), 0, 0, Fraction(1, 8)]
    variances = [Fraction(s[0, 1] + s[1, 0], 32) - mean**2
                 for s, mean in zip(strata, conditional_means)]
    var_mean = sum(variances) / (16 * 1024)
    assert var_mean == Fraction(31, 128 * 4096)
    print(f"Four-column paired transitions: front→back={counts[0,1]}, back→front={counts[1,0]}, total=128.")
    print(f"With 1,024 launches per starting column, ideal paired standard error={sqrt(var_mean):.7f}.")
    p3 = board_history(3, 4)
    assert 3 * (p3[4] - p3[3]) == -Fraction(1, 4)
    print("Odd-width control: W=3, D_3=-1/4.")


if __name__ == "__main__":
    main()
