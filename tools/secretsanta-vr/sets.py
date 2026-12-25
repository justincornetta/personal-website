"""The sets. x right, y up, z toward the audience; the viewer stands near the origin looking to -z."""
import sys, os
import numpy as np
from sdf import V, srgb, rot
from kit import Set, rng
import dress

PLASTER, WOOD, DARK = "#b08d5c", "#6d4526", "#4a2d1a"
def shell(s, x0, x1, z0, z1, h, col=PLASTER, holes_back=(), holes_right=(), holes_left=(), floor=None, ceil="#7d6140", front=True, beams=True):
    s.planks(x0, x1, z0, z1, w=.17, col=floor or "#7a4d2b", gloss=.32) if floor != "tile" else s.info.update(tile=1)
    s.wall((x0, z0), (x1, z0), h, col, holes=holes_back); s.wall((x1, z0), (x1, z1), h, col, holes=holes_right); s.wall((x0, z1), (x0, z0), h, col, holes=holes_left)
    if front: s.wall((x1, z1), (x0, z1), h, col)
    s.box(((x0 + x1) / 2, h + .04, (z0 + z1) / 2), ((x1 - x0) / 2 + .1, .04, (z1 - z0) / 2 + .1), ceil, .01, seg=.5, dent=.008, pop=((0, 0, 0), .05))
    if beams:
        for x in np.linspace(x0 + .5, x1 - .5, 4): s.box((x, h - .07, (z0 + z1) / 2), (.07, .08, (z1 - z0) / 2), DARK, .02, grain=2, seg=.5, dent=.008, pop=((x, 0, 0), .15))
    for a, b, holes in (((x0, z0), (x1, z0), holes_back), ((x1, z0), (x1, z1), holes_right), ((x0, z1), (x0, z0), holes_left)):   # skirting boards, left out at the doors
        a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a); d = (b - a) / L; n = np.array([-d[1], d[0]]); e = [0] + [u for o in sorted(holes) if o[2] <= 0 for u in o[:2]] + [L]
        for p, q in zip(e[::2], e[1::2]): m = a + d * (p + q) / 2 + n * .055; s.box((m[0], .06, m[1]), tuple(np.insert(np.abs(d) * (q - p) / 2 + np.abs(n) * .018, 1, .06)), DARK, .008, grain=0 if abs(d[0]) > .5 else 2, seg=.5)

def rug(s, c, w, d, cols, ry=0, y=.006):
    R = rot(0, ry, 0); s.group(c, .35)
    for i, k in enumerate(cols): f = 1 - i / len(cols) * .82; s.box((c[0], y + i * .0022, c[2]), (w * f if d == w or True else w, .006, d * f), k, .005, R, knit=1, gloss=0, seg=.3, dent=.003)
    for i in range(int(d * 2 / .05)):
        for g in (1, -1): p = V(*c) + R @ V(g * (w + .025), .006, -d + .025 + i * .05); s.box(p, (.028, .004, .010), cols[-1], .003, R, knit=1, dent=.002)
    s.end()

def shelf(s, c, w, h, d, rows, seed=0, col=WOOD, face="z"):
    """bookcase against a wall; face: which way it opens ('z' toward audience, '-x' toward the middle from the right wall, 'x')"""
    x, y, z = c; s.group((x, 0, z), .35)
    def bx(p, hh, **k): 
        q = (x + p[0], y + p[1], z + p[2]) if face == "z" else (x + p[2] * (-1 if face == "-x" else 1), y + p[1], z + p[0]); H = hh if face == "z" else (hh[2], hh[1], hh[0]); s.box(q, H, k.pop("col", col), .008, **k)
    bx((0, h / 2, -d / 2 + .01), (w / 2, h / 2, .010), col=DARK); bx((-w / 2, h / 2, 0), (.018, h / 2, d / 2), grain=1); bx((w / 2, h / 2, 0), (.018, h / 2, d / 2), grain=1)
    for i in range(rows + 1): bx((0, h * i / rows, 0), (w / 2, .014, d / 2), grain=0)
    s.end()
    for i in range(rows):
        y0 = y + h * i / rows + .014
        if face == "z": s.books(x - w / 2 + .03, x + w / 2 * (.35 + .6 * ((i * 7 + seed) % 3) / 2) - .02, y0, z + .02, d * .34, h / rows * .82, seed=seed + i)
        else: s.books(z - w / 2 + .03, z + w / 2 * (.35 + .6 * ((i * 7 + seed) % 3) / 2) - .02, y0, x, d * .34, h / rows * .82, seed=seed + i, face="z")

def armchair(s, c, ry, col, w=.40, pillow=None):
    R = rot(0, ry, 0); at = lambda x, y, z: tuple(V(*c) + R @ V(x, y, z)); s.group(c, .4); k = dict(knit=.9, gloss=.02, seg=.16, dent=.010, R=R)
    s.box(at(0, .22, 0), (w, .12, .36), col, .06, **k); s.box(at(0, .40, .04), (w - .10, .075, .33), srgb(col) * 1.08, .06, **k); s.box(at(0, .60, -.32), (w - .03, .40, .11), col, .10, **k)
    for g in (1, -1):
        s.box(at(g * (w - .03), .36, .03), (.095, .24, .36), col, .09, **k)
        for z in (.28, -.30): s.cyl(at(g * (w - .08), .05, z), .025, .05, DARK)
    if pillow: s.box(at(.12, .60, -.16), (.17, .15, .06), pillow, .055, R @ rot(-.3, 0, .25), knit=1, gloss=0, seg=.1)
    s.end()

def night_out(s, z, x0=-6, x1=6, y0=-.4, trees=True):
    """a little snowy garden behind the windows"""
    s.sheet(lambda u, w: (x0 + (x1 - x0) * u, y0 + .12 * np.sin(u * 21) * w + .10 * np.sin(u * 9 + w * 5) + w * .9, z - .3 - w * 5), 26, 10, "#dfe8f6", sss=.3, pop=((0, 0, z), 0), dent=.02)
    if trees:
        for i, x in enumerate(np.linspace(x0 + .4, x1 - .4, 7)): s.tree((x + rng.uniform(-.4, .4), y0 + .3, z - 2.6 - 1.6 * (i % 2)), rng.uniform(1.9, 2.9), rng.uniform(.55, .8), lights=0, balls=0, star=False, pot=False, snow=1, col="#2c4a44", seed=i, dens=.20)

def office():
    s = Set("office"); H = 2.65
    shell(s, -2.6, 2.6, -2.6, 2.4, H, holes_back=((.55, 1.65, 1.02, 2.12),), holes_right=((1.55, 2.45, 0, 2.05),))
    s.window((-1.5, 1.57, -2.6), 1.10, 1.10); night_out(s, -2.7, -5, 2.5)
    # corkboard: frame and cork (photo, cards and string are added live)
    s.group((.95, .9, -2.5), .5); s.box((.95, 1.55, -2.535), (.80, .56, .012), "#a8743f", .008, knit=.1, gloss=0, seg=.12, dent=.004)
    for x, y, a, b in ((0, .58, .86, .038), (0, -.58, .86, .038), (.83, 0, .038, .60), (-.83, 0, .038, .60)): s.box((.95 + x, 1.55 + y, -2.52), (a, b, .032), WOOD, .014, grain=0 if a > b else 1, seg=.3, dent=.004)
    s.end()
    # desk
    s.group((-.95, 0, -2.1), .3); s.box((-.95, .735, -2.1), (1.12, .028, .44), "#7d4f2c", .014, grain=0, gloss=.3, seg=.3, dent=.004)
    for x in (-1.98, .08): s.box((x, .355, -2.1), (.035, .355, .40), WOOD, .012, grain=1)
    s.box((-.95, .50, -2.48), (1.0, .18, .015), WOOD, .008, grain=0)
    for i in range(3): s.box((-1.70, .60 - i * .20, -1.70), (.25, .088, .015), "#754827", .010, grain=0); s.ball((-1.70, .60 - i * .20, -1.675), .017, "#2a2422", 10, gloss=.7)
    s.box((-1.70, .37, -2.06), (.27, .33, .36), "#5f3c22", .01, grain=1); s.end()
    s.group((-.86, .763, -2.1), .75)   # monitor (screen drawn live)
    R = rot(0, .10, 0); s.box((-.86, .772, -2.18), (.17, .010, .11), "#232326", .008, R, gloss=.4); s.box((-.86, .86, -2.22), (.035, .10, .018), "#232326", .008, R, gloss=.4); s.box((-.86, 1.165, -2.19), (.405, .255, .026), "#1c1c20", .016, R, gloss=.35, seg=.2, dent=.002); s.box((-.86, 1.425, -2.17), (.05, .012, .014), "#121214", .006, R); s.end()
    s.group((-.86, .765, -1.86), .8); s.box((-.86, .775, -1.86), (.235, .012, .080), "#222226", .008, rot(.04, .08, 0), gloss=.3, dent=.001)
    for r in range(4):
        for i in range(12): s.box(V(-.86, .792, -1.86) + rot(.04, .08, 0) @ V(-.205 + i * .0372, 0, -.052 + r * .034), (.0150, .006, .0135), "#3a3a40", .004, rot(.04, .08, 0), gloss=.3, dent=0)
    s.ball((-.50, .778, -1.86), .034, "#26262a", 12, (.85, .55, 1.3), gloss=.5); s.end()
    # desk lamp
    s.group((-1.66, .763, -2.25), .8); s.turn((-1.66, .763, -2.25), [(1e-3, 0), (.085, 0), (.085, .016), (.03, .028), (.012, .04), (.012, .06)], "#2c2723", 18, gloss=.5)
    s.tube([(-1.66, .80, -2.25), (-1.72, .98, -2.27), (-1.68, 1.16, -2.22), (-1.52, 1.23, -2.13)], .011, "#2c2723", gloss=.5); s.turn((-1.47, 1.19, -2.09), [(.105, -.045), (.075, .03), (.03, .072), (1e-3, .08)], "#2f2a26", 20, rot(.35, .6, -.45), gloss=.5, dent=.002); s.turn((-1.47, 1.19, -2.09), [(1e-3, .06), (.028, .055), (.070, .025), (.100, -.043)], "#ffd99a", 20, rot(.35, .6, -.45), glow=.5); s.ball((-1.452, 1.165, -2.075), .034, "#ffe7b8", 12, glow=1.0); s.end()
    s.plant((-1.93, .763, -1.86), .062); s.plant((.0, .763, -2.36), .055, "#3f5f7a")
    s.group((-.15, .763, -1.9), .85); s.box((-.12, .775, -1.92), (.12, .012, .09), "#c9a53d", .005, rot(0, .3, 0)); s.box((-.12, .797, -1.92), (.11, .010, .082), "#39577a", .005, rot(0, .12, 0)); s.end()
    s.group((-1.32, .763, -2.36), .85); s.cyl((-1.32, .81, -2.36), .036, .046, "#31506b"); [s.cyl((-1.32 + dx, .885, -2.36 + dz), .006, .05, c, b=.002, seg=8) for dx, dz, c in ((.012, 0, "#e08a2f"), (-.012, .01, "#3f86b5"), (0, -.014, "#c9433c"))]; s.end()
    # tree, bookcase, armchair, rug, trimmings
    T = s.tree((2.02, 0, -1.98), 1.85, .56, lights=66, seed=3)
    for i, (x, z, h, c) in enumerate(((1.62, -1.55, (.13, .10, .11), "#a92b30"), (2.05, -1.38, (.11, .13, .11), "#2f6b45"), (1.36, -1.90, (.10, .07, .10), "#c9a24a"))): s.gift((x, 0, z), h, c, ("#d8ab45", "#c33b36", "#8c2328")[i], .3 * i + .2, .9)
    shelf(s, (-2.45, 0, -.55), 1.15, 1.75, .26, 5, 3, face="x"); armchair(s, (-1.95, 0, 1.15), 2.0, "#42566b", pillow="#b9532f")
    rug(s, (.15, 0, -.55), 1.25, .85, ("#7c2f2a", "#c79a55", "#335046", "#c79a55", "#7c2f2a"), .06)
    s.garland((-2.5, 2.42, -2.5), (2.5, 2.42, -2.5), .07, 84); s.bulbs((-2.52, 2.36, -2.4), (-2.52, 2.36, 2.0), .10, 18); s.bulbs((2.52, 2.36, -2.4), (2.52, 2.36, 2.0), .10, 18)
    s.group((2.52, 0, -.6), .3)   # door frame on the right
    for z in (-1.09, -.11): s.box((2.545, 1.03, z), (.06, 1.03, .05), WOOD, .014, grain=1, seg=.4)
    s.box((2.545, 2.09, -.6), (.06, .05, .56), WOOD, .014, grain=2); s.end()
    s.box((3.7, 1.2, -.6), (.05, 1.4, 1.2), "#8a6a44", .01, seg=.4, pop=((3.7, 0, -.6), 0)); s.planks(2.6, 3.7, -1.7, .5, w=.18, col="#6b4326")
    s.light((-1.40, 1.10, -2.02), "#ffb666", 11, .05).light((-.2, 2.30, -.5), "#ffc98a", 34, .22).light((1.75, 1.0, -1.4), "#ffb45a", 9, .3).light((2.0, 1.7, -1.4), "#ffb45a", 6, .3)
    s.light((-1.5, 1.7, -3.3), "#86a6ff", 60, kind="AREA", at=(-.8, .6, 0), area=(1.6, 1.4)).light((3.2, 2.0, -.6), "#ffcf96", 7, .1).light((0, 3.5, -7), "#7f9dff", 160, .5).light((0, 2.2, 1.6), "#ffc080", 9, .3)
    dress.office(s)
    return s

def cabinet(s, x, y, z, w, h, d, col, door=True, knob=1, shelf_=False, fr=None):
    s.group((x, y - h / 2, z), .4)
    if shelf_:
        s.box((x, y, z - d + .01), (w / 2, h / 2, .010), srgb(col) * .72, .004); s.box((x - w / 2 + .012, y, z), (.012, h / 2, d), col, .006); s.box((x + w / 2 - .012, y, z), (.012, h / 2, d), col, .006)
        for q in (-h / 2 + .012, 0, h / 2 - .012): s.box((x, y + q, z), (w / 2, .012, d), srgb(col) * .9, .006)
    else: s.box((x, y, z), (w / 2, h / 2, d), col, .010, seg=.3, dent=.003)
    if door and not shelf_:
        s.box((x, y, z + d + .008), (w / 2 - .012, h / 2 - .014, .010), srgb(col) * 1.04, .008, dent=.003); s.box((x, y, z + d + .020), (w / 2 - .065, h / 2 - .065, .006), srgb(col) * .90, .006, dent=.002); s.ball((x + knob * (w / 2 - .04), y + (.0 if h < .5 else (h / 2 - .10) * (-1 if y > 1.2 else 1)), z + d + .034), .016, "#3a2a1f", 10, gloss=.6)
    s.end()

def mugs(s, x, y, z, n, seed=0):
    q = np.random.default_rng(seed)
    for i in range(n):
        c = ("#d9cbb0", "#8fa6b5", "#c9a07a", "#b8c0a0")[q.integers(4)]; X = x + (i - (n - 1) / 2) * .095; r = q.uniform(.032, .04); s.turn((X, y, z), [(1e-3, 0), (r * .85, 0), (r, .02), (r, .085), (r * .86, .085), (r * .84, .02), (1e-3, .015)], c, 14, gloss=.4)

def kitchen():
    s = Set("kitchen"); H = 2.6; G = "#7f9367"; z0 = -2.6
    shell(s, -2.6, 2.7, z0, 2.4, H, "#c0a06c", holes_back=((.42, 1.42, 1.12, 2.10), (3.85, 4.80, 0, 2.08)), floor="tile", beams=False, ceil="#8d7350")
    q = np.random.default_rng(4)
    for i in range(14):
        for j in range(14): s.box((-2.6 + (i + .5) * .3786, -.012, -2.6 + (j + .5) * .3571), (.184, .012, .1735), srgb("#a88d66") * q.uniform(.82, 1.12), .008, gloss=.35, jit=.02, dent=.002, pop=((0, 0, 0), 0))
    s.box((0, -.04, 0), (2.8, .012, 2.6), "#5e4a33", .004, pop=((0, 0, 0), 0))
    s.window((-1.68, 1.61, z0), 1.0, .98)
    # tiles behind the counter, up to the door frame
    for i in range(27):
        for j in range(4): s.box((-2.5 + i * .137, .985 + j * .137, z0 + .058), (.0655, .0655, .008), srgb("#d9c59a") * q.uniform(.88, 1.06), .006, gloss=.5, jit=.01, dent=.001, pop=((0, .9, z0), .25)) if not (-2.24 < -2.5 + i * .137 < -1.10 and j > .4) else None
    for x, w in ((-2.30, .50), (-1.78, .52), (-1.26, .50), (-.76, .50)): cabinet(s, x, .47, z0 + .33, w, .74, .27, G, knob=1 if x < -1.5 else -1)
    cabinet(s, .98, .47, z0 + .33, .46, .74, .27, G)
    for a, b in ((-2.55, -.52), (.74, 1.22)): s.box(((a + b) / 2, .875, z0 + .345), ((b - a) / 2, .028, .315), "#4d6a5c", .012, gloss=.45, seg=.3, pop=(((a + b) / 2, 0, z0), .35))
    s.box((-1.0, .05, z0 + .30), (1.56, .05, .24), "#3b3a2c", .01)
    # upper cupboards: three stand open-able (doors live), one shut
    for x in (-.74, -.27): cabinet(s, x, 1.86, z0 + .20, .46, .66, .155, G, shelf_=True); mugs(s, x, 1.545, z0 + .20, 4, int(x * 10) % 7); mugs(s, x, 1.875, z0 + .20, 3, int(x * 20) % 5)
    cabinet(s, .92, 1.86, z0 + .20, .50, .66, .155, G, shelf_=True); mugs(s, .92, 1.545, z0 + .20, 4, 9); mugs(s, .92, 1.875, z0 + .20, 4, 3)
    cabinet(s, .32, 2.02, z0 + .20, .66, .34, .155, G)
    # stove
    s.group((.10 + .02, 0, z0), .45); X = .11; C = "#e6dcc4"; s.box((X, .45, z0 + .345), (.375, .43, .30), C, .022, gloss=.5, seg=.3, dent=.004); s.box((X, .895, z0 + .345), (.38, .016, .305), "#d9cfb6", .010, gloss=.6); s.box((X, 1.0, z0 + .085), (.375, .10, .025), C, .015, gloss=.5)
    s.box((X, .40, z0 + .652), (.27, .17, .012), "#14110f", .02, gloss=.9); s.box((X, .635, z0 + .690), (.27, .012, .012), "#2a2624", .010, gloss=.8); [s.box((X + g * .25, .635, z0 + .67), (.012, .012, .022), "#2a2624", .006) for g in (1, -1)]
    for i in range(5): s.cyl((X - .26 + i * .13, .775, z0 + .665), .030, .018, "#241f1d", b=.006, seg=14, R=rot(np.pi / 2), gloss=.7); s.box((X - .26 + i * .13, .79, z0 + .686), (.004, .012, .003), "#e8e0d0", .001, dent=0)
    for x in (-.17, .17):
        for z in (.22, .48): s.cyl((X + x, .916, z0 + z), .085, .005, "#1b1816", seg=20, gloss=.4); s.cyl((X + x, .926, z0 + z), .075, .004, "#2b2623", b=.002, seg=20, gloss=.4)
    s.end()
    # sink, tap, microwave, bits
    s.group((-1.68, .9, z0 + .35), .7); s.box((-1.68, .895, z0 + .35), (.25, .012, .19), "#e9e2d2", .01, gloss=.7); s.box((-1.68, .905, z0 + .35), (.21, .006, .155), "#8f8a7c", .006, gloss=.8); s.tube([(-1.68, .90, z0 + .13), (-1.68, 1.12, z0 + .13), (-1.68, 1.20, z0 + .20), (-1.68, 1.17, z0 + .29), (-1.68, 1.12, z0 + .30)], .013, "#3b3431", gloss=.8); [s.cyl((-1.68 + g * .08, .925, z0 + .13), .014, .025, "#3b3431", gloss=.8, seg=10) for g in (1, -1)]; s.end()
    s.group((-.86, .903, z0 + .30), .7); s.box((-.86, 1.045, z0 + .30), (.235, .140, .165), "#3a3b3f", .018, gloss=.45, dent=.002); s.box((-.915, 1.045, z0 + .468), (.155, .105, .006), "#0f1012", .012, gloss=.95); s.box((-.69, 1.045, z0 + .468), (.050, .115, .005), "#2a2b2f", .006); s.box((-.69, 1.115, z0 + .475), (.038, .018, .003), "#6dff8a", .002, glow=.5, dent=0)
    for i in range(9): s.box((-.715 + (i % 3) * .025, 1.075 - (i // 3) * .030, z0 + .475), (.009, .010, .003), "#77787d", .002, dent=0)
    s.end()
    s.lamp((-2.33, .903, z0 + .30), .42); s.plant((-2.02, 1.10, z0 + .06), .05); s.plant((1.06, .903, z0 + .28), .068)
    s.group((.86, .903, z0 + .22), .8); s.turn((.86, .903, z0 + .22), [(1e-3, 0), (.05, 0), (.062, .07), (.050, .14), (.058, .15), (.05, .15), (.045, .13), (1e-3, .12)], "#4a5560", 16, gloss=.5); [s.tube([(.86, .98, z0 + .22), (.86 + dx, 1.18, z0 + .22 + dz)], .007, "#8a5a32", 6) or s.ball((.86 + dx * 1.1, 1.20, z0 + .22 + dz), .025, "#8a5a32", 9, (1, 1.4, .4)) for dx, dz in ((.04, .02), (-.04, .01), (.0, -.03))]; s.end()
    # fridge on the left wall
    s.group((-2.28, 0, -1.2), .4); s.box((-2.26, .88, -1.25), (.32, .88, .34), "#c9d1c4", .05, gloss=.55, seg=.35, dent=.005); s.box((-1.93, 1.32, -1.25), (.012, .40, .32), "#d3dacd", .02, gloss=.55); s.box((-1.93, .46, -1.25), (.012, .42, .32), "#d3dacd", .02, gloss=.55); [s.box((-1.905, y, -1.50), (.012, h, .014), "#8d9288", .008, gloss=.8) for y, h in ((1.10, .12), (.72, .12))]
    for y, z, c in ((1.42, -1.30, "#d8574a"), (1.50, -1.14, "#f0c24a"), (1.32, -1.12, "#5a92c2"), (1.55, -1.34, "#6aa860")): s.box((-1.915, y, z), (.004, .045, .038), c, .003, rot(rng.uniform(-.2, .2)))
    s.end()
    # table and chairs
    s.group((1.72, 0, -.62), .4); s.box((1.72, .72, -.62), (.52, .026, .40), "#6d4323", .014, grain=0, gloss=.3, seg=.3); [s.box((1.72 + a * .45, .35, -.62 + b * .33), (.032, .35, .032), DARK, .010, grain=1) for a in (1, -1) for b in (1, -1)]; s.box((1.72, .655, -.62), (.45, .04, .33), DARK, .01); s.end()
    s.group((1.72, .746, -.62), .75); s.turn((1.78, .746, -.66), [(1e-3, 0), (.05, 0), (.115, .06), (.125, .075), (.115, .075), (.05, .02), (1e-3, .02)], "#8f8d7c", 20, gloss=.5); s.box((1.50, .752, -.62), (.115, .004, .085), "#e4dac2", .003, rot(0, .3, 0), knit=1); s.ball((1.98, .775, -.45), .045, "#b9864a", 12, (1.3, .7, 1)); s.end()
    def chair(x, z, ry):
        R = rot(0, ry, 0); at = lambda a, b, c: tuple(V(x, 0, z) + R @ V(a, b, c)); s.group((x, 0, z), .5); s.box(at(0, .44, 0), (.20, .018, .19), "#6d4323", .010, R, grain=0)
        for a in (1, -1): s.box(at(a * .17, .22, .15), (.018, .22, .018), DARK, .007, R, grain=1); s.box(at(a * .17, .46, -.17), (.018, .46, .018), DARK, .007, R, grain=1)
        for y in (.62, .74, .86): s.box(at(0, y, -.17), (.17, .028, .011), "#6d4323", .007, R, grain=0)
        s.end()
    chair(2.38, -.80, -1.6); chair(1.80, .10, 3.0)
    rug(s, (-.55, 0, -.95), .80, .48, ("#7c3226", "#c49a5c", "#7c3226"), -.05)
    # back door frame, step and garden
    s.group((1.72, 0, z0), .3); [s.box((1.72 + g * .52, 1.04, z0), (.05, 1.04, .085), WOOD, .014, grain=1, seg=.4) for g in (1, -1)]; s.box((1.72, 2.12, z0), (.57, .05, .085), WOOD, .014, grain=0); s.end()
    s.box((1.75, -.05, z0 - .58), (.95, .05, .52), "#dbe5f4", .03, sss=.3, seg=.2, dent=.02, pop=((1.75, 0, z0), .2)); s.box((1.75, -.16, z0 - .60), (.98, .08, .55), "#6b4b32", .02, grain=0)
    [s.box((2.55, .42, z0 - .15 - i * .30), (.030, .46, .030), "#5e4330", .01, grain=1) for i in range(4)]; s.box((2.55, .88, z0 - .6), (.045, .03, .55), "#5e4330", .01, grain=2); s.box((2.55, .925, z0 - .6), (.05, .022, .55), "#e4ecf8", .018, sss=.3, seg=.2, dent=.01)
    s.turn((1.02, 0, z0 - .42), [(1e-3, 0), (.11, 0), (.15, .24), (.165, .26), (.165, .31), (.13, .31), (1e-3, .28)], "#a4552e", 18, pop=((1.0, 0, z0 - .4), .4)); [s.ball((1.02 + .11 * np.sin(i * 2.4) * (1 - i / 30), .34 + i * .010, z0 - .42 + .11 * np.cos(i * 2.4) * (1 - i / 30)), .055, ("#4f7040", "#dfe8f4")[i % 3 == 0], 8, sss=.3) for i in range(16)]
    night_out(s, z0 - .5, -4.5, 7, -.42)
    s.bulbs((-2.55, 2.42, z0 + .12), (2.6, 2.42, z0 + .12), .06, 24); s.garland((1.10, 2.24, z0 + .10), (2.34, 2.24, z0 + .10), .05, 22)
    s.light((-2.33, 1.22, z0 + .32), "#ffb666", 9, .07).light((.1, 2.35, -.7), "#ffcb8c", 40, .2).light((.9, 1.50, z0 + .30), "#ffc67c", 4.5, .12).light((-.5, 1.50, z0 + .30), "#ffc67c", 4.5, .12)
    s.light((1.72, 1.6, z0 - 1.5), "#86a6ff", 60, .3).light((-1.7, 1.9, z0 - .8), "#86a6ff", 30, kind="AREA", at=(-1, .5, 0), area=(1.4, 1.2)).light((0, 4, -8), "#7f9dff", 260, .6).light((0, 2.1, 1.5), "#ffc080", 9, .3)
    dress.kitchen(s)
    return s

def cyber():
    s = Set("cyber"); K = "#17191c"
    # you stand on a giant keyboard; the dock is in front
    for r in range(9):
        for i in range(13):
            x, z = (i - 6) * .52 + (r % 2) * .12, 1.9 - r * .52 - .2
            if np.hypot(x, z + 2.0) < 1.02: continue
            s.box((x, -.06, z), (.235, .07, .235), ("#24262b", "#2a2d33")[(i + r) % 2], .035, gloss=.35, seg=.24, dent=.003, pop=((x, -.2, z), .1 + .06 * np.hypot(x, z)))
    s.box((0, -.20, -.4), (4.2, .05, 3.0), "#0c0d0f", .02, glow=0, pop=((0, 0, 0), 0))
    s.group((0, 0, -2), .4); s.cyl((0, -.04, -2.0), .95, .10, "#1d1f23", b=.03, seg=44, gloss=.6); s.cyl((0, .085, -2.0), .72, .035, "#26292e", b=.015, seg=44, gloss=.6)
    s.turn((0, .0, -2.0), [(.965, -.012), (.972, 0), (.965, .012)], "#5dff6a", 44, glow=.8); s.turn((0, .10, -2.0), [(.725, -.006), (.732, 0), (.725, .006)], "#5dff6a", 44, glow=.8); s.end()
    q = np.random.default_rng(8)   # server towers with little lights
    for i in range(22):
        a = np.pi * (-.98 + 1.96 * (i + .5) / 22); r = 5.2 + 1.5 * (i % 2) + q.uniform(-.3, .3); h = q.uniform(1.5, 3.6); x, z = np.sin(a) * r, -1 - np.cos(a) * r; R = rot(0, -a, 0); s.group((x, -.3, z), .3 + .05 * (i % 7)); s.box((x, h - .3, z), (.55, h, .45), K, .04, R, gloss=.4, seg=.7)
        for k in range(int(h * 5)):
            y = .1 + k * .38 - .2; f = V(x, y, z) + R @ V(0, 0, .46); s.box(f, (.46, .13, .012), "#22252a", .008, R, gloss=.5, dent=.002)
            for m in range(5): s.box(f + R @ V(-.36 + m * .085, 0, .016), (.022, .012, .004), ("#5dff6a", "#5dff6a", "#ffb347", "#3fd0ff", "#1d3a20")[q.integers(5)], .003, R, glow=.57, dent=0)
        s.end()
    for i in range(26):   # drifting code blocks and cables
        a = q.uniform(-2.6, 2.6); r = q.uniform(3.4, 7); y = q.uniform(2.2, 5.4); p = (np.sin(a) * r, y, -1 - np.cos(a) * r); s.box(p, (q.uniform(.06, .4), .022, .01), "#3fae52", .006, rot(0, -a, 0), glow=.36, dent=0)
    for i in range(9): a = -2.2 + i * .55; s.tube([(np.sin(a) * 1.0, -.10, -2 - np.cos(a) * 1.0), (np.sin(a) * 2.2, -.14 + .25 * (i % 2), -1.6 - np.cos(a) * 2.2), (np.sin(a) * 3.9, .15, -1.2 - np.cos(a) * 3.9), (np.sin(a) * 5.2, .5 + .2 * (i % 3), -1 - np.cos(a) * 5.2)], .045, "#0f1113", 8, gloss=.5)
    s.light((0, 3.0, -.6), "#d8ffd0", 60, .3).light((0, .4, -1.3), "#5dff6a", 10, .5).light((-3.2, 2.2, -3), "#4dff70", 60, .6).light((3.2, 2.2, -3), "#38c8ff", 55, .6).light((0, 4.5, -5.5), "#59ff80", 90, 1).light((0, 2.8, 3.5), "#7fb8ff", 40, .5)
    return s

def plane(s, c, k=1.0, ry=0.0):
    R = rot(0, ry, 0); at = lambda x, y, z: V(*c) + R @ (V(x, y, z) * k); w = "#e3e8ee"; s.group(c, .2)
    s.tube([at(-3.4, .10, 0), at(-3.0, .05, 0), at(-2.2, 0, 0), at(2.0, 0, 0), at(3.0, .12, 0), at(3.8, .32, 0)], np.array([.10, .34, .46, .46, .32, .08]) * k, w, 18, gloss=.5, dent=.01); s.ball(at(-3.36, .08, 0), .17 * k, w, 12, (1.6, 1, 1), R)
    s.sheet(lambda u, v: at(*(-.5 + v * 1.0 + abs(u * 2 - 1) * 1.1 - .2, -.15 + abs(u * 2 - 1) * .22, (u * 2 - 1) * 3.0)), 10, 2, "#cdd4dd", both=True, dent=0); s.sheet(lambda u, v: at(3.0 + v * .55 + u * .55, .25 + u * 1.15, 0), 3, 2, "#3b6fb0", both=True, dent=0); s.sheet(lambda u, v: at(3.0 + v * .4 + abs(u * 2 - 1) * .4, .30, (u * 2 - 1) * 1.1), 4, 1, "#cdd4dd", both=True, dent=0)
    for g in (1, -1): s.tube([at(-.5, -.42, g * 1.2), at(.3, -.42, g * 1.2)], .19 * k, "#aab3bd", 12, gloss=.5)
    for i in range(18):
        for g in (1, -1): s.ball(at(-2.0 + i * .24, .12, g * .445), .055 * k, "#ffdf9a", 7, (.7, 1, .3), R, glow=.45)
    s.sheet(lambda u, v: at(-2.4 + 5.0 * u, -.10 + .07 * v, .464), 6, 1, "#3b6fb0", both=True, dent=0); s.end()

def terminal():
    s = Set("terminal"); x0, x1, z0, z1, H = -7.5, 7.5, -7.0, 3.0, 4.2; q = np.random.default_rng(5)
    for i in range(20):
        for j in range(14): s.box((x0 + (i + .5) * .75, -.012, z0 + (j + .5) * .7143), (.370, .012, .352), srgb("#8d8478") * q.uniform(.86, 1.08), .006, gloss=.75, jit=.01, dent=.001, pop=((0, 0, 0), 0))
    s.box((0, -.04, -2), (7.6, .012, 5.1), "#4a453e", .004, pop=((0, 0, 0), 0))
    s.box((0, .22, z0), (7.5, .22, .10), "#56514b", .02, seg=.6); s.box((0, 3.75, z0), (7.5, .45, .10), "#56514b", .02, seg=.6)
    for x in np.linspace(x0, x1, 9): s.box((x, 1.87, z0), (.075, 1.45, .09), "#3d3a38", .015, seg=.6, pop=((x, 0, z0), .3))
    s.box((0, 2.0, z0), (7.5, .035, .05), "#3d3a38", .01, seg=.8)
    for a, b in (((x1, z0), (x1, z1)), ((x1, z1), (x0, z1)), ((x0, z1), (x0, z0))): s.wall(a, b, H, "#a0927e", holes=((3.2, 4.9, 0, 2.5),) if a == (x1, z0) else ((5.1, 6.8, 0, 2.5),) if b == (x0, z0) else ())
    s.box((0, H + .04, -2), (7.6, .04, 5.1), "#6f675c", .01, seg=1, pop=((0, 0, 0), .05))
    for z in (-5.4, -3.0, -.6, 1.8): s.box((0, H - .10, z), (7.4, .10, .10), "#4a4540", .02, seg=.8); [s.box((x, H - .02, z + 1.2), (1.1, .03, .16), "#fff2d8", .02, glow=.35, seg=.5) for x in (-4.8, -1.6, 1.6, 4.8)]
    def seats(x, z, n, ry=0):
        R = rot(0, ry, 0); at = lambda a, b, c: tuple(V(x, 0, z) + R @ V(a, b, c)); s.group((x, 0, z), .45); s.box(at(0, .36, 0), (n * .30, .022, .04), "#2a2c30", .01, R, gloss=.6)
        for i in range(n): X = (i - (n - 1) / 2) * .60; s.box(at(X, .44, .02), (.255, .045, .24), "#2f3b4c", .035, R, gloss=.3, seg=.2); s.box(at(X, .74, -.23), (.255, .27, .045), "#2f3b4c", .035, R @ rot(-.18), gloss=.3, seg=.2); s.box(at(X + .30, .58, .02), (.018, .018, .19), "#1f2126", .008, R)
        for g in (1, -1): s.box(at(g * (n * .30 - .25), .18, 0), (.03, .18, .03), "#2a2c30", .01, R); s.box(at(g * (n * .30 - .25), .02, 0), (.04, .02, .26), "#2a2c30", .01, R)
        s.end()
    seats(-4.6, -5.6, 5); seats(-.2, -5.9, 5); seats(4.4, -5.7, 5); seats(-5.6, 1.6, 4, 2.8)
    # gate: desk, jet bridge door on the right
    s.group((5.9, 0, -3.4), .5); s.box((5.75, .55, -3.95), (.32, .55, .50), "#5e6b78", .03, gloss=.4, seg=.4); s.box((5.75, 1.12, -3.95), (.38, .03, .56), "#d8cfc0", .015, gloss=.6); s.end()
    [s.box((7.45, 1.28, -2.95 + g * .90), (.09, 1.28, .06), "#d9b23f", .02, seg=.4) for g in (1, -1)]; s.box((7.45, 2.58, -2.95), (.09, .06, .96), "#d9b23f", .02)
    for g in (1, -1): s.box((9.4, 1.3, -2.95 + g * 1.1), (1.9, 1.4, .05), "#8b95a0", .01, seg=.6)
    s.box((9.425, -.03, -2.95), (1.925, .03, 1.1), "#474d55", .01, seg=.6); s.box((9.44, 2.7, -2.95), (1.92, .05, 1.1), "#6b747e", .01, seg=.6); [s.box((8.2 + i * .9, 2.63, -2.95), (.10, .02, .5), "#fff2d8", .01, glow=.4) for i in range(3)]
    s.box((-9.5, 1.3, -2.95), (.05, 1.4, 1.15), "#6b6255", .01, seg=.6); s.box((-8.5, -.03, -2.95), (1.0, .03, 1.1), "#474d55", .01); s.box((-8.52, 2.7, -2.95), (1.0, .05, 1.1), "#6b747e", .01, seg=.6)
    for g in (1, -1): s.box((-8.52, 1.3, -2.95 + g * 1.1), (1.0, 1.4, .05), "#6b6255", .01, seg=.6)
    # hanging sign frame (face is drawn live), bins, planters, tree
    s.group((2.4, 4, -2.6), .7); s.box((2.4, 2.98, -2.6), (.92, .27, .07), "#1d1e21", .04, gloss=.5); [s.box((2.4 + g * .7, 3.7, -2.6), (.018, .48, .018), "#2a2c30", .006) for g in (1, -1)]; s.end()
    s.tree((-6.3, 0, -5.9), 2.7, .85, lights=80, balls=28, seed=6)
    for x, z, h, c in ((-5.5, -5.35, (.17, .13, .15), "#a92b30"), (-6.2, -4.85, (.14, .17, .14), "#2f6b45")): s.gift((x, 0, z), h, c, "#d8ab45", .4, .9)
    for x in (2.05, -2.45): s.group((x, 0, -6.4), .5); s.cyl((x, .22, -6.4), .20, .22, "#4b545c", .24); [s.ball((x + .16 * np.sin(i * 2.4), .52 + .022 * i, -6.4 + .16 * np.cos(i * 2.4)), .11, srgb("#4f7a3a") * q.uniform(.8, 1.2), 7, (.35, 1.5, .5), rot(.5, i * 2.4), sss=.3) for i in range(16)]; s.end()
    s.garland((x0 + .2, 3.42, z0 + .16), (0, 3.42, z0 + .16), .10, 90, r=.06); s.garland((0, 3.42, z0 + .16), (x1 - .2, 3.42, z0 + .16), .10, 90, r=.06)
    # outside: snow, tarmac, a parked plane, lamp posts
    s.sheet(lambda u, w: (-22 + 44 * u, -.9 + .06 * np.sin(u * 30 + w * 9), z0 - .6 - 26 * w), 22, 12, "#c9d5e6", pop=((0, 0, z0), 0), dent=.03); s.box((0, -.86, z0 - 7), (20, .02, 1.8), "#3f4650", .01, seg=2, dent=0)
    plane(s, (-4.5, .55, z0 - 7.2), 1.5, .12); plane(s, (9.0, .2, z0 - 13), 1.4, 2.9)
    for x in (-9, -1.2, 5.6): s.box((x, 1.2, z0 - 4.4), (.05, 2.1, .05), "#2b2f36", .01); s.ball((x, 3.4, z0 - 4.4), .16, "#ffe2a0", 10, glow=.9); s.light((x, 3.1, z0 - 4.3), "#ffd79a", 160, .2)
    for x in (-4.8, -1.6, 1.6, 4.8):
        for z in (-4.2, -1.8, .6): s.light((x, 3.85, z), "#ffdcae", 30, kind="AREA", at=(x, 0, z), area=(2.2, .4))
    s.light((0, 8, z0 - 8), "#8fa9ff", 900, 1.5).light((-5.9, 1.4, -5.2), "#ffb45a", 16, .3).light((9.2, 2.3, -2.9), "#ffe3bb", 26, .2).light((-8.6, 2.2, -2.9), "#ffe3bb", 18, .2)
    dress.terminal(s)
    return s

def vault():
    s = Set("vault"); x0, x1, z0, z1, H = -2.3, 2.3, -7.2, 2.2, 3.1; q = np.random.default_rng(6)
    for i in range(9):
        for j in range(18): s.box((x0 + (i + .5) * .5111, -.012, z0 + (j + .5) * .5222), (.250, .012, .256), srgb("#716a62") * q.uniform(.80, 1.1), .008, gloss=.6, jit=.02, dent=.002, pop=((0, 0, 0), 0))
    s.box((0, -.04, -2.5), (2.4, .012, 4.8), "#38342f", .004, pop=((0, 0, 0), 0)); s.wall((x0, z0), (x1, z0), H, "#6e6558", holes=((1.45, 3.15, 0, 2.35),)); s.wall((x1, z0), (x1, z1), H, "#6e6558"); s.wall((x1, z1), (x0, z1), H, "#6e6558"); s.wall((x0, z1), (x0, z0), H, "#6e6558"); s.box((0, H + .04, -2.5), (2.4, .04, 4.8), "#3b362f", .01, seg=.6, pop=((0, 0, 0), .05))
    for g in (1, -1):
        for z in np.arange(-6.6, 1.6, 1.55):
            s.group((g * 1.95, 0, z), .3 + .03 * abs(z)); X = g * 1.94
            for a in (-.74, .74): s.box((X - g * .29, 1.32, z + a), (.028, 1.32, .028), "#4d3a29", .008, grain=1, seg=.6); s.box((X + g * .28, 1.32, z + a), (.028, 1.32, .028), "#4d3a29", .008, grain=1, seg=.6)
            for y in (.28, 1.02, 1.76, 2.50): s.box((X, y, z), (.33, .024, .76), "#5c442f", .010, grain=2, seg=.5)
            for y in (.305, 1.045, 1.785):
                p = z - .70
                while p < z + .55:
                    w = q.uniform(.12, .22); h = q.uniform(.12, .30); s.box((X - g * q.uniform(0, .08), y + h, p + w), (.23, h, w * .94), srgb("#a97c4c") * q.uniform(.82, 1.12), .012, rot(0, q.uniform(-.06, .06)), gloss=.05, dent=.006, seg=.3); s.box((X - g * .19, y + h, p + w), (.09, h + .003, .022), "#8a6236", .003, dent=0) if q.uniform() < .5 else None; p += w * 2 + .02
            s.end()
    # pedestal for the two most important boxes
    s.group((0, 0, -3.3), .5); s.cyl((0, .30, -3.3), .36, .30, "#4f4a55", .30, .03, 28, gloss=.5); s.cyl((0, .62, -3.3), .38, .03, "#80788a", b=.012, seg=28, gloss=.7); s.turn((0, .59, -3.3), [(.382, -.010), (.390, 0), (.382, .010)], "#ffcf5a", 28, glow=.7); s.end()
    s.group((0, 0, z0), .3); [s.box((g * .90, 1.18, z0), (.07, 1.18, .10), "#3b3f45", .02, seg=.4, gloss=.5) for g in (1, -1)]; s.box((0, 2.42, z0), (.97, .07, .10), "#3b3f45", .02, gloss=.5); s.end()
    s.sheet(lambda u, w: (-8 + 16 * u, -.02, z0 - .1 - 12 * w), 12, 8, "#b9c6da", pop=((0, 0, z0), 0), dent=.02); s.box((0, -.01, z0 - 2.4), (7, .012, 1.2), "#4a505a", .005, dent=0); plane(s, (1.0, 2.2, z0 - 7.5), .8, .5)
    for z in (-5.6, -2.9, -.2): s.box((0, H - .02, z), (.30, .025, .08), "#ffd9a0", .015, glow=.35); s.light((0, H - .12, z), "#ffc98a", 17, .12)
    s.light((0, 1.9, -3.3), "#ffd27a", 11, .15).light((0, 3.5, z0 - 3), "#93abff", 220, .5).light((-1.5, .35, -1), "#ff3a2a", 2.5, .2).light((1.5, .5, -4.6), "#ff3a2a", 2.5, .2)
    dress.vault(s)
    return s

def living():
    s = Set("living"); H = 2.8; x0, x1, z0, z1 = -3.4, 3.4, -3.4, 2.4
    shell(s, x0, x1, z0, z1, H, "#b8945f", holes_back=((2.05, 3.25, 1.0, 2.16), (5.55, 6.50, 0, 2.10)), floor="#6b3f22")
    s.window((-.75, 1.58, z0), 1.20, 1.16); night_out(s, z0 - .1, -5.5, 4)
    # fireplace on the back wall, left
    F = -2.45; s.group((F, 0, z0), .35); q = np.random.default_rng(9)
    for r in range(17):
        for i in range(8):
            x = F - .75 + (i + .5 * (r % 2)) * .20; y = .07 + r * .083
            if abs(x - F) < .40 and y < .80: continue
            if abs(x - F) > .78: continue
            s.box((x, y, z0 + .20), (.095, .038, .17), srgb("#8a5a42") * q.uniform(.72, 1.15), .012, gloss=.05, jit=.04, dent=.005)
    s.box((F, .72, z0 + .10), (.76, .72, .06), "#3a241a", .01, seg=.4); s.box((F, .42, z0 + .13), (.40, .42, .02), "#140d0a", .005, seg=.2); s.box((F, 1.50, z0 + .24), (.90, .045, .23), WOOD, .016, grain=0, gloss=.25, seg=.3); s.box((F, .03, z0 + .50), (.86, .03, .30), "#6e5f52", .014, seg=.3)
    [s.box((F + g * .40, .42, z0 + .30), (.03, .40, .10), "#5e3b2b", .01) for g in (1, -1)]
    for i, (dx, y, a) in enumerate(((-.10, .12, .3), (.12, .13, -.25), (0, .21, .1))): s.cyl((F + dx, y, z0 + .28), .045, .20, "#4a2f1e", R=rot(0, a, np.pi / 2), seg=12)
    s.end()
    for i in range(3): X = F - .5 + i * .5; s.group((X, 1.44, z0 + .5), .8); s.tube([(X, 1.42, z0 + .485), (X, 1.24, z0 + .49), (X + .01, 1.14, z0 + .495), (X + .085, 1.09, z0 + .50)], [.052, .050, .052, .040], ("#a5282c", "#2f6b45", "#a5282c")[i], 10, knit=1, gloss=0); s.ball((X + .10, 1.088, z0 + .50), .040, "#f0e8dc", 10, knit=1); s.cyl((X, 1.44, z0 + .485), .060, .032, "#f0e8dc", b=.014, seg=12, knit=1); s.end()
    s.garland((F - .9, 1.575, z0 + .36), (F + .9, 1.575, z0 + .36), .03, 36); [s.cyl((F + x, 1.61, z0 + .22), .022, .07, "#efe6d2", seg=10) or s.ball((F + x, 1.70, z0 + .22), .011, "#ffd27a", 8, (1, 1.8, 1), sss=.5, glow=1) for x in (-.6, .6, .72)]
    # the tree and its presents
    s.tree((.98, 0, -2.45), 2.35, .82, lights=110, balls=40, seed=2, dens=1.35)
    for x, z, h, c, r in ((.38, -1.72, (.12, .09, .11), "#3d5a8a", "#e0e4ea"), (1.72, -2.05, (.15, .16, .14), "#a92b30", "#d8ab45"), (1.62, -1.62, (.10, .07, .12), "#7a4a8a", "#d8ab45")): s.gift((x, 0, z), h, c, r, .3 + x, 1.0)
    # couch (right), side table, lamp, bookcase
    s.group((2.45, 0, -.6), .35); k = dict(knit=.9, gloss=.02, seg=.2, dent=.012); C = "#3d5877"
    s.box((2.50, .20, -.55), (.44, .13, .98), C, .06, **k); s.box((2.92, .56, -.55), (.13, .42, .98), C, .11, **k)
    for z in (-1.52, .42): s.box((2.50, .36, z), (.45, .25, .11), C, .10, **k)
    for z in (-1.0, -.10): s.box((2.42, .385, z), (.36, .085, .435), srgb(C) * 1.1, .06, **k); s.box((2.74, .66, z), (.10, .22, .42), srgb(C) * 1.06, .08, R=rot(0, 0, -.12), **k)
    s.box((2.58, .58, .22), (.07, .17, .17), "#c0572f", .06, rot(.2, .3, -.3), knit=1, gloss=0, seg=.1); s.end()
    s.sheet(lambda u, w: (2.10 + .9 * u, .62 + .01 * np.sin(w * 30) - .42 * max(0, .18 - u) * 3 - max(0, u - .88) * 2, .30 + .26 * w), 14, 6, "#a14a2e", both=True, knit=1, gloss=0, pop=((2.5, 0, .4), .5))
    s.group((2.75, 0, -1.95), .45); s.cyl((2.78, .50, -2.0), .25, .02, WOOD, seg=22, gloss=.3); s.cyl((2.78, .25, -2.0), .03, .24, DARK, seg=10); s.cyl((2.78, .02, -2.0), .16, .02, DARK, seg=16); s.end(); s.lamp((2.78, .52, -2.0), .50, R=.17)
    shelf(s, (-3.22, 0, -1.3), 1.5, 2.0, .28, 5, 5, face="x"); armchair(s, (-2.75, 0, .75), 1.45, "#8a3d38", pillow="#c9a24a")
    rug(s, (.0, .0, -.75), 1.65, 1.10, ("#7c2f2a", "#c79a55", "#8a3b2e", "#335046", "#c79a55", "#7c2f2a"), 0)
    s.group((-1.15, 0, .2), .6); s.end()
    # doorway at the right of the back wall, hallway behind
    D = 2.62; s.group((D, 0, z0), .3); [s.box((D + g * .52, 1.05, z0 + .01), (.055, 1.05, .085), WOOD, .014, grain=1, seg=.4) for g in (1, -1)]; s.box((D, 2.15, z0 + .01), (.58, .055, .085), WOOD, .014, grain=0); s.end(); s.garland((D - .6, 2.26, z0 + .12), (D + .6, 2.26, z0 + .12), .05, 24)
    s.box((D, 1.2, z0 - 1.5), (1.0, 1.4, .05), "#8a6a44", .01, seg=.4); s.box((D + 1.0, 1.2, z0 - .8), (.05, 1.4, .8), "#8a6a44", .01, seg=.4); s.box((D - 1.0, 1.2, z0 - .8), (.05, 1.4, .8), "#8a6a44", .01, seg=.4); s.planks(D - 1, D + 1, z0 - 1.5, z0, w=.18, col="#5f3a20")
    s.bulbs((x0 + .1, 2.5, z0 + .12), (1.9, 2.5, z0 + .12), .08, 26); s.bulbs((x0 + .1, 2.48, z0 + .2), (x0 + .1, 2.48, 2), .10, 22); s.bulbs((x1 - .1, 2.48, z0 + .2), (x1 - .1, 2.48, 2), .10, 22)
    s.group((-.75, .6, z0), .5); [s.box((x, 1.65, z0 + .065), (.16, .20, .016), WOOD, .01) or s.box((x, 1.65, z0 + .082), (.125, .165, .008), c, .004) for x, c in ((-1.62 + .15, "#c9d3da"),)]; s.end()
    s.light((F, .30, z0 + .55), "#ff8a3a", 24, .12).light((F, .55, z0 + .85), "#ff9a4a", 14, .2).light((2.78, .90, -2.0), "#ffb666", 13, .09).light((.4, 2.45, -.4), "#ffca90", 42, .25).light((.95, 1.2, -1.45), "#ffb45a", 13, .3).light((.95, 2.0, -1.7), "#ffb45a", 9, .3)
    s.light((-.75, 1.8, z0 - .8), "#86a6ff", 60, kind="AREA", at=(-.3, .5, 0), area=(1.7, 1.5)).light((0, 4, -9), "#7f9dff", 260, .6).light((0, 2.2, 1.6), "#ffc080", 12, .3).light((D, 2.1, z0 - .8), "#ffcf96", 9, .1)
    dress.living(s)
    return s

def hill():
    s = Set("hill")
    def h(x, z): r = np.hypot(x, z + 1); return -.02 + .18 * np.sin(x * .35) * np.cos(z * .3) * min(1, max(0, (r - 3) / 5)) + max(0, r - 6) ** 1.35 * .085
    s.sheet(lambda u, w: (lambda r, a: (np.sin(a) * r, h(np.sin(a) * r, -1 + np.cos(a) * r), -1 + np.cos(a) * r))(0.02 + 24 * w ** 1.7, -u * 2 * np.pi), 56, 22, "#e6edf8", sss=.35, dent=.012, pop=((0, 0, 0), 0))
    q = np.random.default_rng(3)
    for i in range(34):
        a = q.uniform(-np.pi, np.pi); r = q.uniform(5.2, 15); x, z = np.sin(a) * r, -1 - np.cos(a) * r
        if abs(a) < .32 and r < 9: continue
        lit = r < 8.5; s.tree((x, h(x, z) - .1, z), q.uniform(2.2, 4.4), q.uniform(.7, 1.25), lights=34 if lit else 0, balls=0, star=False, pot=False, snow=1, col="#28473f", seed=i, dens=.62 if lit else .34, glow=.57)
    for g in (1, -1): T = (g * 2.9, h(g * 2.9, -3.4), -3.4); s.tree(T, 2.6, .85, lights=90, balls=26, seed=8 + g, pot=False, snow=1, dens=1.1)
    for i in range(7):   # a sleepy village down the hill
        a = -1.2 + i * .4; r = 17 + 2 * (i % 2); x, z = np.sin(a) * r, -1 - np.cos(a) * r; y = h(x, z) - .3; R = rot(0, -a, 0); s.box((x, y + .8, z), (.9, .8, .7), ("#7a4a32", "#5d6a78", "#8a6a44")[i % 3], .05, R); s.sheet(lambda u, w: tuple(V(x, y + 1.55 + .9 * (1 - abs(2 * u - 1)), z) + R @ V((2 * u - 1) * 1.15, 0, (2 * w - 1) * .95)), 2, 1, "#edf2fb", both=True); [s.box(V(x, y + .85, z) + R @ V(dx, 0, .72), (.18, .22, .02), "#ffcf7a", .02, R, glow=.8) for dx in (-.4, .4)]
    for x, z, sz, c in ((-1.15, -2.5, .20, "#a92b30"), (-1.55, -2.2, .14, "#2f6b45"), (1.25, -2.45, .18, "#3d5a8a"), (1.62, -2.1, .13, "#c9a24a")): s.gift((x, h(x, z) - .02, z), (sz, sz * .8, sz), c, ("#d8ab45", "#c33b36")[c == "#c9a24a"], x, .9)
    s.light((-6, 9, 4), "#a9bfff", 1500, 1.2).light((0, 2.6, -1.2), "#ffd9a0", 36, .5).light((-2.9, 1.4, -2.4), "#ffb45a", 26, .4).light((2.9, 1.4, -2.4), "#ffb45a", 26, .4).light((0, 14, -14), "#8fa9ff", 2600, 2)
    dress.hill(s, h)
    return s

def theater():
    """the curtain call: a little gilded theater. The stage is at y 0; the seats stand on a floor F below it"""
    s = Set("theater"); q = np.random.default_rng(12); F = -.35; RED, DEEP, GILT, CREAM = "#8e2025", "#5d1519", "#cf9a35", "#d9c49a"; none = ((0, 0, 0), 0)
    s.planks(-3.5, 3.5, -4.5, -1.0, w=.25, col="#95653a", gloss=.45)
    # the lip of the stage, with shells for the footlights
    s.group((0, F, -1.0), .10); s.box((0, F / 2 - .01, -1.0), (3.5, -F / 2 - .01, .03), "#7a4a28", .008, seg=.5, grain=0); s.box((0, -.012, -.985), (3.5, .024, .05), GILT, .012, seg=.6, gloss=.7); s.box((0, F + .03, -.965), (3.5, .03, .03), GILT, .010, seg=.6, gloss=.7)
    for i in range(12): x = -3.2 + i * .582; s.box((x, F / 2 - .01, -.965), (.21, .085, .012), RED, .006, gloss=.2); s.ball((x, F / 2 - .01, -.952), .028, GILT, 10, (1, 1, .5), gloss=.8)
    s.end()
    for i in range(9):
        x = -2.8 + i * .70; s.group((x, 0, -1.03), .55 + .03 * i)
        for k in range(5): a = (k - 2) * .42; s.ball((x + np.sin(a) * .062, .028 + np.cos(a) * .040, -1.005), .040, GILT, 9, (.55, 1.25, .30), rot(0, 0, -a), gloss=.7)
        s.ball((x, .034, -1.055), .026, "#ffe2a4", 9, glow=.75, emit=0); s.end()
    # the great arch
    for g in (1, -1):
        s.group((g * 3.12, 0, -1.10), .15); s.box((g * 3.12, F / 2 + .09, -1.10), (.27, .27, .24), CREAM, .02, seg=.3); s.turn((g * 3.12, .20, -1.10), [(.235, 0), (.250, .03), (.235, .07), (.195, .10), (.185, .16), (.178, 1.2), (.168, 2.35), (.180, 2.42), (.205, 2.46), (.165, 2.50), (.200, 2.60), (.265, 2.70), (.265, 2.76), (1e-3, 2.76)], CREAM, 26, gloss=.35)
        for y in (.27, 2.62): s.turn((g * 3.12, y, -1.10), [(.232, -.02), (.258, 0), (.232, .02)], GILT, 26, gloss=.8)
        for k in range(20):   # a gilded vine climbs each pillar
            f = k / 19; a = f * 9.4 + (0 if g > 0 else np.pi); y = .45 + f * 1.95; s.ball((g * 3.12 + np.sin(a) * .185, y, -1.10 + np.cos(a) * .185), .036, GILT, 7, (.5, 1.2, .9), rot(0, a, .7), gloss=.8)
        s.end()
    s.group((0, 3.1, -1.10), .25); s.box((0, 3.12, -1.10), (3.45, .17, .24), CREAM, .03, seg=.45, gloss=.3); s.box((0, 3.32, -1.08), (3.55, .045, .29), GILT, .02, seg=.6, gloss=.8); s.box((0, 2.945, -.90), (3.35, .022, .05), GILT, .010, seg=.6, gloss=.8)
    # a gilded ear of corn between two bows, right in the middle
    s.ball((0, 3.30, -.84), .30, DEEP, 26, (1.25, 1, .22), gloss=.4); s.turn((0, 3.30, -.80), [(.345, -.022), (.385, 0), (.345, .022)], GILT, 30, rot(np.pi / 2, 0, 0) @ np.diag([1.0, 1, 1]).astype(np.float32), gloss=.8)
    for i in range(9):
        for j in range(7): v = i / 8; w = np.sin((v * .86 + .10) * np.pi) ** .6 * .105; u = (j - 3) / 3; s.ball((u * w, 3.12 + v * .34, -.755 - .035 * u * u), .021, "#e9b43c", 7, (1, .95, .7), gloss=.7, jit=.1)
    for g in (1, -1): s.ball((g * .10, 3.16, -.750), .125, "#7f9a4a", 10, (.42, 1.25, .30), rot(0, 0, -g * .42), gloss=.5); s.bow((g * .62, 3.18, -.80), .15, GILT)
    s.end(); s.garland((-3.0, 2.98, -.84), (-.5, 2.98, -.84), .13, 27, pop=((-1.7, 3.0, -.9), .5)); s.garland((.5, 2.98, -.84), (3.0, 2.98, -.84), .13, 27, pop=((1.7, 3.0, -.9), .5))
    # red velvet along the top, and tied back at the sides
    def swag(u, w): k = (u * 6) % 1; d = .26 + .28 * 4 * k * (1 - k); return (-2.98 + 5.96 * u, 2.97 - w * d, -1.24 + .045 * np.sin(w * 15 + 1.5 * np.cos(k * 6.28)) + .06 * w)
    s.sheet(lambda u, w: swag(1 - u, w), 84, 11, RED, knit=.45, gloss=.10, sss=.1, dent=.004, pop=((0, 3.0, -1.2), .3))
    for i in range(73): u = i / 72; x, y, z = swag(min(u, .9999), 1.0); s.ball((x, y - .018, z + .004), .026, GILT, 5, (.8, 1.5, .8), gloss=.6, pop=((0, 3.0, -1.2), .3))
    for i in range(1, 6): s.ball((-2.98 + 5.96 * i / 6, 2.72, -1.17), .055, GILT, 10, (.7, 1.6, .7), gloss=.7, pop=((0, 3.0, -1.2), .3))
    for g in (1, -1):
        def leg(u, w, g=g): t = 1 - w; pin = np.exp(-((t - .40) / .16) ** 2); inner = 2.10 + .62 * pin + .10 * t; x = 3.0 - (3.0 - inner) * u; return (g * x, 2.92 * (1 - w) + .01, -1.42 + .070 * np.sin(u * 27 + w * 1.5) * (1 - .55 * pin) - .12 * u * (1 - pin) + .05 * pin)
        s.sheet(leg if g < 0 else (lambda u, w, g=g: leg(1 - u, w, g)), 42, 13, RED, both=True, knit=.45, gloss=.10, sss=.1, dent=.004, pop=((g * 3, 0, -1.4), .35)); s.tube([(g * (3.02 - .30 * f), 1.17 - .10 * np.sin(f * 3.14), -1.36 + .08 * np.sin(f * 3.14)) for f in np.linspace(0, 1, 7)], .026, GILT, 7, gloss=.7, pop=((g * 3, 1, -1.4), .5)); s.ball((g * 2.74, 1.02, -1.29), .045, GILT, 9, (.8, 1.9, .8), gloss=.7, pop=((g * 3, 1, -1.4), .5))
    # behind it all: a velvet night full of stars, a snowy hill cut from board, two trees
    s.sheet(lambda u, w: (3.45 - 6.9 * u, 3.72 * (1 - w), -4.42 + .075 * np.sin(u * 66 + .8 * np.sin(w * 3)) * (.55 + .45 * w)), 110, 6, "#26396f", knit=.45, gloss=.12, dent=.004, pop=((0, 0, -4.4), .15))
    # dark velvet closes off the wings and the flies
    for g in (1, -1): s.sheet(lambda u, w, g=g: (g * (3.46 + .035 * np.sin(u * 60)), 4.12 * (1 - w), -1.16 - 3.3 * (u if g > 0 else 1 - u)), 60, 5, "#3b1a22", knit=.45, gloss=.08, dent=.004, pop=((g * 3.4, 0, -2.6), .1))
    s.sheet(lambda u, w: (3.46 - 6.92 * u, 4.12 - (1.30 + .05 * np.cos(u * 50)) * w, -2.86 + .040 * np.sin(u * 84)), 120, 4, "#1d2b57", knit=.45, gloss=.10, dent=.004, pop=((0, 4, -2.8), .2)); s.tube([(-3.44 + 6.88 * k / 60, 2.80 - .05 * np.cos((1 - k / 60) * 50), -2.835 + .040 * np.sin((1 - k / 60) * 84)) for k in range(61)], .018, GILT, 5, gloss=.7, pop=((0, 4, -2.8), .2))
    for i in range(46):
        x, y = q.uniform(-3.2, 3.2), 1.15 + 1.95 * q.uniform() ** .8; r = q.uniform(.016, .040); s.ball((x, y, -4.31), r, "#ffe3a0", 6, (1, 1, .4), glow=.8, pop=((x, y, -4.3), .7 + .4 * q.uniform()))
    s.group((1.65, 2.35, -4.3), .6); s.ball((1.65, 2.38, -4.30), .30, "#ffe9b8", 24, (1, 1, .18), glow=.62); s.end()
    for k, (z, c, a, y0) in enumerate(((-4.22, "#a9bbdf", 1.7, .62), (-4.06, "#ccd8ee", 0, .36))):
        P = [(-3.45 + 6.9 * i / 60, y0 + .16 * np.sin(i * .16 + a) + .07 * np.sin(i * .37 + a * 2)) for i in range(61)]; s.sheet(lambda u, w, P=P, z=z: (P[60 - int(round(u * 60))][0], P[60 - int(round(u * 60))][1] * (1 - w), z), 60, 2, c, sss=.3, dent=.004, glow=(.10, .16)[k], emit=0, pop=((0, 0, z), .25 + .1 * k)); s.tube([(x, y, z) for x, y in P[::2]], .026, "#eef3fc", 6, sss=.3, pop=((0, 0, z), .25 + .1 * k))
    for x, y, w, c in ((-1.35, .40, .13, "#8a4a33"), (-.92, .36, .10, "#5f6f8a"), (.55, .33, .12, "#7c3b36"), (.98, .37, .10, "#7a6a4a"), (1.42, .42, .12, "#4f6a5a")):   # a sleepy village
        s.group((x, y, -4.13), .55 + .1 * abs(x)); s.box((x, y + w * .55, -4.13), (w, w * .75, .035), c, .008, seg=.1); [s.box((x + g * w * .52, y + w * 1.55, -4.115), (w * .70, w * .13, .05), "#dfe7f5", .010, rot(0, 0, -g * .62), seg=.1, sss=.3) for g in (1, -1)]
        [s.box((x + g * w * .45, y + w * .62, -4.092), (w * .20, w * .26, .006), "#ffd27a", .003, glow=.8, emit=0) for g in (1, -1)]; s.end()
    for g, h, sd in ((1, 1.95, 21), (-1, 2.15, 22)): s.tree((g * 2.62, 0, -3.62), h, .62, lights=30, balls=14, seed=sd, dens=.40, snow=0)
    for x, z, h, c in ((-2.05, -3.80, (.17, .13, .15), "#a92b30"), (-2.95, -3.10, (.13, .16, .13), "#2f6b45"), (2.05, -3.86, (.16, .12, .16), "#3d5a8a"), (2.98, -3.12, (.14, .14, .13), "#a92b30"), (2.22, -3.55, (.10, .09, .10), "#2f6b45")): s.gift((x, 0, z), h, c, ry=x, delay=.75)
    # the hall: carpet, walls, two boxes with a lamp each, a chandelier
    s.box((0, F - .03, 1.7), (4.7, .03, 2.75), "#6b2024", .01, seg=.6, knit=.9, gloss=0, pop=none); H = 4.0; WL = "#6e3430"
    for g in (1, -1):
        s.wall(*(((4.7, -1.05), (4.7, 4.4)) if g > 0 else ((-4.7, 4.4), (-4.7, -1.05))), H, WL, y0=F); s.box((g * 4.05, H / 2 - .2, -1.05), (.62, H / 2 + .2, .05), WL, .01, seg=.4, dent=.01, pop=((g * 4, 0, -1), .05)); s.box((g * 4.63, F + .52, 1.7), (.03, .03, 2.7), GILT, .01, seg=.6, gloss=.7, pop=((g * 4.6, 0, 1.7), .1))
        for z in (.35, 2.35):
            s.group((g * 4.65, .95, z), .35); s.turn((g * 4.62, 1.02, z), [(.10, -.30), (.30, -.24), (.52, -.10), (.60, 0), (.60, .36), (.625, .39), (.60, .42), (.55, .42)], CREAM, 20, gloss=.3); s.turn((g * 4.62, 1.02, z), [(.60, .0), (.625, .015), (.60, .03)], GILT, 20, gloss=.8)
            for k in range(7): a = -np.pi / 2 * g + (k - 3) * .40; s.ball((g * 4.62 + np.sin(a) * .605, 1.20, z + np.cos(a) * .605), .055, RED, 9, (1.3, 1.5, .5), rot(0, a, 0), knit=.5); s.ball((g * 4.62 + np.sin(a + .2) * .61, 1.30, z + np.cos(a + .2) * .61), .022, GILT, 7, gloss=.8)
            for e in (-.52, .52): s.sheet(lambda u, w, e=e: (g * 4.60 - g * (.02 + .03 * np.sin(u * 24)), 2.95 - 1.55 * w, z + e + (u - .5) * (.34 - .16 * np.sin(w * 3.1))), 20, 6, RED, both=True, knit=.45, dent=.004)
            s.box((g * 4.60, 3.02, z), (.06, .08, .80), GILT, .02, seg=.4, gloss=.7); s.end(); s.lamp((g * 4.45, 1.36, z), .26, R=.09); s.light((g * 4.25, 1.75, z), "#ffb860", 7, .10)
    s.wall((4.7, 4.4), (-4.7, 4.4), H, WL, y0=F); s.box((0, H + .03, 1.7), (4.8, .04, 2.8), "#4a2a26", .01, seg=.7, dent=.01, pop=none); s.box((0, 3.68, -1.02), (4.6, .34, .05), WL, .01, seg=.5, dent=.01, pop=none)
    s.group((0, 3.9, 1.5), .5); s.cyl((0, 3.72, 1.5), .012, .28, GILT, seg=8); s.turn((0, 3.40, 1.5), [(1e-3, -.10), (.05, -.08), (.07, 0), (.03, .06), (.06, .12), (1e-3, .14)], GILT, 16, gloss=.8)
    for k in range(10): a = k * .6283; X, Z = np.sin(a) * .46, 1.5 + np.cos(a) * .46; s.tube([(np.sin(a) * .05, 3.38, 1.5 + np.cos(a) * .05), (np.sin(a) * .26, 3.30, 1.5 + np.cos(a) * .26), (X, 3.40, Z)], .011, GILT, 5, gloss=.8); s.cyl((X, 3.44, Z), .012, .035, "#efe6d0", seg=8, b=.003); s.ball((X, 3.50, Z), .020, "#ffe2a4", 8, (.8, 1.5, .8), glow=.9)
    s.end()
    # velvet seats, and quiet people at the back
    def seat(x, z, y=F): s.group((x, y, z), .4 + .04 * abs(x)); k = dict(knit=.6, gloss=.08); s.box((x, y + .42, z), (.235, .060, .225), RED, .035, seg=.30, **k); s.box((x, y + .74, z + .235), (.235, .30, .050), RED, .040, rot(.10, 0, 0), seg=.32, **k); s.box((x, y + 1.05, z + .27), (.20, .028, .036), GILT, .015, gloss=.7); [s.box((x + g * .275, y + .30, z + .02), (.026, .30, .21), "#5b3420", .015, seg=.3, gloss=.3) for g in (1, -1)]; s.end()
    for x in (-2.76, -2.10, -1.44, -.80, .80, 1.44, 2.10, 2.76): seat(x, .62)
    for r, z in ((0, 1.75), (1, 2.75)):
        s.box((0, F + .06 + .06 * r, z + .55 * (r + 1)), (4.6, .06 + .06 * r, .95), "#5d1c20", .01, seg=.7, knit=.9, pop=none)
        for i in range(9): x = (i - 4) * .74 + (.37 if r else 0); seat(x, z, F + .12 * (r + 1))
        for i in range(9):   # snow people, ginger people, bears
            x = (i - 4) * .74 + (.37 if r else 0); y = F + .12 * (r + 1) + .48; kind = (i * 5 + r * 3) % 4
            if (i + r) % 5 == 4: continue
            c = ("#ccd5e2", "#8f5527", "#6f4526", "#2f6b45")[kind]; s.group((x, y, z), .7 + .05 * i); s.ball((x, y + .22, z), .21, c, 10, (1, 1.15, .8), knit=(0, 0, .5, .8)[kind], sss=.4 if kind == 0 else 0); hy = y + .60; hc = c if kind != 3 else "#c98d69"; s.ball((x, hy, z), .155, hc, 12, (1, 1, .9 if kind != 1 else .6), knit=.5 if kind == 2 else 0, sss=.4 if kind == 0 else 0)
            [s.ball((x + g * .055, hy + .03, z - (.136 if kind != 1 else .09)), .017, "#23262b", 7, gloss=.8) for g in (1, -1)]; s.ball((x, hy - .01, z - (.15 if kind != 1 else .095)), .022, ("#d9702a", "#e6ddcd", "#23262b", "#cf7d68")[kind], 8, (1, 1, 2.6 if kind == 0 else 1), gloss=.4)
            if kind == 0: s.cyl((x, hy + .15, z), .16, .010, "#23262b", seg=16); s.cyl((x, hy + .24, z), .10, .085, "#23262b", seg=16); s.turn((x, hy + .175, z), [(.103, -.016), (.106, 0), (.103, .016)], "#b23a3a", 16)
            if kind == 2: [s.ball((x + g * .11, hy + .125, z), .055, c, 9, (1, 1, .6), knit=.5) for g in (1, -1)]
            if kind == 3: s.turn((x, hy + .08, z), [(.140, 0), (.120, .08), (.06, .22), (.015, .34)], "#2f6b45", 14, knit=.8); s.ball((x, hy + .43, z), .028, GILT, 8, gloss=.8); s.turn((x, hy + .08, z), [(.140, -.022), (.165, 0), (.140, .022)], "#e6ddcd", 14, knit=1)
            if kind == 1: s.tube([(x - .06, hy - .055, z - .092), (x, hy - .080, z - .098), (x + .06, hy - .055, z - .092)], .008, "#e6ddcd", 5)
            [s.tube([(x + g * .16, y + .33, z - .02), (x + g * .20, y + .24, z - .14), (x + g * .05, y + .30, z - .24)], .040, c, 5) for g in (1, -1)]; s.end()
    # light: a warm wash from the front, footlights, blue from above the backdrop, the chandelier
    s.light((-1.8, 3.3, 1.2), "#ffd9a4", 150, .30, "SPOT", at=(-.4, .2, -2.6), area=(1.25, 1)).light((1.8, 3.3, 1.2), "#ffcf96", 150, .30, "SPOT", at=(.4, .2, -2.6), area=(1.25, 1)).light((0, 2.75, -1.7), "#ffc27a", 24, .25).light((-1.2, 3.0, -3.45), "#6f8cff", 11, .4).light((1.2, 3.0, -3.45), "#6f8cff", 11, .4).light((0, 3.15, 1.5), "#ffc988", 34, .30).light((0, 3.3, 3.4), "#ffb870", 9, .3)
    for x in (-2.4, -.8, .8, 2.4): s.light((x, .10, -1.13), "#ffc060", 3.4, .08)
    return s

ALL = dict(office=(office, 1024), kitchen=(kitchen, 1024), cyber=(cyber, 1024), terminal=(terminal, 1024), vault=(vault, 1024), living=(living, 1024), hill=(hill, 1024), theater=(theater, 1024))
# where a viewer's head can be (x, y, z ranges): the marks of the scenes played there, and a good step to every side
EYES = dict(office=((-1.7, 1.8), (.1, 2.5), (-1.5, 2.0)), kitchen=((-2.0, 2.3), (.1, 2.5), (-1.4, 2.0)), terminal=((.5, 4.1), (.1, 2.7), (-2.7, 1.4)), vault=((-1.4, 1.4), (.1, 2.6), (-2.4, 1.0)), living=((-2.6, 1.8), (.1, 2.5), (-1.5, 1.9)), hill=((-1.9, 1.9), (.1, 2.8), (-1.9, 2.4)), cyber=((-1.8, 1.8), (.1, 2.6), (-1.7, 1.9)), theater=((-1.8, 1.8), (-.25, 2.3), (-1.0, 2.2)))
if __name__ == "__main__":
    out, final, draft, shape = sys.argv[1], "--final" in sys.argv, "--draft" in sys.argv, "--shape" in sys.argv; names = [a for a in sys.argv[2:] if a[0] != "-"] or list(ALL)
    for n in names:
        f, r = ALL[n]; w = f(); w.eyes = EYES.get(n); w.bake(out, r * 3 // 2 if final else r * 3 // 4 if draft else r, 24 if final else 8 if draft else 16, shape_only=shape)   # --shape: new shapes' colours on the light that is already there
