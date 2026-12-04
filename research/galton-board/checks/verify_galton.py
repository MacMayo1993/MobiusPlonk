"""Companion to The Möbius Galton Board. Requires Python 3.10+.

python verify_galton.py                    Reproduce Table 1 and the checks.
python verify_galton.py --pairs drops.csv  Score independent four-column drops.

CSV headers: particle_id,start_column,odd_row4,odd_row5. Use 0 for even and 1 for odd.
Supply one row per assigned launch. A blank face reading denotes a missing pair.
"""
import argparse
import csv
from fractions import Fraction
from math import comb, cos, exp, fsum, log, pi, sin, sqrt
from random import Random
from statistics import variance

WIDTHS = (8, 10, 12, 13, 14, 15, 18, 20, 25, 30)
HEIGHT = 25
TRIALS = 200_000


def even_history(width, height):
    """Propagate integer path counts on the double cover, starting even."""
    size = 2 * width
    counts = [1] * width + [0] * width
    denominator = width
    history = [Fraction(1)]
    for _ in range(height):
        counts = [counts[i - 1] + counts[(i + 1) % size] for i in range(size)]
        denominator *= 2
        history.append(Fraction(sum(counts[:width]), denominator))
    return history


def spectral(width, height):
    angles = [(2 * k + 1) * pi / width for k in range(width)]
    contrast = fsum(cos(q) ** height / (width * sin(q / 2)) ** 2 for q in angles)
    return (1 + contrast) / 2


def monte_carlo(width, height, trials):
    rng = Random(42_000 + width)
    even = 0
    for _ in range(trials):
        column = rng.randrange(width)
        # Each random bit chooses one independent left/right step.
        displacement = 2 * rng.getrandbits(height).bit_count() - height
        wraps = (column + displacement) // width
        even += wraps % 2 == 0
    return even / trials


def two_mode(r):
    return 0.5 + 4 / pi**2 * exp(-pi**2 * r / 2)


def curve(r):
    """Diffusive even fraction for r >= 0, to absolute error about 1e-15."""
    if r < 0:
        raise ValueError("The diffusion ratio must be nonnegative")
    if r <= 0.01:
        # In width units the normal displacement has variance r. Folding |X|
        # into the triangular odd fraction only changes it beyond |X|=1.
        # E[|X|; |X|>1] = sqrt(2r/pi)*exp(-1/(2r)) < 2e-23 on this range.
        return 1 - sqrt(2 * r / pi)

    terms = []
    n = 1
    while True:
        term = 4 / pi**2 * exp(-pi**2 * n**2 * r / 2) / n**2
        terms.append(term)
        ratio_bound = exp(-2 * pi**2 * (n + 1) * r)
        if term * ratio_bound / (1 - ratio_bound) < 1e-15:
            return 0.5 + fsum(terms)
        n += 2


def crossover_coefficient(threshold):
    if not 0.5 < threshold < 1:
        raise ValueError("The threshold must be strictly between 1/2 and 1")
    # At small r evaluate the inverse before subtracting nearly equal numbers.
    if threshold >= curve(0.01):
        return sqrt(2 / pi) / (1 - threshold)
    lower, upper = 0.01, 1.0
    while curve(upper) > threshold:
        upper *= 2
    for _ in range(60):
        middle = (lower + upper) / 2
        if curve(middle) > threshold:
            lower = middle
        else:
            upper = middle
    return 1 / sqrt((lower + upper) / 2)


def signed_image_increment(width, height):
    paths = 0
    max_wraps = height // width
    for wraps in range(-max_wraps, max_wraps + 1):
        twice_right_steps = height + wraps * width
        if twice_right_steps % 2 == 0:
            sign = 1 if wraps % 2 == 0 else -1
            paths += sign * comb(height, twice_right_steps // 2)
    return Fraction(paths, 2**height)


def verify():
    max_error = 0.0
    for width in range(2, 21):
        even = even_history(width, 100)
        for height, probability in enumerate(even):
            error = abs(spectral(width, height) - float(probability))
            max_error = max(max_error, error)
        for h in range(65):
            increment = width * (even[h] - even[h + 1])
            assert increment == signed_image_increment(width, h)
            if h <= width:
                baseline = Fraction(comb(h, h // 2), 2**h) if h % 2 == 0 else 0
                correction = Fraction(2, 2**width) if h == width else 0
                assert increment == baseline - correction
    assert max_error < 1e-12
    print(f"Spectral/DP checks: {19 * 101}, largest difference {max_error:.3g}")
    print(f"Exact increment checks: {19 * 65}")
    print("W   spectral   DP      MC      approx  |spectral-MC|")
    for width in WIDTHS:
        exact = float(even_history(width, HEIGHT)[-1])
        sampled = monte_carlo(width, HEIGHT, TRIALS)
        approx = two_mode(HEIGHT / width**2)
        print(f"{width:2}  {spectral(width, HEIGHT):.4f}   {exact:.4f}  {sampled:.4f}"
              f"  {approx:.4f}  {abs(exact - sampled):.4f}")
    print("threshold  full-series coefficient  two-mode coefficient")
    for threshold in (0.55, 0.75, 0.95):
        approx_text = "outside range"
        if threshold < 0.5 + 4 / pi**2:
            approx = pi / sqrt(2 * log(8 / (pi**2 * (2 * threshold - 1))))
            approx_text = f"{approx:.6f}"
        print(f"{threshold:.6f}   {crossover_coefficient(threshold):.6f}"
              f"              {approx_text}")


def score_pairs(path):
    assigned = [0] * 4
    scores = [[] for _ in assigned]
    ids = set()
    with open(path, newline="", encoding="utf-8-sig") as source:
        rows = csv.DictReader(source)
        required = {"particle_id", "start_column", "odd_row4", "odd_row5"}
        if not required.issubset(rows.fieldnames or ()):
            raise ValueError("Required headers: particle_id,start_column,odd_row4,odd_row5")
        for record in rows:
            particle = (record["particle_id"] or "").strip()
            if not particle or particle in ids:
                raise ValueError(f"Line {rows.line_num}: missing or duplicate particle ID")
            column = (record["start_column"] or "").strip()
            if column not in ("0", "1", "2", "3"):
                raise ValueError(f"Line {rows.line_num}: start_column must be 0 through 3")
            faces = [(record[key] or "").strip() for key in ("odd_row4", "odd_row5")]
            if any(face not in ("0", "1", "") for face in faces):
                raise ValueError(f"Line {rows.line_num}: face readings must be blank, 0 or 1")
            j = int(column)
            ids.add(particle)
            assigned[j] += 1
            if "" not in faces:
                scores[j].append(int(faces[1]) - int(faces[0]))

    if not all(assigned):
        raise ValueError("Every starting column needs at least one assigned launch")
    lower = upper = 0.0
    print("column  assigned  readable  front-to-back  back-to-front  missing")
    for j, changes in enumerate(scores):
        missing = assigned[j] - len(changes)
        total = sum(changes)
        lower += (total - missing) / (4 * assigned[j])
        upper += (total + missing) / (4 * assigned[j])
        print(j, assigned[j], len(changes), changes.count(1), changes.count(-1), missing)
    print(f"Full assigned-launch mean bounds: [{lower:.6f}, {upper:.6f}]")
    if all(scores):
        estimate = sum(sum(group) / len(group) for group in scores) / 4
        print(f"Equal-weight readable estimate (p5 - p4): {estimate:.6f}")
    else:
        print("Readable estimate unavailable: at least one column has no readable pairs.")
    if all(len(group) >= 2 for group in scores):
        se = sqrt(sum(variance(group) / len(group) for group in scores)) / 4
        print(f"Paired stratified standard error: {se:.6f}")
    else:
        print("Standard error unavailable: fewer than two readable pairs in a column.")
    print("Board prediction: 1/16 = 0.062500. Open-line comparison: 3/32 = 0.093750.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--pairs", metavar="CSV", help="score paired observations from a W=4 board")
    args = parser.parse_args()
    if args.pairs:
        try:
            score_pairs(args.pairs)
        except (OSError, ValueError, csv.Error) as error:
            parser.exit(2, f"{error}\n")
    else:
        verify()
