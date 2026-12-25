"""What stands behind the viewer: turn around in any of the rooms and somebody lives there.
Pictures, posters, the toy train and the suitcases on the belt are added live (decor.js)."""
import numpy as np
from sdf import V, srgb, rot
from kit import rng

WOOD, DARK, BRASS, CREAM, RED, GREEN, COAL = "#6d4526", "#4a2d1a", "#c79a45", "#ddd0b4", "#a92b30", "#2f6b45", "#1f1d1e"

class Place:
    """furniture in its own space (its front looks toward +z), then stood in the room and turned by ry"""
    def __init__(p, s, c, ry=0.0, delay=.4): p.s, p.c, p.R = s, V(*c), rot(0, ry, 0); p.ry = ry; s.group(c, delay)
    def at(p, x, y, z): return tuple(p.c + p.R @ V(x, y, z))
    def r(p, R): return p.R if R is None else p.R @ R
    def box(p, c, h, col, r=.012, R=None, **k): p.s.box(p.at(*c), h, col, r, p.r(R), **{**k, "plain": k.get("dent") == 0}); return p
    def cyl(p, c, r, h, col, r2=None, b=.008, seg=16, R=None, **k): p.s.cyl(p.at(*c), r, h, col, r2, b, seg, R=p.r(R), **k); return p
    def disc(p, c, r, h, col, seg=9, R=None, **k): p.s.turn(p.at(*c), [(r, -h), (r, h), (1e-4, h)], col, seg, p.r(R), **{"dent": 0, **k}); return p
    def turn(p, c, prof, col, seg=16, R=None, **k): p.s.turn(p.at(*c), prof, col, seg, p.r(R), **k); return p
    def ball(p, c, r, col, seg=10, sq=(1, 1, 1), R=None, **k): p.s.ball(p.at(*c), r, col, seg, sq, p.r(R), **k); return p
    def tube(p, pts, r, col, seg=7, **k): p.s.tube([p.at(*q) for q in pts], r, col, seg, **k); return p
    def sheet(p, f, nu, nv, col, **k): p.s.sheet(lambda u, w: p.at(*f(u, w)), nu, nv, col, **k); return p
    def end(p): p.s.end(); return p

def behind(f):
    """everything built inside goes into the part of the set that is only drawn when somebody turns around"""
    def g(s, *a): s.part = 1; f(s, *a); s.part = 0
    return g

FLAT = rot(np.pi / 2)   # a turned shape that faces the room instead of the ceiling

def frame(p, x, y, w, h, col=WOOD, z=.018, b=.030): p.box((x, y, z), (w / 2 + b, h / 2 + b, .016), col, .011, gloss=.3, dent=.003); return p
def candle(p, x, y, z, h=.12, r=.019): p.cyl((x, y + h / 2, z), r, h / 2, "#e2d6bc", seg=10, sss=.4); p.ball((x, y + h + .018, z), .0105, "#ffd27a", 8, (1, 1.8, 1), sss=.5, glow=1); return p
def parcel(s, p, x, y, z, h, col, rib, ry=0.0): s.gift(p.at(x, y, z), h, col, rib, p.ry + ry, .95)

def clock(p, x, y, r, col=WOOD, hands=(10, 10)):
    p.cyl((x, y, .030), r, .026, col, seg=26, R=FLAT, gloss=.35); p.cyl((x, y, .052), r * .84, .008, "#e4dac2", b=.003, seg=26, R=FLAT, dent=0)
    for i in range(12): a = i * np.pi / 6; p.box((x + np.sin(a) * r * .70, y + np.cos(a) * r * .70, .062), (r * .022, r * (.075 if i % 3 else .11), .003), COAL, .001, rot(0, 0, -a), dent=0)
    H, M = hands
    for a, L, w in ((H * 30 + M * .5, .40, .034), (M * 6, .60, .024)): a = np.radians(a); p.box((x + np.sin(a) * r * L / 2, y + np.cos(a) * r * L / 2, .066), (r * w, r * L / 2, .003), COAL, .001, rot(0, 0, -a), dent=0)
    p.ball((x, y, .066), r * .055, BRASS, 8, gloss=.8); return p

def chest(p, w, h, d, col, doors, top=None, drawers=False, knob=BRASS):
    """a sideboard: body, top, feet, doors (or drawers above the doors)"""
    p.box((0, .06 + (h - .09) / 2, d / 2), (w / 2, (h - .09) / 2, d / 2 - .012), col, .010, seg=.35, dent=.003, grain=0); p.box((0, h - .014, d / 2), (w / 2 + .025, .016, d / 2 + .012), top or col, .010, seg=.35, gloss=.4, dent=.002, grain=0)
    for a in (1, -1):
        for b in (.05, d - .06): p.cyl((a * (w / 2 - .06), .03, b), .022, .034, DARK, .030, seg=10)
    u = w / doors; y1 = h - .05; dr = .13 if drawers else 0
    for i in range(doors):
        x = -w / 2 + u * (i + .5); lo = .085; hi = y1 - dr - .01
        p.box((x, (lo + hi) / 2, d + .002), (u / 2 - .012, (hi - lo) / 2, .010), srgb(col) * 1.08, .007, grain=1, dent=.002); p.box((x, (lo + hi) / 2, d + .013), (u / 2 - .055, (hi - lo) / 2 - .045, .005), srgb(col) * .90, .005, grain=1, dent=.002); p.ball((x + (u / 2 - .035) * (1 if i % 2 == 0 else -1), (lo + hi) / 2 + .03, d + .026), .012, knob, 8, gloss=.8)
        if dr: p.box((x, y1 - dr / 2, d + .002), (u / 2 - .012, dr / 2 - .008, .010), srgb(col) * 1.08, .007, grain=0, dent=.002); p.ball((x, y1 - dr / 2, d + .024), .012, knob, 8, gloss=.8)
    return p

def nutcracker(p, x, z, h, coat=RED, y=0.0, ry=0.0):
    k = h / 1.20; R = rot(0, ry, 0); at = lambda a, b, c: tuple(V(x, y, z) + R @ (V(a, b, c) * k)); F = "#d29a76"; W = "#ddd3bf"
    p.box(at(0, .035, 0), (.17 * k, .035 * k, .15 * k), GREEN, .012, R, gloss=.4)
    for g in (1, -1):
        p.cyl(at(g * .075, .30, 0), .058 * k, .16 * k, W, seg=12, R=R); p.cyl(at(g * .075, .14, 0), .064 * k, .075 * k, COAL, seg=12, R=R, gloss=.7); p.ball(at(g * .075, .095, .055), .055 * k, COAL, 10, (1, .55, 1.4), R, gloss=.7)
        p.cyl(at(g * .195, .62, 0), .047 * k, .15 * k, coat, seg=10, R=R @ rot(0, 0, g * .10)); p.ball(at(g * .213, .455, .01), .045 * k, F, 9, R=R); p.ball(at(g * .178, .785, 0), .066 * k, BRASS, 10, (1, .45, 1), R, gloss=.8); p.cyl(at(g * .208, .505, .005), .052 * k, .016 * k, BRASS, b=.003, seg=10, R=R @ rot(0, 0, g * .10), gloss=.8)
    p.cyl(at(0, .625, 0), .135 * k, .175 * k, coat, .150 * k, seg=18, R=R); p.cyl(at(0, .50, 0), .148 * k, .020 * k, COAL, b=.004, seg=18, R=R, gloss=.6); p.box(at(0, .50, .145), (.030 * k, .026 * k, .008 * k), BRASS, .003, R, gloss=.8, dent=0)
    for i in range(3): p.ball(at(0, .57 + i * .075, .146 + i * .002), .016 * k, BRASS, 8, R=R, gloss=.8); p.box(at(0, .57 + i * .075, .138 + i * .003), (.085 * k, .008 * k, .008 * k), BRASS, .003, R, gloss=.7, dent=0)
    p.cyl(at(0, .905, 0), .112 * k, .110 * k, F, seg=16, R=R); p.cyl(at(0, 1.10, 0), .122 * k, .100 * k, COAL, .132 * k, seg=16, R=R, gloss=.4)
    for q in (1.015, 1.185): p.cyl(at(0, q, 0), .133 * k, .011 * k, BRASS, b=.003, seg=16, R=R, gloss=.8)
    p.ball(at(0, 1.10, .125), .030 * k, BRASS, 8, (1, 1.2, .4), R, gloss=.8); p.ball(at(0, .925, .118), .024 * k, "#c9705a", 8, R=R); p.box(at(0, .815, .110), (.045 * k, .022 * k, .014 * k), "#e6dfcf", .003, R, dent=0); p.ball(at(0, .765, .100), .052 * k, W, 10, (1.0, 1.15, .5), R)
    for g in (1, -1): p.ball(at(g * .043, .958, .104), .017 * k, COAL, 8, R=R, gloss=.8); p.box(at(g * .045, .990, .110), (.024 * k, .007 * k, .008 * k), "#5b3a22", .002, R @ rot(0, 0, -g * .2), dent=0); p.ball(at(g * .046, .872, .112), .037 * k, W, 9, (1.35, .5, .6), R @ rot(0, 0, -g * .35)); p.ball(at(g * .108, .90, -.01), .040 * k, W, 8, (.5, 1.5, 1.1), R)
    return p

def floor_lamp(p, x, z, h=1.55, shade="#f3cf8e", R=.19, power=9):
    p.cyl((x, .018, z), .14, .018, DARK, seg=20, gloss=.4); p.cyl((x, h / 2, z), .014, h / 2, BRASS, seg=9, gloss=.7); pr = [(R, 0), (R * .62, .25)]; p.turn((x, h - .06, z), pr, shade, 22, glow=.34); p.turn((x, h - .06, z), [(R * .985, 0), (R * .605, .25)][::-1], shade, 22, glow=.5); p.s.light(p.at(x, h + .02, z), "#ffb666", power, .09); return p

def wreath(p, x, y, r, z=.05, n=22, bow=RED):
    q = np.random.default_rng(int(abs(x * 100)) + 3)
    for i in range(n * 2): a = i * np.pi / n; k = q.uniform(.86, 1.14); p.ball((x + np.sin(a) * r * k, y + np.cos(a) * r * k, z + q.uniform(-.015, .02)), r * .20, srgb("#33603a") * q.uniform(.72, 1.25), 6, (.5, 1.25, .6), rot(0, 0, -a + q.uniform(-1.2, 1.2)), gloss=.06)
    for i in range(9): a = i * 2 * np.pi / 9 + .3; p.ball((x + np.sin(a) * r, y + np.cos(a) * r, z + r * .17), r * .075, ("#c8413c", "#d6a337")[i % 3 == 0], 7, gloss=.8)
    p.s.bow(p.at(x, y - r * .98, z + r * .20), r * .42, bow, p.ry); return p

def books_flat(p, x, y, z, cols, w=.12, d=.085, seed=0):
    q = np.random.default_rng(seed); u = y
    for c in cols: t = q.uniform(.013, .021); R = rot(0, q.uniform(-.25, .25), 0); p.box((x, u + t, z), (w * q.uniform(.86, 1), t, d * q.uniform(.86, 1)), c, .004, R, gloss=.25, dent=.001); u += 2 * t
    return u

def snow_globe(p, x, y, z, r=.07):
    p.turn((x, y, z), [(1e-3, 0), (r * .95, 0), (r, .012), (r * .86, r * .55), (r * .70, r * .62), (1e-3, r * .62)], "#5a2f1e", 16, gloss=.5); p.ball((x, y + r * 1.45, z), r, "#a9c3dc", 16, gloss=.95, sss=.5, dent=0); p.ball((x, y + r * .95, z), r * .80, "#e3e9f2", 12, (1, .42, 1), glow=.10); p.turn((x, y + r * 1.0, z), [(r * .40, 0), (r * .02, r * 1.02)], GREEN, 8); return p

def garland(s, a, b, sag=.08, r=.050, pop=None, lights=True, balls=True, step=.095):
    """fir on a rope: a rough green core and needles all round it (lighter than the one in kit.py)"""
    a, b = V(*a), V(*b); L = float(np.linalg.norm(b - a)); n = max(6, int(L / step)); at = lambda f: a + (b - a) * f - V(0, sag * 4 * f * (1 - f), 0); k = {"pop": pop} if pop else {}; d = (b - a) / L; side = V(-d[2], 0, d[0]); s.tube([at(i / n) for i in range(n + 1)], [r * .55 * rng.uniform(.75, 1.2) for _ in range(n + 1)], "#234a2c", 6, knit=.6, gloss=0, dent=.004, **k)
    for i in range(n):
        for j in range(2):
            t = i * 2.4 + j * np.pi + rng.uniform(-.4, .4); o = V(0, np.cos(t), 0) + side * np.sin(t); ax = d * rng.choice((-.8, .8)) + o; ax = ax / np.linalg.norm(ax); u = np.cross(ax, d + V(.01, .02, 0)); u = u / np.linalg.norm(u); w = np.cross(u, ax)
            s.ball(at((i + .5 + .4 * j) / n) + o * r * .72, r * rng.uniform(.95, 1.25), srgb("#3a6b40") * rng.uniform(.70, 1.25), 5, (.30, 1.0, .46), np.stack([u, ax, w], 1).astype(np.float32), gloss=.06, **k)
        if lights and i % 4 == 1: s.ball(at((i + .5) / n) + V(0, -r * .3, 0) - side * r * 1.05 * np.sign(side[2] or 1), .0135, "#ffd27a", 6, sss=1, glow=.6, **k)
        if balls and i % 6 == 4: s.ball(at((i + .5) / n) - V(0, r * 1.05, 0), .026, ("#b3252b", "#d6a337")[(i // 6) % 2], 9, gloss=.9, **k)

# ------------------------------------------------------------------ the office
@behind
def office(s):
    W = 2.345; s.box((0, .06, W - .01), (2.55, .06, .018), DARK, .008, grain=0, seg=.5); garland(s, (-2.5, 2.44, W - .06), (2.5, 2.44, W - .06), .06); s.bulbs((-2.52, 2.43, W - .13), (2.52, 2.43, W - .13), .08, 18)
    # a sideboard with a gramophone, under a wall of employees of the month
    p = Place(s, (.33, 0, W), np.pi, .35); chest(p, 1.70, .72, .42, "#74482a", 4, "#7d4f2c"); wall = Place(s, (.33, 0, W), np.pi, .55)
    for i in range(3):
        for j in range(2): frame(wall, (i - 1) * .43, 1.93 - j * .47, .27, .33, "#8a6a34" if (i + j) % 2 else WOOD, b=.026)
    wall.box((0, 2.215, .018), (.46, .055, .012), "#b98b3c", .010, gloss=.7, dent=.001)
    g = Place(s, p.at(-.08, .722, .20), np.pi, .7); g.box((0, .060, 0), (.165, .060, .165), "#7a3f22", .012, gloss=.45, grain=0); g.box((0, .012, 0), (.180, .012, .180), DARK, .008, gloss=.4); g.cyl((.0, .126, .015), .135, .006, "#33302e", b=.003, seg=26, gloss=.5); g.cyl((0, .135, .015), .128, .004, "#141214", b=.002, seg=26, gloss=.9); g.cyl((0, .1395, .015), .042, .002, "#b23a3a", b=.001, seg=16, dent=0)
    g.tube([(-.10, .12, -.13), (-.12, .22, -.15), (-.10, .33, -.12), (-.06, .40, -.05)], [.014, .016, .020, .026], BRASS, 10, gloss=.85, dent=0); H = [(.024, 0), (.030, .05), (.048, .12), (.085, .19), (.142, .235), (.176, .245)]; Q = rot(1.05, .30, 0); g.turn((-.07, .385, -.07), H, BRASS, 26, Q, gloss=.85, dent=.001); g.turn((-.07, .385, -.07), [(r * .97, h + .003) for r, h in H][::-1], "#a5762c", 26, Q, gloss=.7, dent=.001)
    g.tube([(-.06, .16, -.12), (.10, .175, -.10), (.075, .150, .03)], .008, "#cfcac0", 6, gloss=.8, dent=0); g.tube([(.165, .06, 0), (.215, .06, 0), (.215, .02, .03), (.25, .02, .03)], .007, BRASS, 6, gloss=.8, dent=0); g.end()
    q = Place(s, p.c, np.pi, .72); u = books_flat(q, .46, .724, .21, ("#2f4a52", "#8a6a3a", "#7a2e2a", "#3f5a3a"), seed=2); snow_globe(q, .46, u, .21); candle(q, -.40, .724, .16, .16); candle(q, -.47, .724, .23, .10); q.end(); s.lamp(p.at(.72, .722, .20), .46); s.light(p.at(.72, 1.02, .22), "#ffb666", 6, .08); s.plant(p.at(-.70, .722, .20), .070, "#3f5f7a")
    # the reading corner by the armchair
    p = Place(s, (-1.42, 0, W), np.pi, .5); frame(p, 0, 1.60, .92, .56, "#8a6a34", b=.045); p = Place(s, (-2.24, 0, 2.02), 2.4, .5); floor_lamp(p, 0, 0, 1.62)
    p = Place(s, (-1.34, 0, 1.92), 0, .6); p.cyl((0, .46, 0), .22, .016, WOOD, seg=22, gloss=.35); p.cyl((0, .24, 0), .026, .22, DARK, seg=9); p.cyl((0, .02, 0), .15, .02, DARK, seg=16); p.turn((.06, .476, .05), [(1e-3, 0), (.034, 0), (.040, .02), (.040, .085), (.034, .085), (.033, .070), (1e-3, .070)], "#b23a3a", 14, gloss=.4); p.ball((.06, .550, .05), .030, "#e6ddcd", 8, (1, .35, 1), sss=.4)
    p.cyl((-.07, .482, -.03), .085, .006, "#cfc6b2", b=.003, seg=18, gloss=.5)
    for i, (a, b, c) in enumerate(((-.10, -.05, "#a8713c"), (-.04, -.02, "#9a6331"), (-.08, .02, "#b07a42"))): p.cyl((a, .494 + .004 * i, b), .030, .006, c, b=.003, seg=11)
    p.end(); p = Place(s, (-.86, 0, 2.02), 0, .7); p.turn((0, 0, 0), [(1e-3, 0), (.13, 0), (.165, .08), (.175, .20), (.185, .215), (.165, .215), (.15, .08), (1e-3, .05)], "#a8824e", 18, knit=.9, gloss=0)
    for a, b, c, r, col in ((-.05, .19, .02, .085, "#b23a3a"), (.075, .20, -.03, .075, "#d8b45a"), (.02, .205, .085, .065, "#3f6f8a")): p.ball((a, b, c), r, col, 12, knit=1, gloss=0)
    for a, z in ((-.35, .2), (.15, -.5)): p.tube([(-.04, .20, .02), (-.04 + a * .5, .46, .02 + z * .25)], .006, "#d8cdb4", 6); p.ball((-.04 + a * .5, .465, .02 + z * .25), .012, "#c8413c", 7)
    p.end()
    # right wall: coats, clock, the filing cabinet with a globe, the box the decorations came out of
    p = Place(s, (2.545, 0, .98), -np.pi / 2, .5); p.box((0, 1.66, .016), (.52, .050, .016), WOOD, .010, grain=0, gloss=.3)
    for i in range(4): x = -.42 + i * .28; p.tube([(x, 1.66, .03), (x, 1.655, .085), (x, 1.69, .105)], .011, BRASS, 7, gloss=.8, dent=0)
    p.box((-.42, 1.30, .095), (.165, .33, .055), "#3f566e", .05, knit=.7, gloss=0, seg=.14, dent=.010); [p.tube([(-.42 + g * .14, 1.56, .10), (-.42 + g * .215, 1.32, .11), (-.42 + g * .205, 1.06, .115)], [.050, .052, .046], "#3f566e", 9, knit=.7, gloss=0) for g in (1, -1)]; p.box((-.42, 1.60, .11), (.10, .035, .045), "#2f4257", .02, knit=.9); [p.ball((-.42, 1.46 - i * .13, .154), .013, BRASS, 7, gloss=.8) for i in range(4)]
    for x, L in ((-.155, .30), (-.105, .36)): p.box((x, 1.66 - L, .105 - (x + .155) * .2), (.036, L, .014), "#b23a3a", .010, knit=1, gloss=0, seg=.14, dent=.005); [p.box((x, 1.66 - L * 2 + .05 + i * .05, .121 - (x + .155) * .2), (.037, .010, .003), "#ddd0b4", .002, knit=1, dent=0) for i in range(2)]
    p.turn((.14, 1.50, .135), [(.115, 0), (.105, .06), (.070, .16), (.020, .25)], "#b23a3a", 16, rot(.25, 0, -.12), knit=.5, gloss=0); p.turn((.14, 1.50, .135), [(.108, -.024), (.138, 0), (.108, .028)], "#ded4c0", 16, rot(.25, 0, -.12), knit=1); p.tube([(.17, 1.74, .19), (.21, 1.74, .20), (.245, 1.66, .20)], [.022, .020, .012], "#b23a3a", 7, knit=.5); p.ball((.25, 1.63, .20), .034, "#ded4c0", 9, knit=1)
    p.tube([(.42, 1.69, .10), (.36, 1.52, .10), (.335, 1.36, .10)], .008, "#5b3a22", 6); p.tube([(.42, 1.69, .10), (.48, 1.52, .10), (.505, 1.36, .10)], .008, "#5b3a22", 6); p.box((.42, 1.22, .10), (.135, .155, .050), "#8a5a32", .025, gloss=.3, dent=.006); p.box((.42, 1.29, .152), (.128, .075, .008), "#74482a", .006, gloss=.3); p.ball((.42, 1.235, .162), .012, BRASS, 8, gloss=.8); clock(p, 0, 2.10, .165)
    p.cyl((.44, .20, .16), .085, .20, "#4f5f52", .095, seg=16, gloss=.4); p.tube([(.42, .10, .15), (.40, .62, .13), (.36, .66, .13), (.33, .60, .13)], .010, "#5b3a22", 7); p.turn((.45, .22, .18), [(.030, 0), (.034, .26), (.012, .40)], "#8c2328", 10, rot(-.10, 0, -.10)); p.tube([(.40, .60, .22), (.395, .72, .23), (.44, .76, .235), (.47, .70, .235)], .009, "#3a2417", 7); p.end()
    p = Place(s, (2.545, 0, 1.92), -np.pi / 2, .5); p.box((0, .60, .24), (.23, .58, .235), "#5f6f62", .014, gloss=.35, seg=.35, dent=.004)
    for i in range(3): p.box((0, .23 + i * .37, .480), (.205, .165, .010), "#6d7f70", .010, gloss=.35, dent=.003); p.box((0, .285 + i * .37, .496), (.055, .010, .010), BRASS, .004, gloss=.8, dent=0); p.box((0, .215 + i * .37, .492), (.040, .022, .003), "#ddd0b4", .002, dent=0)
    p.cyl((0, 1.192, .22), .085, .010, DARK, seg=16, gloss=.4); p.cyl((0, 1.215, .22), .014, .020, BRASS, seg=8, gloss=.8); p.ball((0, 1.365, .22), .125, "#41728c", 20, gloss=.7, dent=0)
    for a, b, r, sq in ((.2, .45, .070, (1.2, .8, .3)), (.5, -.15, .055, (.7, 1.3, .3)), (-.8, .35, .075, (1.3, .8, .3)), (-1.2, -.2, .050, (.8, 1.2, .3)), (1.6, .3, .080, (1.4, .8, .3)), (0, 1.35, .050, (1, 1, .3)), (2.6, -.1, .070, (1, 1, .3))): n = V(np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)); p.ball(V(0, 1.365, .22) + n * .118, r, "#d9dfe6" if b > 1 else "#5f8f56", 9, sq, rot(-b, a, 0), dent=0)
    p.tube([(np.sin(t) * .142 * np.sin(.4), 1.365 + np.cos(t) * .142, .22 + np.sin(t) * .142 * np.cos(.4)) for t in np.linspace(.25, np.pi - .1, 13)], .0065, BRASS, 6, gloss=.85, dent=0); p.end()
    p = Place(s, (2.10, 0, 1.14), -2.0, .8); K = "#a97c4c"
    for x, z, a, b in ((0, .19, .22, .008), (0, -.19, .22, .008), (.215, 0, .008, .19), (-.215, 0, .008, .19)): p.box((x, .14, z), (a, .14, b), K, .005, gloss=.03, dent=.005)
    for x, z, R in ((0, .27, rot(.45, 0, 0)), (0, -.27, rot(-.45, 0, 0)), (.30, 0, rot(0, 0, -.5)), (-.30, 0, rot(0, 0, .5))): p.box((x, .255, z), (.21, .005, .085) if z else (.085, .005, .18), "#b98b58", .004, R, gloss=.03, dent=.004)
    for i in range(11): a = i * 2.4; r = .035 + .011 * i; p.ball((np.sin(a) * r, .215 + .010 * ((i * 5) % 4), np.cos(a) * r), .048 - .001 * i, ("#b3252b", "#d6a337", "#2f7a4a", "#3d6f9a")[i % 4], 11, gloss=.9)
    p.end(); s.bulbs(p.at(.05, .33, .12), p.at(.10, .06, .62), -.03, 7, pop=(p.at(0, 0, 0), .9))
    p = Place(s, (1.52, 0, 2.02), np.pi - .25, .75); nutcracker(p, 0, 0, 1.05); p.end()
    s.light((-2.0, 1.55, 1.75), "#ffb666", 3, .1)

# ------------------------------------------------------------------ the kitchen
def star(p, c, r, h, col, R=None, n=5, **k):
    v = []; t = []
    for y in (h, -h):
        v.append((0, y, 0))
        for i in range(2 * n): a = i * np.pi / n; m = r if i % 2 == 0 else r * .52; v.append((np.sin(a) * m, y, np.cos(a) * m))
    m = 2 * n + 1
    for i in range(2 * n): j = (i + 1) % (2 * n); t += [[0, 1 + i, 1 + j], [m, m + 1 + j, m + 1 + i], [1 + i, m + 1 + i, m + 1 + j], [1 + i, m + 1 + j, 1 + j]]
    f = np.array(v, np.float32)[np.array(t).ravel()]; p.s.put(f, np.arange(len(f)).reshape(-1, 3), col, R=p.r(R), at=p.at(*c), dent=0, **k); return p

def gingerbread(p, x, y, z, k=1.0, ry=0.0):
    R = rot(0, ry, 0); at = lambda a, b, c: tuple(V(x, y, z) + R @ (V(a, b, c) * k)); G, I = "#9a5f2e", "#e4dac6"
    p.cyl((x, y + .008, z), .235 * k, .008, "#8a5a32", seg=24); p.ball((x, y + .008, z), .215 * k, "#dfe3ea", 14, (1, .12, 1), sss=.3); p.box(at(0, .10, 0), (.125 * k, .095 * k, .105 * k), G, .008, R, dent=.002); prism = [(-.125, .19), (0, .315), (.125, .19)]
    v = [at(a, b, c) for c in (.105, -.105) for a, b in prism]; f = np.array([v[i] for i in (0, 2, 1, 3, 4, 5)], np.float32)
    p.box(at(0, .235, 0), (.066 * k, .050 * k, .100 * k), G, .006, R, dent=.002); p.box(at(0, .275, 0), (.030 * k, .030 * k, .098 * k), G, .006, R, dent=.002)
    for g in (1, -1): p.box(at(g * .082, .252, 0), (.110 * k, .010 * k, .130 * k), "#b57a40", .005, R @ rot(0, 0, -g * .80), dent=.002); [p.ball(at(g * (.012 + .150 * i / 8), .330 - .154 * i / 8, .130), .013 * k, I, 6, R=R) for i in range(9)]; [p.ball(at(g * .160, .172, -.12 + .24 * i / 7), .013 * k, I, 6, (1, 1.3, 1), R) for i in range(8)]
    for i in range(4):
        for j in range(3):
            for g in (1, -1): f = .22 + .25 * j; p.ball(at(g * (.012 + .150 * f), .345 - .154 * f, -.09 + .06 * i), .013 * k, ("#c8413c", "#d6a337", "#3f8f5a", "#4f8fc2")[(i + j * 3 + (g > 0)) % 4], 7, (1, .6, 1), R @ rot(0, 0, -g * .80), gloss=.8)
    p.box(at(0, .068, .108), (.030 * k, .052 * k, .005 * k), "#6b3a1c", .003, R, dent=0); [p.box(at(g * .078, .105, .107), (.022 * k, .024 * k, .004 * k), "#ffcf7a", .002, R, glow=.7, dent=0) for g in (1, -1)]
    for g in (1, -1): [p.ball(at(g * .078 + a, .105 + b, .113), .006 * k, I, 5, R=R) for a, b in ((-.026, -.028), (.026, -.028), (-.026, .028), (.026, .028), (0, .031), (0, -.031))]; p.cyl(at(g * .135, .10, .118), .010 * k, .095 * k, "#c8413c", b=.002, seg=8, R=R); p.ball(at(g * .135, .20, .118), .018 * k, I, 7, R=R)
    p.box(at(.075, .335, -.04), (.024 * k, .050 * k, .024 * k), "#8a4f26", .004, R, dent=.001); p.ball(at(.075, .385, -.04), .032 * k, I, 7, (1, .5, 1), R)
    for a, b in ((-.17, .10), (.18, .12), (-.19, -.03)): p.turn(at(a, .015, b), [(.032 * k, 0), (.020 * k, .035 * k), (.002, .085 * k)], "#3f7a4a", 8); p.ball(at(a, .098, b), .009 * k, "#d6a337", 6)
    return p

@behind
def kitchen(s):
    W = 2.345; s.box((.05, .06, W - .01), (2.6, .06, .018), DARK, .008, grain=0, seg=.5); s.bulbs((-2.55, 2.36, W - .08), (2.62, 2.36, W - .08), .10, 20)
    # a dresser full of plates, with a gingerbread house
    p = Place(s, (.62, 0, W), np.pi, .35); C = "#7f9367"; chest(p, 1.56, .90, .46, C, 3, "#7d4f2c", True)
    p.box((0, 1.50, .012), (.76, .58, .010), srgb(C) * .72, .005, seg=.4); [p.box((g * .765, 1.50, .11), (.016, .60, .110), C, .008, seg=.4) for g in (1, -1)]; p.box((0, 2.12, .13), (.83, .035, .145), C, .014, gloss=.2)
    for y in (1.30, 1.70): p.box((0, y, .11), (.755, .012, .105), srgb(C) * .92, .006, seg=.4); p.box((0, y + .035, .205), (.755, .005, .005), BRASS, .002, gloss=.7, seg=.6, dent=0)
    for j, y in enumerate((1.312, 1.712)):
        for i in range(6): x = -.62 + i * .248; Q = rot(1.40, 0, 0); c = ("#d8cdb4", "#8fa6b5", "#d8cdb4", "#b85a4a")[(i + j * 2) % 4]; p.turn((x, y + .112, .065), [(1e-3, 0), (.055, 0), (.100, .016), (.108, .020), (.100, .024), (.056, .008), (1e-3, .008)], c, 20, Q, gloss=.55, dent=0); p.turn((x, y + .112, .065), [(.082, .0165), (.090, .0235)], ("#3f6f8a", "#e4dac2", "#b23a3a", "#e4dac2")[(i + j * 2) % 4], 20, Q, gloss=.5, dent=0)
    for i in range(6): x = -.60 + i * .24; p.tube([(x, 1.288, .18), (x, 1.262, .188), (x, 1.258, .172)], .004, BRASS, 5, dent=0); p.turn((x, 1.165, .18), [(1e-3, 0), (.030, 0), (.036, .015), (.036, .085), (.031, .085), (.030, .02), (1e-3, .018)], ("#b23a3a", "#d8cdb4", "#3f6f8a")[i % 3], 13, rot(0, 0, .12), gloss=.4)
    q = Place(s, p.c, np.pi, .7); gingerbread(q, -.08, .902, .26, 1.0, .30)
    for x, r, h, c in ((.62, .060, .085, "#b9864a"), (.47, .052, .070, "#c8413c"), (.335, .046, .058, "#ddd0b4")): q.cyl((x, .902 + h, .20), r, h, c, seg=16, gloss=.8); q.cyl((x, .902 + h * 2 + .012, .20), r * .92, .014, "#5b3a22", seg=14, gloss=.3); q.ball((x, .902 + h * 2 + .034, .20), .014, "#5b3a22", 8)
    q.turn((-.55, .902, .22), [(1e-3, 0), (.055, 0), (.125, .055), (.140, .080), (.128, .080), (.055, .015), (1e-3, .015)], "#3f6f8a", 20, gloss=.5)
    for i, (a, b, y, c) in enumerate(((-.05, .02, .07, "#c65a2a"), (.05, .03, .07, "#c65a2a"), (0, -.05, .07, "#b8322e"), (.0, .02, .125, "#d8902f"))): q.ball((-.55 + a, .902 + y, .22 + b), .050, c, 11, gloss=.5)
    q.end(); garland(s, p.at(.82, 2.17, .27), p.at(-.82, 2.17, .27), .045, .042)
    # Commander's corner
    p = Place(s, (-1.92, 0, 1.72), 2.35, .5); p.tube([(np.sin(t) * .34, .10, np.cos(t) * .27) for t in np.linspace(.62, 2 * np.pi - .62, 22)], .090, "#6f4a34", 10, knit=.9, gloss=0, dent=.006); p.cyl((0, .055, .02), .33, .055, "#b9925c", b=.03, seg=24, knit=1, gloss=0, dent=.006); p.box((.12, .118, .06), (.17, .012, .14), "#b23a3a", .010, rot(0, .5, .05), knit=1, gloss=0, seg=.12, dent=.010)
    p.turn((-.50, 0, .30), [(1e-3, .01), (.115, 0), (.120, .012), (.095, .075), (.086, .075), (.075, .03), (1e-3, .028)], "#b23a3a", 18, gloss=.5); p.ball((-.50, .040, .30), .070, "#7a4a2a", 10, (1, .35, 1)); [p.ball((-.50 + np.sin(i * 2.4) * .04, .062, .30 + np.cos(i * 2.4) * .04), .017, "#8a5a32", 6) for i in range(7)]
    p.tube([(-.13, .135, -.02), (-.02, .14, .06)], .018, "#ddd0b4", 8); [p.ball(c, .026, "#ddd0b4", 8) for c in ((-.150, .137, -.045), (-.160, .137, .0), (.0, .142, .085), (.012, .142, .045))]; p.ball((.52, .055, .36), .055, "#d6a337", 12, gloss=.3); p.end()
    p = Place(s, (-1.55, 0, W), np.pi, .55); frame(p, 0, 1.52, .42, .50, "#8a6a34", b=.040); p.box((-.62, 1.60, .014), (.16, .030, .014), WOOD, .008); [p.tube([(-.62 + g * .08, 1.60, .02), (-.62 + g * .08, 1.595, .07), (-.62 + g * .08, 1.62, .08)], .008, BRASS, 6, gloss=.8, dent=0) for g in (1, -1)]
    p.tube([(-.70, 1.61, .07), (-.76, 1.30, .06), (-.70, 1.02, .06), (-.63, 1.28, .06), (-.68, 1.60, .07)], .009, "#b23a3a", 6, gloss=.2); p.tube([(-.54, 1.61, .07), (-.555, 1.46, .06), (-.54, 1.38, .06), (-.525, 1.46, .06), (-.54, 1.61, .07)], .013, "#3f6f8a", 7, gloss=.2); p.ball((-.54, 1.365, .06), .016, BRASS, 8, gloss=.8); p.end()
    # left wall: baking bench, pans on hooks, cook books
    p = Place(s, (-2.545, 0, .22), np.pi / 2, .4); chest(p, 1.50, .86, .48, "#8a6a44", 3, "#a08252"); p.box((0, 1.62, .11), (.76, .016, .110), WOOD, .010, grain=0, seg=.4); [p.box((g * .62, 1.55, .06), (.014, .07, .055), DARK, .006) for g in (1, -1)]; p.box((0, 1.50, .020), (.74, .014, .010), DARK, .005, grain=0)
    for i, (x, r) in enumerate(((-.56, .085), (-.30, .105), (0, .125), (.32, .100), (.58, .080))): p.tube([(x, 1.50, .03), (x, 1.47, .045), (x, 1.45, .040)], .005, BRASS, 5, dent=0); p.tube([(x, 1.455, .040), (x, 1.455 - .15, .042)], .010, "#3a2a22", 6, gloss=.4); p.turn((x, 1.30 - r, .030), [(1e-3, 0), (r * .92, 0), (r, .012), (r, .045), (r * .95, .045), (r * .93, .010), (1e-3, .008)], ("#b86a3a", "#a85c30")[i % 2], 22, FLAT, gloss=.75, dent=.001)
    s.books(p.at(0, 0, 0)[2] - .70, p.at(0, 0, 0)[2] - .30, 1.636, -2.545 + .12, .10, .24, seed=11, face="z")
    for x, c, h in ((.16, "#d8cdb4", .075), (.02, "#b9864a", .065), (-.12, "#c9b07a", .080), (-.26, "#8c3a2c", .060)): p.cyl((x, 1.636 + h, .12), .050, h, c, seg=14, gloss=.75); p.cyl((x, 1.636 + 2 * h + .010, .12), .046, .012, "#5b3a22", seg=12)
    q = Place(s, p.c, np.pi / 2, .7)
    for x, z, a in ((-.36, .24, .06), (.16, .26, -.10)):
        R = rot(0, a, 0); q.box((x, .866, z), (.215, .006, .150), "#4b4a4c", .004, R, gloss=.6, dent=.001)
        for i in range(12): u, w = (i % 4 - 1.5) * .098, (i // 4 - 1) * .092; c = V(x, .879, z) + R @ V(u, 0, w); star(q, c, .043, .006, "#b07a42", R @ rot(0, i * 1.3, 0)) if (i + (x > 0)) % 2 else q.disc(c, .034, .006, "#a8713c", 11); q.disc(c + V(0, .007, 0), .022, .0025, ("#e4dac6", "#c8413c", "#3f8f5a", "#e4dac6")[(i * 3 + i // 4) % 4], 8)
    q.turn((.56, .862, .22), [(1e-3, 0), (.060, 0), (.120, .07), (.135, .12), (.125, .12), (.110, .07), (1e-3, .055)], "#cfc4aa", 20, gloss=.5); q.ball((.56, .940, .22), .098, "#e0cb9a", 12, (1, .42, 1)); q.tube([(.58, .95, .24), (.67, 1.12, .20)], .011, "#8a5a32", 7); q.cyl((-.02, .892, .42), .026, .125, "#b98b58", seg=12, R=rot(0, .2, np.pi / 2)); [q.cyl((-.02 + g * .150, .892, .42 - g * .031), .011, .028, "#8a5a32", seg=8, R=rot(0, .2, np.pi / 2)) for g in (1, -1)]
    q.box((.64, .955, .40), (.065, .095, .045), "#ddd0b4", .022, rot(0, -.3, 0), dent=.008); q.end()
    # right wall: calendar, clock, broom, apron
    p = Place(s, (2.645, 0, 1.18), -np.pi / 2, .5); frame(p, -.30, 1.52, .50, .62, "#5b3a22", b=.022); clock(p, .34, 1.98, .17, "#b23a3a", (7, 5))
    p.tube([(.30, 1.66, .02), (.30, 1.655, .06), (.30, 1.68, .075)], .010, BRASS, 7, gloss=.8, dent=0); p.sheet(lambda u, w: (.30 + (u - .5) * (.10 + .36 * min(1, w * 3)), 1.62 - .74 * w, .055 + .022 * np.sin(u * 15) * w), 16, 10, "#b23a3a", both=True, knit=.5, gloss=0, dent=.003); p.box((.30, 1.18, .096), (.10, .070, .006), "#ddd0b4", .005, knit=.6, dent=.003); p.tube([(.25, 1.62, .06), (.27, 1.70, .06), (.33, 1.70, .06), (.35, 1.62, .06)], .007, "#ddd0b4", 6)
    p.tube([(.78, .30, .30), (.83, 1.42, .07)], .013, "#b98b58", 8); p.turn((.772, .03, .322), [(.135, 0), (.110, .12), (.045, .25), (.020, .29)], "#c9a24a", 14, rot(-.19, 0, -.04), knit=.7, gloss=0, dent=.006); p.cyl((.778, .275, .304), .040, .020, "#b23a3a", seg=12); p.end()

# ------------------------------------------------------------------ the living room
def piano(p):
    C = "#4a2618"; g = dict(gloss=.6, dent=.002); p.box((0, .63, .16), (.74, .60, .150), C, .014, grain=0, seg=.4, **g); p.box((0, 1.245, .17), (.77, .018, .185), srgb(C) * 1.25, .012, grain=0, seg=.5, **g); p.box((0, .655, .43), (.74, .045, .150), C, .012, grain=0, seg=.5, **g); p.box((0, .055, .22), (.74, .055, .21), srgb(C) * .85, .012, grain=0, **g)
    for a in (1, -1): p.box((a * .715, .76, .42), (.026, .075, .165), C, .014, **g); p.cyl((a * .690, .36, .53), .030, .255, C, .040, seg=12, **g); p.box((a * .690, .055, .40), (.045, .055, .215), srgb(C) * .85, .012, **g)
    p.box((0, .705, .485), (.675, .014, .080), "#ddd4c0", .004, gloss=.6, dent=0)
    for i in range(51): p.box((-.675 + (i + 1) * .02596, .7195, .485), (.0009, .0012, .079), "#5b5348", .0004, dent=0)
    for i in range(52):
        if i % 7 in (0, 1, 3, 4, 5) and i < 51: p.box((-.675 + (i + 1) * .02596, .727, .455), (.0065, .010, .048), "#161314", .002, gloss=.7, dent=0)
    p.box((0, .80, .345), (.675, .075, .012), srgb(C) * 1.15, .008, rot(-.14), grain=0, **g); p.box((0, .905, .335), (.62, .010, .030), srgb(C) * 1.2, .006, grain=0, **g); [p.box((x, .55, .312), (.29, .30, .006), srgb(C) * 1.2, .006, grain=0, **g) for x in (-.36, .36)]; [p.box((x, .105, .47), (.018, .008, .050), BRASS, .005, gloss=.85, dent=0) for x in (-.07, 0, .07)]
    p.box((0, .47, .98), (.36, .045, .160), "#8a3d38", .035, knit=.7, gloss=.05, seg=.16, dent=.006); p.box((0, .415, .98), (.36, .022, .160), C, .008, **g); [p.cyl((a * .31, .20, .98 + b * .12), .018, .20, C, .024, seg=9, **g) for a in (1, -1) for b in (1, -1)]
    return p

def house(p, x, y, z, w, h, d, col, ry=0.0, roof="#dfe5ee", steeple=False):
    R = rot(0, ry, 0); at = lambda a, b, c: tuple(V(x, y, z) + R @ V(a, b, c)); p.box(at(0, h / 2, 0), (w / 2, h / 2, d / 2), col, .004, R, dent=.001); t = w * .46
    for i in range(4): f = i / 4; p.box(at(0, h + t * (f + .125) * 1.0, 0), (w / 2 * (1 - f - .17), t * .125, d / 2 - .001), col, .002, R, dent=0)
    for g in (1, -1): p.box(at(g * w * .285, h + t * .46, 0), (w * .405, .006, d / 2 + .010), roof, .005, R @ rot(0, 0, -g * np.arctan2(t, w / 2)), sss=.3, dent=.001)
    p.box(at(0, h * .26, d / 2), (w * .10, h * .26, .003), "#5b3018", .002, R, dent=0); [p.box(at(g * w * .28, h * .58, d / 2 + .001), (w * .095, h * .14, .003), "#ffcf7a", .001, R, glow=.85, dent=0) for g in (1, -1)]; p.box(at(0, h + t * .30, d / 2), (w * .06, h * .08, .003), "#ffcf7a", .001, R, glow=.85, dent=0)
    if steeple: p.box(at(0, h * 1.15, d * .20), (w * .20, h * .75, w * .20), col, .003, R, dent=0); p.turn(at(0, h * 1.88, d * .20), [(w * .30, 0), (.001, h * .95)], roof, 4, R @ rot(0, np.pi / 4, 0), sss=.3); p.box(at(0, h * 1.45, d * .20 + w * .20), (w * .07, h * .14, .003), "#ffcf7a", .001, R, glow=.85, dent=0)
    else: p.box(at(-w * .26, h + t * .80, -d * .15), (w * .075, h * .20, w * .075), "#7a4634", .002, R, dent=0)
    return p

def village(p, w, y, d):
    """a lit clay village on cotton snow"""
    p.sheet(lambda u, v: ((.5 - u) * w, y + .004 + .055 * (1 - v) ** 1.6 + .014 * np.sin(u * 19 + 1) * (1 - v), .02 + v * (d - .03)), 34, 8, "#dfe5ee", sss=.35, dent=.003)
    for x, z, a, b, c, col, ry, st in ((-.58, .13, .150, .110, .130, "#8a4a33", .25, False), (-.33, .20, .120, .090, .110, "#5f6f8a", -.10, False), (-.04, .12, .140, .120, .150, "#cfc2a4", 0, True), (.27, .20, .130, .095, .110, "#7c3b36", .12, False), (.55, .13, .155, .110, .130, "#4f6a5a", -.25, False)): house(p, x, y + .055 * (1 - z / d) ** 1.6, z, a, b, c, col, ry, steeple=st)
    for i, (x, z) in enumerate(((-.70, .24), (-.455, .10), (-.20, .27), (.10, .28), (.145, .08), (.415, .10), (.70, .22), (.42, .30))): h = (.13, .16, .10, .09, .17, .15, .12, .08)[i]; Y = y + .055 * (1 - z / d) ** 1.6; [p.turn((x, Y + h * (.10 + .26 * j), z), [(h * (.30 - .075 * j), 0), (.002, h * .40)], srgb("#2f5a3c") * (1 + .18 * j), 9, dent=0) for j in range(3)]; p.ball((x, Y + h * 1.0, z), .007, "#ffd27a", 6, glow=.7)
    for x, z in ((-.44, .33), (-.12, .34), (.18, .35), (.58, .32)): Y = y + .004; p.cyl((x, Y + .05, z), .0035, .05, COAL, b=.001, seg=6, dent=0); p.ball((x, Y + .108, z), .010, "#ffdf9a", 7, glow=1)
    p.cyl((-.14, y + .010, .395), .11, .003, "#9fbdd6", b=.001, seg=22, gloss=.95, dent=0)
    for x, z, c in ((-.18, .39, "#b23a3a"), (-.10, .41, "#3f6f8a"), (.05, .37, "#d6a337"), (.33, .36, "#b23a3a"), (.36, .37, "#2f6b45")): p.turn((x, y + .010, z), [(.010, 0), (.006, .026)], c, 7, dent=0); p.ball((x, y + .042, z), .0075, "#d29a76", 6)
    for i in range(3): p.s.light(p.at((i - 1) * .5, y + .20, .30), "#ffbe6e", .55, .05)
    return p

def grandfather(p):
    C = "#6b3a20"; g = dict(gloss=.4, dent=.003); p.box((0, .20, .16), (.24, .20, .155), C, .014, grain=0, **g); p.box((0, .87, .14), (.175, .48, .125), C, .012, grain=1, seg=.4, **g); p.box((0, 1.60, .16), (.235, .265, .150), C, .014, grain=0, **g); p.box((0, .42, .16), (.255, .022, .165), srgb(C) * .8, .010, **g); p.box((0, 1.335, .16), (.25, .020, .165), srgb(C) * .8, .010, **g); p.box((0, 1.875, .16), (.265, .022, .170), srgb(C) * .8, .010, **g)
    for a in (1, -1): p.tube([(a * .23, 1.90, .20), (a * .13, 1.955, .20), (a * .05, 1.985, .20), (a * .03, 2.03, .20)], [.022, .026, .024, .018], C, 8, **g); p.cyl((a * .205, 1.60, .315), .015, .235, BRASS, seg=9, gloss=.7)
    p.ball((0, 2.03, .20), .034, BRASS, 10, (1, 1.4, 1), gloss=.8); p.box((0, .87, .268), (.125, .40, .006), "#1c1512", .006, gloss=.9, dent=0); p.box((0, .20, .318), (.17, .13, .006), srgb(C) * 1.2, .005, **g)
    q = Place(p.s, p.at(0, 0, .285), p.ry, .4); clock(q, 0, 1.62, .185, BRASS, (11, 52)); q.end(); return p

def rocking_horse(p):
    C = "#a87a48"; k = dict(gloss=.2, dent=.004)
    for g in (1, -1): p.tube([(-.42, .16, g * .13), (-.30, .055, g * .13), (0, .018, g * .13), (.30, .055, g * .13), (.42, .16, g * .13)], .018, "#b23a3a", 8, gloss=.4); [p.tube([(x, .40, g * .085), (x * 1.25, .22, g * .115), (x * 1.32, .055, g * .13)], [.045, .034, .030], C, 8, **k) for x in (.17, -.18)]
    [p.box((x, .055, 0), (.020, .014, .13), "#8c2328", .006) for x in (.26, -.26)]; p.ball((0, .455, 0), .135, C, 16, (1.75, .95, .95), **k); p.tube([(.17, .48, 0), (.26, .62, 0), (.31, .74, 0)], [.095, .078, .066], C, 10, **k); p.ball((.36, .755, 0), .078, C, 12, (1.45, .85, .80), rot(0, 0, -.45), **k); p.ball((.445, .705, 0), .046, srgb(C) * 1.2, 10, (1.1, .9, 1), **k)
    for g in (1, -1): p.ball((.335, .835, g * .038), .022, C, 8, (.6, 1.8, .7), rot(0, 0, -.2)); p.ball((.375, .785, g * .058), .013, COAL, 8, gloss=.9); p.ball((.475, .715, g * .024), .008, "#5b3a22", 6)
    for i in range(8): f = i / 7; p.ball((.30 - .15 * f, .835 - .27 * f, 0), .042, "#5b3a22", 7, (.8, 1.1, .7), rot(0, 0, .5), knit=1, gloss=0)
    p.tube([(-.21, .50, 0), (-.31, .50, 0), (-.36, .36, 0), (-.34, .25, 0)], [.024, .036, .036, .012], "#5b3a22", 8, knit=1, gloss=0); p.box((-.01, .585, 0), (.115, .022, .115), "#b23a3a", .018, gloss=.2, dent=.004); p.box((-.10, .620, 0), (.020, .040, .095), "#b23a3a", .016); p.tube([(.40, .70, .07), (.22, .66, .10), (.12, .62, .06)], .007, "#8c2328", 6); p.tube([(.40, .70, -.07), (.22, .66, -.10), (.12, .62, -.06)], .007, "#8c2328", 6); p.cyl((.31, .73, 0), .016, .115, "#d6a337", seg=8, R=rot(np.pi / 2)); return p

@behind
def living(s):
    W = 2.345; s.box((0, .06, W - .01), (3.35, .06, .018), DARK, .008, grain=0, seg=.5); garland(s, (-3.3, 2.50, W - .06), (0, 2.50, W - .06), .08); garland(s, (0, 2.50, W - .06), (3.3, 2.50, W - .06), .08); s.bulbs((-3.3, 2.46, W - .13), (3.3, 2.46, W - .13), .08, 24)
    # rails for the toy train (decor.js runs it: two straights and two half circles round the piano stool)
    X, Z, L, A = .10, 1.30, 1.25, .36; p = Place(s, (X, 0, Z), 0, .75); P = 4 * L + 2 * np.pi * A
    def way(d, r):
        if d < 2 * L: return (d - L, r, 0)
        d -= 2 * L; h = np.pi * A
        if d < h: return (L + np.sin(d / A) * r, np.cos(d / A) * r, d / A)
        d -= h
        if d < 2 * L: return (L - d, -r, 0)
        d -= 2 * L; return (-L - np.sin(d / A) * r, -np.cos(d / A) * r, d / A)
    for i in range(62): x, z, a = way(P * i / 62, A); p.box((x, .006, z), (.014, .006, .075), "#5b3a22", 0, rot(0, a, 0), plain=True, dent=0)
    bend = [2 * L + np.pi * A * k / 12 for k in range(13)]; ds = [0] + bend + [2 * L + np.pi * A + d for d in bend]
    for g in (.043, -.043): p.tube([(q[0], .0165, q[1]) for q in (way(min(d, P - 1e-6), A + g) for d in ds)], .0062, "#9aa2aa", 5, gloss=.85, dent=0)
    p.end(); p = Place(s, (.62, 0, W), np.pi, .35); piano(p); q = Place(s, p.c, np.pi, .7)
    for x, h in ((-.60, .17), (-.52, .12), (.60, .15)): q.cyl((x, 1.270, .17), .032, .007, BRASS, seg=12, gloss=.8); candle(q, x, 1.275, .17, h)
    snow_globe(q, .40, 1.263, .17, .080); q.end(); garland(s, p.at(-.40, 1.285, .22), p.at(.28, 1.285, .22), .0, .034, step=.06)
    # the village on its sideboard, the family on the wall above
    p = Place(s, (-1.32, 0, W), np.pi, .4); chest(p, 1.62, .74, .44, "#6b3f22", 4, "#74482a"); q = Place(s, p.c, np.pi, .7); village(q, 1.60, .742, .44); q.end()
    p = Place(s, (0, 0, W), np.pi, .55); C = (WOOD, "#8a6a34", "#3a2a22", "#a9853f")
    for i, (x, y, w, h) in enumerate(FAMILY): frame(p, x, y, w, h, C[i % 4], b=.026)
    p.end()
    for x in (-.32, 1.56): q = Place(s, (x, 0, 2.10), np.pi, .6); nutcracker(q, 0, 0, .92, RED if x > 0 else "#33547a"); q.end()
    # left corner: lamp behind the armchair, a drum full of rolled wrapping paper
    p = Place(s, (-2.92, 0, 1.98), 2.3, .5); floor_lamp(p, 0, 0, 1.60, power=8); p = Place(s, (-2.42, 0, 2.08), 0, .7); p.cyl((0, .17, 0), .15, .17, "#b23a3a", seg=20, gloss=.3); [p.cyl((0, y, 0), .157, .016, BRASS, b=.004, seg=20, gloss=.7) for y in (.02, .325)]
    for i in range(8): a = i * np.pi / 4; p.tube([(np.sin(a) * .155, .32, np.cos(a) * .155), (np.sin(a + .39) * .155, .03, np.cos(a + .39) * .155), (np.sin(a + .78) * .155, .32, np.cos(a + .78) * .155)], .005, "#ddd0b4", 5, dent=0)
    for i, (a, r, c) in enumerate(((.3, .06, "#2f6b45"), (1.9, .07, "#d6a337"), (3.5, .06, "#3d5a8a"), (5.0, .07, "#c8413c"))): p.cyl((np.sin(a) * r, .40 + .03 * i, np.cos(a) * r), .030, .30, c, seg=11, R=rot(np.cos(a) * .16, 0, -np.sin(a) * .16), gloss=.4)
    p.end()
    # right side: the tall clock, a rocking horse, a wreath
    p = Place(s, (3.345, 0, 1.10), -np.pi / 2, .45); grandfather(p); p.end(); p = Place(s, (2.52, 0, 1.72), -2.45, .7); rocking_horse(p); p.end(); p = Place(s, (3.345, 0, 1.92), -np.pi / 2, .6); wreath(p, 0, 1.66, .23); p.end()
    p = Place(s, (2.02, 0, 2.06), np.pi, .8)
    for i, (x, y, z, c, a) in enumerate(((-.14, 0, 0, "#b23a3a", .2), (.02, 0, .02, "#2f6b45", -.15), (.17, 0, -.01, "#d6a337", .1), (-.06, .13, .01, "#3d5a8a", .35), (.10, .13, .0, "#b23a3a", -.2), (.02, .26, .01, "#2f6b45", .15))): R = rot(0, a, 0); p.box((x, y + .064, z), (.064, .064, .064), c, .008, R, gloss=.3, dent=.001); p.box(V(x, y + .064, z) + R @ V(0, 0, .0645), (.046, .046, .002), "#ddd0b4", .002, R, dent=0); star(p, V(x, y + .064, z) + R @ V(0, 0, .067), .032, .002, c, R @ rot(np.pi / 2), n=(5, 4, 6)[i % 3])
    p.end(); s.light((.62, 1.75, 1.75), "#ffc080", 5, .2)

# where the family hangs, seen from the room: x to the right of the middle of the wall, y, width, height (decor.js holds the same list)
FAMILY = [(-.62, 1.86, .40, .50), (-1.02, 1.90, .26, .32), (-.21, 1.90, .26, .32), (-1.02, 1.52, .26, .32), (-.21, 1.52, .26, .32), (.86, 1.84, .30, .36), (1.22, 1.84, .30, .36), (1.58, 1.84, .30, .36), (.86, 1.38, .30, .36), (1.22, 1.38, .30, .36), (1.58, 1.38, .30, .36), (1.94, 1.61, .30, .36)]

# ------------------------------------------------------------------ the airport
@behind
def terminal(s):
    W = 2.945; s.box((0, .08, W - .01), (7.4, .08, .02), "#3d3a38", .010, seg=.8); garland(s, (-6.8, 3.55, W - .10), (-2.3, 3.55, W - .10), .18, .085, step=.16); garland(s, (-2.3, 3.55, W - .10), (2.2, 3.55, W - .10), .18, .085, step=.16); garland(s, (2.2, 3.55, W - .10), (6.9, 3.55, W - .10), .18, .085, step=.16)
    # departures over the middle, three clocks, posters
    p = Place(s, (2.20, 0, W), np.pi, .4); p.box((0, 2.58, .05), (1.36, .66, .05), "#1d1e21", .030, gloss=.5, seg=.5); [frame(p, x, 1.36, .62, .86, "#5b3a22", b=.035) for x in (-1.75, .0, 1.75)]; [clock(p, x, 2.58, .24, "#2a2c30", h) for x, h in ((-1.80, (12, 24)), (1.80, (3, 50)))]; p.end()
    # hot cocoa in the corner
    p = Place(s, (6.10, 0, W), np.pi, .5); p.box((0, .52, .95), (1.00, .52, .22), "#7a3a2c", .020, gloss=.2, seg=.4, grain=1); p.box((0, 1.055, .93), (1.06, .025, .27), "#a08252", .014, gloss=.5, grain=0, seg=.5); [p.box((x, .52, 1.176), (.20, .40, .010), "#93493a", .008, gloss=.2) for x in (-.72, -.24, .24, .72)]; p.box((0, 1.62, .04), (1.02, .50, .03), "#8a6a44", .012, seg=.5, grain=0)
    for a in (1, -1): p.cyl((a * 1.02, 1.20, 1.12), .032, 1.20, BRASS, seg=10, gloss=.7); p.box((a * 1.03, 1.2, .05), (.03, 1.2, .04), DARK, .01)
    for i in range(10): x = -.99 + i * .22; p.box((x, 2.46, .66), (.110, .014, .64), ("#b23a3a", "#ddd0b4")[i % 2], .010, rot(.22), knit=.3, gloss=.05, dent=.003); p.box((x, 2.275, 1.285), (.108, .055, .008), ("#b23a3a", "#ddd0b4")[i % 2], .008, knit=.3, gloss=.05, dent=.002)
    p.box((-.55, 1.30, .92), (.26, .22, .17), "#8f9aa3", .025, gloss=.8, dent=.002); p.box((-.55, 1.17, 1.095), (.22, .012, .055), "#3a3d42", .006, gloss=.6); [p.cyl((-.55 + g * .10, 1.28, 1.10), .018, .035, "#2a2c30", seg=9, gloss=.6) for g in (1, -1)]; p.cyl((-.55, 1.55, .92), .13, .045, "#b98b3c", seg=16, gloss=.8); [p.ball((-.66 + i * .055, 1.43, 1.093), .012, ("#5dff6a", "#ffb347", "#c8413c")[i % 3], 7, glow=.6) for i in range(5)]
    for i in range(6): p.cyl((.02 + (i % 3) * .095, 1.13 + .0 * i, .88 + (i // 3) * .10), .036, .050, "#ddd0b4", .042, seg=12); p.cyl((.02 + (i % 3) * .095, 1.135, .88 + (i // 3) * .10), .0415, .020, "#b23a3a", b=.003, seg=12)
    p.cyl((.62, 1.09, .92), .16, .008, "#cfc6b2", b=.004, seg=22, gloss=.5)
    for i in range(7): a = i * .9; p.tube([(.62 + np.sin(t + a) * .036 + np.sin(a) * .085, 1.115 + (.045 if i == 6 else 0), .92 + np.cos(t + a) * .036 + np.cos(a) * .085) for t in np.linspace(0, 2 * np.pi, 9)], .020, ("#7a4526", "#c2546a", "#ddd0b4")[i % 3], 7, gloss=.4, dent=0)
    for y in (1.42, 1.78): p.box((0, y, .14), (.92, .012, .09), WOOD, .006, grain=0, seg=.5); s_ = [p.cyl((-.82 + i * .150, y + .072, .14), .045, .060, ("#ddd0b4", "#b23a3a", "#3f6f8a", "#d6a337", "#5b3a22")[(i * 2 + int(y * 10)) % 5], seg=11, gloss=.5) for i in range(12) if not 3 < i < 8]
    p.box((0, 1.77, .10), (.40, .30, .020), "#1d1e21", .012, gloss=.4); p.s.light(p.at(0, 2.25, .75), "#ffcf96", 16, .10); [p.cyl((x, .34, 1.62), .022, .34, "#3a3d42", seg=9, gloss=.6) or p.cyl((x, .70, 1.62), .165, .030, "#8a3d38", b=.018, seg=18, gloss=.2) or p.cyl((x, .015, 1.62), .16, .015, "#3a3d42", seg=16) for x in (-.55, .15)]; p.end()
    # machines full of sweets
    for x, c, c2, sd in ((-1.42, "#b23a3a", "#8c2328", 4), (-2.42, "#2f6b45", "#1f4d3a", 9)):
        p = Place(s, (x, 0, W), np.pi, .5); q = np.random.default_rng(sd); p.box((0, 1.0, .36), (.44, 1.0, .35), c, .030, gloss=.5, seg=.5, dent=.004); p.box((-.09, 1.20, .712), (.295, .60, .008), "#15161a", .010, gloss=.95, dent=0); p.box((.315, 1.25, .714), (.085, .30, .010), "#2a2c30", .008, gloss=.5); p.box((-.09, .30, .714), (.28, .10, .010), "#101114", .012, gloss=.6); p.box((0, 1.90, .714), (.40, .070, .010), c2, .010, gloss=.3)
        for j in range(5):
            y = .72 + j * .225; p.box((-.09, y - .012, .722), (.275, .006, .006), "#8f9aa3", .003, gloss=.7, dent=0)
            for i in range(5): h = q.uniform(.050, .075); p.box((-.30 + i * .105, y + h, .725), (.036, h, .008), ("#d6a337", "#c8413c", "#4f8fc2", "#ddd0b4", "#5f8f56", "#c2546a")[q.integers(6)], .005, gloss=.7, glow=.22, dent=0)
        [p.box((.285 + (i % 3) * .030, 1.36 - (i // 3) * .034, .727), (.011, .012, .004), "#cfc6b2", .002, dent=0) for i in range(12)]; p.box((.315, 1.47, .727), (.055, .025, .003), "#6dff8a", .002, glow=.5, dent=0); p.end(); s.light(p.at(-.09, 1.4, 1.0), "#cfe0ff", 1.6, .1)
    # baggage belt: a long loop with rubber flaps; the cases ride on it live
    p = Place(s, (-3.55, 0, .55), 0, .4); L, A = 1.15, .62; loop = lambda t, r: ((lambda u: (L * (1 - 2 * u), 0, r) if t < .5 else (-L * (1 - 2 * u), 0, -r))((t % .5) * 2))
    def ring(t, r):   # a stadium: two straights and two half circles
        P = 4 * L + 2 * np.pi * r; d = (t % 1) * P
        if d < 2 * L: return (-L + d, r)
        d -= 2 * L
        if d < np.pi * r: return (L + np.sin(d / r) * r, np.cos(d / r) * r)
        d -= np.pi * r
        if d < 2 * L: return (L - d, -r)
        d -= 2 * L; return (-L - np.sin(d / r) * r, -np.cos(d / r) * r)
    sh = lambda r0, y0, r1, y1, col, n=56, m=1, **k: p.sheet(lambda u, w: (lambda a, b: (a[0] + (b[0] - a[0]) * w, y0 + (y1 - y0) * w, a[1] + (b[1] - a[1]) * w))(ring(u, r0), ring(u, r1)), n, m, col, **k)
    sh(A + .30, 0, A + .30, .34, "#8f9aa3", gloss=.7); sh(A + .30, .34, A + .24, .37, "#aab3ba", gloss=.8); sh(A + .24, .37, A + .22, .33, "#aab3ba", gloss=.8); sh(A + .22, .33, A - .20, .345, "#26272b", m=3, gloss=.25); sh(A - .20, .345, A - .24, .42, "#8f9aa3", gloss=.7); sh(A - .24, .42, .02, .62, "#7d8790", gloss=.6, m=4)
    p.box((0, 1.15, 0), (.05, .55, .05), "#3d3a38", .012); p.box((0, 1.86, 0), (.72, .20, .05), "#1d1e21", .030, gloss=.5); p.end()
    # a cart somebody left
    p = Place(s, (-.35, 0, 2.30), .5, .7); [p.box((0, .20 + i * 0, z), (.30, .012, .012), "#8f9aa3", .005, gloss=.8) for z in (.18, -.18)]; p.box((0, .19, 0), (.30, .008, .19), "#6d767e", .005, gloss=.6); [p.cyl((x, .07, z), .065, .018, COAL, seg=12, R=FLAT) for x in (.24, -.24) for z in (.17, -.17)]; [p.tube([(-.29, .19, z), (-.33, .92, z)], .012, "#8f9aa3", 7, gloss=.8, dent=0) for z in (.18, -.18)]; p.tube([(-.33, .92, .18), (-.34, .95, 0), (-.33, .92, -.18)], .016, "#b23a3a", 8, gloss=.4)
    for x, y, z, h, c in ((-.02, .33, 0, (.24, .13, .16), "#7a4a2a"), (.02, .555, .01, (.20, .095, .14), "#3f6f8a")): p.box((x, y, z), h, c, .022, rot(0, .06, 0), gloss=.35, dent=.004, seg=.2); [p.box((x + g * h[0] * .55, y, z), (.014, h[1] + .004, h[2] + .004), "#d6b36a", .003, rot(0, .06, 0), dent=0) for g in (1, -1)]; p.tube([(x - .05, y, z + h[2]), (x - .04, y, z + h[2] + .035), (x + .04, y, z + h[2] + .035), (x + .05, y, z + h[2])], .009, "#3a2417", 6)
    p.end()

# ------------------------------------------------------------------ the vault
@behind
def vault(s):
    W = 2.145; p = Place(s, (0, 0, W), np.pi, .3); y = 1.42; ST, D2 = "#7d868f", "#565d66"; disc = lambda c, prof, col, seg=40, **k: p.turn((c[0], c[1], c[2]), prof, col, seg, FLAT, **k)
    p.box((0, 1.42, .03), (1.42, 1.42, .03), "#4b4f56", .015, gloss=.5, seg=.4); disc((0, y, .06), [(1.22, 0), (1.24, .04), (1.16, .10), (1.06, .11), (1.04, .02)], "#6a727b", gloss=.75, dent=.002); disc((0, y, .06), [(1e-3, .02), (1.00, .02), (1.02, .05), (1.00, .15), (.93, .19), (.72, .19), (.70, .16), (.60, .16), (.58, .21), (1e-3, .22)], ST, gloss=.8, dent=.003)
    for i in range(16): a = i * np.pi / 8; p.cyl((np.sin(a) * .82, y + np.cos(a) * .82, .272), .046, .026, BRASS, b=.010, seg=12, R=FLAT, gloss=.85); p.ball((np.sin(a) * 1.13, y + np.cos(a) * 1.13, .165), .030, D2, 8, (1, 1, .6), gloss=.7)
    disc((0, y, .27), [(1e-3, 0), (.20, 0), (.19, .05), (.10, .07), (.085, .15), (1e-3, .16)], D2, 26, gloss=.8); p.tube([(np.sin(t) * .40, y + np.cos(t) * .40, .40) for t in np.linspace(0, 2 * np.pi, 33)], .030, BRASS, 9, gloss=.85, dent=0)
    for i in range(5): a = i * 2 * np.pi / 5 + .3; p.tube([(np.sin(a) * .06, y + np.cos(a) * .06, .39), (np.sin(a) * .40, y + np.cos(a) * .40, .40)], .022, BRASS, 8, gloss=.85, dent=0); p.ball((np.sin(a) * .40, y + np.cos(a) * .40, .40), .044, BRASS, 10, gloss=.85)
    p.ball((0, y, .43), .070, BRASS, 14, (1, 1, .6), gloss=.85); [p.cyl((1.20, y + g * .55, .17), .075, .13, D2, seg=14, gloss=.7) or p.box((1.08, y + g * .55, .20), (.16, .055, .030), D2, .010, gloss=.7) for g in (1, -1)]
    p.box((-1.21, .50, .075), (.10, .17, .020), "#2a2c30", .012, gloss=.5); p.box((-1.21, .61, .098), (.070, .030, .004), "#6dff8a", .003, glow=.55, dent=0); [p.box((-1.255 + (i % 3) * .045, .535 - (i // 3) * .045, .100), (.015, .015, .005), "#b9b2a4", .003, dent=0) for i in range(12)]
    p.ball((0, 2.93, .13), .075, "#ff4a36", 12, (1, 1, .8), glow=.7); p.cyl((0, 2.93, .06), .10, .025, D2, seg=16, R=FLAT, gloss=.6); p.box((0, 2.74, .070), (.62, .085, .012), "#b98b3c", .010, gloss=.7); p.end(); s.light((0, 2.75, 1.55), "#ffc98a", 5, .10).light((0, 2.85, 1.95), "#ff3a2a", 1.2, .08)

# ------------------------------------------------------------------ the hill
def cabin(s, c, ry, h0=0.0):
    p = Place(s, c, ry, .35); L = "#7a4c2c"; w, d, n, r = 1.75, 1.35, 9, .115
    for i in range(n):
        y = .10 + i * r * 1.80
        for g in (1, -1): p.cyl((0, y, g * d) if g < 0 else (0, y, d), r, w + .20, srgb(L) * rng.uniform(.85, 1.12), seg=9, R=rot(0, 0, np.pi / 2), dent=.008) if g < 0 else None; p.cyl((g * w, y + r * .9, 0), r, d + .20, srgb(L) * rng.uniform(.85, 1.12), seg=9, R=rot(np.pi / 2), dent=.008)
        for x0, x1 in (((-w - .20, -1.42), (-.62, -.34), (.34, .62), (1.42, w + .20)) if .55 < y < 1.42 else ((-w - .20, -.34), (.34, w + .20)) if y < 1.72 else ((-w - .20, w + .20),)): p.cyl(((x0 + x1) / 2, y, d), r, (x1 - x0) / 2, srgb(L) * rng.uniform(.85, 1.12), seg=9, R=rot(0, 0, np.pi / 2), dent=.006)
    T = .10 + n * r * 1.80
    for k in range(7): f = k / 7; [p.cyl((0, T + .02 + k * .165, g * (d - .02)), .095, (w + .05) * (1 - f) - .02, srgb(L) * rng.uniform(.85, 1.1), seg=8, R=rot(0, 0, np.pi / 2)) for g in (1, -1)]
    A = np.arctan2(1.25, w + .10)
    for g in (1, -1): p.box((g * 1.06, T + .60, 0), (1.32, .050, d + .42), "#5b3a26", .02, rot(0, 0, -g * A), seg=.6); p.box((g * 1.05, T + .69, 0), (1.30, .085, d + .44), "#e3eaf5", .075, rot(0, 0, -g * A), sss=.35, seg=.4, dent=.03)
    p.ball((0, T + 1.33, 0), .16, "#e3eaf5", 10, (1.1, .7, 11), sss=.35); p.box((-.95, T + 1.0, -.45), (.24, .85, .24), "#7d6a5c", .03, seg=.3, dent=.02); p.box((-.95, T + 1.87, -.45), (.30, .06, .30), "#6b5a4e", .02); p.ball((-.95, T + 1.95, -.45), .27, "#e8eef8", 10, (1, .32, 1), sss=.35)
    p.box((0, .86, d + .02), (.34, .80, .05), "#8c2328", .02, grain=1, gloss=.2); p.ball((.22, .84, d + .09), .032, BRASS, 8, gloss=.8); [p.box((g * .39, .86, d + .05), (.055, .86, .07), DARK, .012, grain=1) for g in (1, -1)]; p.box((0, 1.74, d + .05), (.46, .055, .08), DARK, .012); wreath(p, 0, 1.18, .19, d + .10, 16)
    for g in (1, -1):
        x = g * 1.02; p.box((x, .98, d - .02), (.40, .42, .02), "#ffcf7a", .01, glow=.8, emit=.6); [p.box((x, .98 + a, d + .03), (.44, .035, .06), DARK, .01, grain=0) for a in (.43, -.43)]; [p.box((x + a, .98, d + .03), (.035, .46, .06), DARK, .01, grain=1) for a in (.42, -.42)]; p.box((x, .98, d + .02), (.018, .42, .02), DARK, .005); p.box((x, .98, d + .02), (.40, .018, .02), DARK, .005); p.box((x, .56, d + .12), (.50, .035, .12), "#e3eaf5", .030, sss=.35, dent=.01); s.light(p.at(x, 1.0, d + .55), "#ffb45a", 14, .25)
        if g > 0:   # a little tree in this one, a cat in the other
            for y, a, h in ((.62, .20, .24), (.76, .155, .22), (.90, .11, .20)): p.turn((x + .13, y, d + .004), [(a, 0), (a * .45, h * .6), (.004, h)], "#1f4d3a", 9, R=np.diag([1, 1, .06]).astype(np.float32), dent=0)
            [p.ball((x + .13 + bx, by, d + .022), .014, bc, 6, sss=1, glow=.7) for bx, by, bc in ((-.10, .68, "#ff7a5a"), (.05, .70, "#ffd27a"), (.12, .66, "#7ab8ff"), (-.05, .82, "#ffd27a"), (.07, .84, "#ff7a5a"), (0, .97, "#7ab8ff"))]; star(p, (x + .13, 1.13, d + .02), .050, .006, "#ffd27a", rot(np.pi / 2), glow=.8)
        else:
            K = "#2a2320"; p.ball((x - .05, .68, d + .004), .105, K, 10, (1, 1.15, .12), dent=0); p.ball((x + .01, .85, d + .006), .070, K, 10, (1, .92, .16), dent=0); [p.turn((x + .01 + e * .040, .895, d + .006), [(.026, 0), (.003, .055)], K, 5, R=np.diag([1, 1, .2]).astype(np.float32), dent=0) for e in (1, -1)]
            p.tube([(x - .13, .60, d + .012), (x - .22, .62, d + .012), (x - .25, .72, d + .012), (x - .21, .79, d + .012)], [.018, .018, .016, .011], K, 6, dent=0)
    p.box((0, -.02, d + .55), (1.2, .07, .50), "#6b4a30", .02, grain=0, seg=.5); p.box((0, .058, d + .55), (1.18, .012, .48), "#dfe7f4", .010, sss=.3, seg=.3, dent=.012); p.ball((.62, 1.62, d + .16), .075, "#ffd98a", 10, glow=.95); p.box((.62, 1.74, d + .12), (.05, .03, .09), COAL, .01); s.light(p.at(.62, 1.6, d + .40), "#ffc27a", 9, .1)
    for i in range(9): j = (0, 1, 2, 3, 0, 1, 2, 0, 1)[i]; k = (0, 0, 0, 0, 1, 1, 1, 2, 2)[i]; p.cyl((-1.25 + (j + k * .5) * .17 - .28, .16 + k * .148, d + .42), .082, .20, "#8a5a36", seg=9, R=FLAT); p.cyl((-1.25 + (j + k * .5) * .17 - .28, .16 + k * .148, d + .622), .064, .004, "#c79a68", b=.002, seg=9, R=FLAT, dent=0)
    p.end(); garland(s, p.at(-w - .1, T - .06, d + .42), p.at(w + .1, T - .06, d + .42), .10, .070, step=.13); s.bulbs(p.at(-w - .2, T + .02, d + .50), p.at(w + .2, T + .02, d + .50), .16, 18); return p

def lamp_post(s, c, h=2.1):
    p = Place(s, c, 0, .5); K = "#23262b"; p.cyl((0, .10, 0), .10, .10, K, .06, seg=12, gloss=.5); p.cyl((0, h / 2, 0), .030, h / 2, K, .024, seg=9, gloss=.5); p.cyl((0, h, 0), .07, .02, K, seg=12, gloss=.5); p.ball((0, h + .12, 0), .095, "#ffdf9a", 12, (1, 1.15, 1), glow=.95); p.turn((0, h + .20, 0), [(.125, 0), (.06, .07), (.012, .11)], K, 12, gloss=.5); p.ball((0, h + .28, 0), .10, "#e8eef8", 9, (1, .42, 1), sss=.35)
    for i in range(16): a = i * 1.1; p.ball((np.sin(a) * .05, h * .32 + i * .055, np.cos(a) * .05), .048, srgb("#33603a") * rng.uniform(.8, 1.2), 6, (1, .7, 1)); i % 4 == 2 and p.ball((np.sin(a) * .085, h * .32 + i * .055, np.cos(a) * .085), .014, "#ffd27a", 6, sss=1, glow=.6)
    p.end(); s.bow(p.at(0, h * .80, -.05), .15, "#b23a3a", np.pi); s.light(p.at(0, h + .12, 0), "#ffc27a", 26, .12); return p

def sled(s, c, ry):
    p = Place(s, c, ry, .7)
    for g in (1, -1): p.tube([(-.52, .06, g * .19), (.38, .05, g * .19), (.56, .12, g * .19), (.60, .26, g * .19), (.50, .30, g * .19)], .018, "#b23a3a", 7, gloss=.5); [p.box((x, .14, g * .19), (.018, .08, .018), DARK, .006) for x in (-.36, .02, .34)]
    for i in range(4): p.box((-.02, .235, -.165 + i * .11), (.48, .014, .046), "#a87a48", .008, grain=0)
    p.tube([(.52, .28, .19), (.72, .16, .10), (.86, .06, .02), (.98, .05, -.12)], .010, "#ddd0b4", 6); p.end()
    for x, z, h, col, rb in ((-.24, 0, (.15, .11, .13), "#2f6b45", "#d8ab45"), (.10, .03, (.12, .15, .12), "#a92b30", "#d8ab45")): s.gift(p.at(x, .25, z), h, col, rb, ry + .2, .9)
    return p

@behind
def hill(s, h):
    x, z, ry = CABIN; cabin(s, (x, h(x, z - 1.5) - .02, z), ry)
    for x, z in LAMPS: lamp_post(s, (x, h(x, z) - .02, z))
    x, z, ry = SLED; sled(s, (x, h(x, z), z), ry); x, z, r = POND
    p = Place(s, (x, h(x, z) + .02, z), 0, .3); p.cyl((0, 0, 0), r, .012, "#9db9d4", b=.004, seg=48, gloss=.95, dent=0)
    def bank(u, w):   # a soft bank of shovelled snow all the way round the ice
        t = -u * 2 * np.pi; g = .10 + .035 * np.sin(t * 3 + 1) + .02 * np.sin(t * 7); R = r - .05 + (.34 + .06 * np.sin(t * 5)) * w; return (np.sin(t) * R, .008 + g * np.sin(np.pi * min(1, w * 1.12)) ** .8 - .16 * max(0, w - .86), np.cos(t) * R)
    p.sheet(bank, 56, 7, "#e6edf8", sss=.35, gloss=.05, dent=.012)
    p.end()
# the cabin: x, z, which way its door looks; lamp posts: x, z; the sled; the pond with its skater: x, z, radius (decor.js knows it too)
CABIN, LAMPS, SLED, POND = (.7, 6.8, np.pi - .10), ((-.55, 4.3), (1.95, 4.3)), (2.5, 2.4, 2.6), (-2.6, 2.9, 1.15)
