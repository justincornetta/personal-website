"""Tiling surface detail: thumb-worn clay in the red/green channels, knitting in blue/alpha (both are slopes)."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G
N = 512; r = np.random.default_rng(3); Y, X = np.mgrid[0:N, 0:N].astype(float)
g = lambda s: (lambda a: (a - a.mean()) / a.std())(G(r.standard_normal((N, N)), s, mode="wrap"))
clay = 1.0 * g(26) + .55 * g(11) + .30 * g(4) + .10 * g(1.4)
for _ in range(9):   # fingerprints: patches of fine curved ridges
    cx, cy, s, a = r.uniform(0, N), r.uniform(0, N), r.uniform(26, 46), r.uniform(0, 6)
    dx, dy = (X - cx + N / 2) % N - N / 2, (Y - cy + N / 2) % N - N / 2; q = np.hypot(dx * 1.0 + 9 * np.cos(a), dy * .72 + 9 * np.sin(a)) + 3 * g(14)
    clay += .30 * np.sin(q * 2 * np.pi / 6.4) * np.exp(-(dx ** 2 + dy ** 2) / (2 * s * s))
for _ in range(16):  # little dents
    cx, cy, s = r.uniform(0, N), r.uniform(0, N), r.uniform(5, 13); dx, dy = (X - cx + N / 2) % N - N / 2, (Y - cy + N / 2) % N - N / 2; clay -= 1.6 * np.exp(-(dx ** 2 + dy ** 2) / (2 * s * s))
c, h = N / 16, N / 20   # knit: columns of V stitches
u = (X / c) % 1; v = (Y / h + np.abs(u - .5) * 1.5) % 1
knit = np.abs(np.sin(np.pi * u)) ** .6 * 1.0 * (.55 + .45 * np.sin(np.pi * v) ** .7) * np.clip(np.abs(u - .5) * 9, .25, 1); knit = G(knit, 1.3, mode="wrap") * 5 + .22 * g(2) + .3 * g(20)
def slope(a, k): return [np.clip(128 + k * (np.roll(a, 1, ax) - np.roll(a, -1, ax)), 0, 255) for ax in (1, 0)]
Image.fromarray(np.stack(slope(clay, 330) + slope(knit, 105), -1).astype(np.uint8), "RGBA").save(sys.argv[1])
