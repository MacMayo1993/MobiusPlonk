"""Generate the Shoppe's paper textures (seeded, so the output is the same every run).

    python3 tools/shoppePaper.py        # needs numpy and Pillow

src/ui/shoppe-tooth.jpg      512 px seamless relief map, neutral grey (128 = flat), lit from the
                             upper left: a mat of short fibres, a few long ones, laid lines (100
                             per tile) and chain lines (every 128 px). Blended with soft-light.
src/ui/shoppe-formation.jpg  512 px seamless near-white tile: cloudy formation, foxing spots and
                             flea-bite specks. Blended with multiply.
src/ui/shoppe-ink.png        128 px seamless alpha mask for the SOLD stamp: ink that missed the
                             paper's tooth and thinned in patches, as a worn rubber stamp prints.

Both tiles wrap at their edges, so CSS can repeat them at any size. The CSS sets them at half
their pixel size (256 px and up), which keeps them sharp at a phone's 2x and 3x.
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

N = 512
OUT = Path(__file__).resolve().parents[1] / "src" / "ui"
FY = np.fft.fftfreq(N)[:, None]
FX = np.fft.fftfreq(N)[None, :]
Y, X = np.mgrid[0:N, 0:N].astype(np.float64)


def blur(a, s):
    """Gaussian blur that wraps around the tile's edges."""
    g = np.exp(-2 * np.pi**2 * s * s * (FX**2 + FY**2))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g))


def norm(a):
    a = a - a.mean()
    return a / (a.std() + 1e-9)


def band(rng, s1, s2):
    w = rng.standard_normal((N, N))
    return norm(blur(w, s1) - blur(w, s2))


def hairs(rng, count, lmin, lmax, vmin=90, vmax=255, curl=0.10):
    """Short curved fibres. Drawn on a 3x3 canvas and folded back, so they wrap at the edges."""
    im = Image.new("L", (N * 3, N * 3), 0)
    d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y = rng.uniform(N, 2 * N), rng.uniform(N, 2 * N)
        ang = rng.uniform(0, 2 * np.pi)
        bend = rng.normal(0, curl)
        length = rng.uniform(lmin, lmax)
        steps = max(3, int(length / 2.5))
        pts = [(x, y)]
        for _ in range(steps):
            ang += bend + rng.normal(0, 0.04)
            x += np.cos(ang) * length / steps
            y += np.sin(ang) * length / steps
            pts.append((x, y))
        d.line(pts, fill=int(rng.uniform(vmin, vmax)), width=1)
    a = np.asarray(im, dtype=np.float64) / 255.0
    t = np.zeros((N, N))
    for i in range(3):
        for j in range(3):
            t = np.maximum(t, a[i * N : (i + 1) * N, j * N : (j + 1) * N])
    return t


def tooth():
    rng = np.random.default_rng(1218)
    mat = blur(hairs(rng, 5200, 3, 16, curl=0.14), 0.55)
    long_f = blur(hairs(rng, 150, 18, 60, 120, 255, curl=0.06), 0.6)
    dark_f = blur(hairs(rng, 26, 6, 26, 140, 255, curl=0.08), 0.5)
    micro = band(rng, 0.5, 1.4)
    cockle = band(rng, 26, 80)
    wave = 0.9 * np.sin(2 * np.pi * (3 * X / N) + 0.7) + 0.5 * np.sin(2 * np.pi * (7 * X / N) + 2.1)
    laid_amp = (0.6 + 0.4 * norm(blur(rng.standard_normal((N, N)), 26)) / 2).clip(0.15, 1.2)
    laid = laid_amp * np.cos(2 * np.pi * (Y + wave) * 100 / N)
    h = norm(mat) + 0.9 * long_f / (long_f.max() + 1e-9) * 2 + 0.22 * micro + 0.55 * cockle
    h = h + 0.42 * laid
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    k = 0.55
    nx, ny, nz = -k * gx, -k * gy, np.ones_like(h)
    nl = np.sqrt(nx * nx + ny * ny + nz * nz)
    el, az = np.radians(40), np.radians(135)
    light = (np.cos(el) * np.cos(az), -np.cos(el) * np.sin(az), np.sin(el))
    shade = (nx * light[0] + ny * light[1] + nz * light[2]) / nl - light[2]
    # Chain lines: a thin denser line with lighter shoulders where the pulp thinned by the wire.
    cx = np.minimum.reduce([np.abs(((X - 64 - 128 * i + N / 2) % N) - N / 2) for i in range(4)])
    cx = cx + 0.8 * np.sin(2 * np.pi * 2 * Y / N)
    chain = -1.0 * np.exp(-((cx / 1.4) ** 2)) + 0.4 * np.exp(-(((cx - 5) / 3.5) ** 2))
    v = 100 * shade + 6 * chain - 34 * dark_f / (dark_f.max() + 1e-9)
    v = v + 4 * norm(blur(rng.standard_normal((N, N)), 18))
    v = np.clip(128 + (v - v.mean()), 0, 255)
    v = np.clip(128 + (v.astype(np.uint8).astype(np.float64) - 128) * 0.82, 0, 255)
    Image.fromarray(v.astype(np.uint8), "L").save(
        OUT / "shoppe-tooth.jpg", quality=70, optimize=True, progressive=True
    )


def formation():
    rng = np.random.default_rng(77)
    f = 0.6 * band(rng, 10, 40) + 0.4 * band(rng, 30, 110)
    m = 1 - 0.05 * (f.clip(-2.5, 2.5) + 2.5) / 5
    rgb = np.stack([m, m * (1 - 0.006 * f), m * (1 - 0.016 * f - 0.004)], -1)
    ink = np.array([0.13, 0.30, 0.50])  # foxing brown, as the share of each channel it absorbs

    def spot(cx, cy, core, halo, s):
        nonlocal rgb
        dx = (X - cx + N / 2) % N - N / 2
        dy = (Y - cy + N / 2) % N - N / 2
        th = np.arctan2(dy, dx)
        wob = 1 + sum(rng.uniform(0.04, 0.16) * np.sin(k * th + rng.uniform(0, 6.3)) for k in (2, 3, 5))
        d = np.sqrt(dx * dx + dy * dy) / wob
        a = s * (0.8 * np.exp(-((d / core) ** 2.2)) + 0.25 * np.exp(-((d / halo) ** 2)))
        rgb = rgb * (1 - a[..., None] * ink)

    for _ in range(7):
        core = rng.uniform(1.0, 2.6)
        spot(rng.uniform(0, N), rng.uniform(0, N), core, core * rng.uniform(3.2, 5.0), rng.uniform(0.45, 0.85))
    for _ in range(2):
        core = rng.uniform(4, 7)
        spot(rng.uniform(0, N), rng.uniform(0, N), core, core * 2.6, rng.uniform(0.16, 0.26))
    for _ in range(22):
        spot(rng.uniform(0, N), rng.uniform(0, N), rng.uniform(0.35, 0.7), 1.2, rng.uniform(0.5, 0.9))
    out = np.clip(rgb * 255, 0, 255).astype(np.uint8)
    Image.fromarray(out, "RGB").save(
        OUT / "shoppe-formation.jpg", quality=84, optimize=True, progressive=True
    )


def ink():
    n = 128
    rng = np.random.default_rng(31)
    fy = np.fft.fftfreq(n)[:, None]
    fx = np.fft.fftfreq(n)[None, :]

    def nblur(a, s):
        return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * np.pi**2 * s * s * (fx**2 + fy**2))))

    def nband(s1, s2):
        w = rng.standard_normal((n, n))
        return norm(nblur(w, s1) - nblur(w, s2))

    a = 0.9 - 0.2 * nband(0.5, 1.6) - 0.22 * nband(3, 9)
    alpha = np.clip((a - 0.3) / 0.55, 0.12, 1)
    rgba = np.zeros((n, n, 2), np.uint8)
    rgba[..., 0] = 255
    rgba[..., 1] = (alpha * 255).astype(np.uint8)
    Image.fromarray(rgba, "LA").save(OUT / "shoppe-ink.png", optimize=True)


if __name__ == "__main__":
    tooth()
    formation()
    ink()
