"""Cornbot, his cardboard decoy, Commander the Doberman, and the tiny violinist."""
import sys
import numpy as np
from sdf import *
from people import eyeball, sparkle, eyelid, mouth, weigh, SHAPES

def cornbot():
    """Stands .62 tall. Feet at y=0."""
    b = [["root", -1, [0, 0, 0]], ["body", 0, [0, .10, 0]], ["top", 1, [0, .33, 0]], ["armL", 1, [.125, .30, .01]], ["foreL", 3, [.185, .225, .03]], ["handL", 4, [.225, .165, .055]],
         ["armR", 1, [-.125, .30, .01]], ["foreR", 6, [-.185, .225, .03]], ["handR", 7, [-.225, .165, .055]], ["legL", 1, [.050, .10, 0]], ["legR", 1, [-.050, .10, 0]],
         ["eyeL", 2, [.048, .368, .1375]], ["eyeR", 2, [-.048, .368, .1375]], ["browL", 2, [.049, .418, .1245]], ["browR", 2, [-.049, .418, .1245]], ["leaf", 2, [0, .49, 0]], ["leafL", 15, [.02, .50, 0]], ["leafR", 15, [-.02, .50, 0]]]
    c = Clay("cornbot", b)
    R = lambda y: .138 * np.sqrt(max(1e-4, 1 - ((y - .295) / .222) ** 2)) ** .9 if y > .295 else .138 * np.sqrt(max(1e-4, 1 - ((y - .295) / .245) ** 2)) ** .75
    ker = []; rows = np.arange(.085, .505, .0335)
    for i, y in enumerate(rows):
        r = R(y); n = max(6, int(round(2 * np.pi * r / .0365)))
        for j in range(n): a = 2 * np.pi * (j + .5 * (i % 2)) / n; ker.append(box((np.sin(a) * r, y, np.cos(a) * r), (.0178, .0162, .0135), .0095, rot(0, a)))
    face = ell((0, .355, .02), (.104, .092, .122)); core = union([ell((0, .295, 0), (.139, .222, .139)), ell((0, .27, 0), (.134, .19, .134))], .02)
    body = union([union(ker, .0035), core], .006); smooth = ell((0, .295, 0), (.1535, .232, .1535))
    tb = weigh(c, [("body", (0, .08, 0), (0, .20, 0), .12), ("top", (0, .33, 0), (0, .46, 0), .12)], .35)
    c.add(body, "#f2b92c", 9000, .0042, tb, gloss=.34, sss=.55, dent=.0006, paint=lambda v, n, col: col * (.93 + .16 * noise(v, 30))[:, None] * (1 - .28 * np.clip((.13 - np.hypot(v[:, 0], v[:, 2])) / .03, 0, 1) * (np.abs(v[:, 1] - .3) < .12))[:, None])
    for s, g in (("L", 1), ("R", -1)):
        e = V(*b[11 if g > 0 else 12][2]); q = rot(-.05, g * .36, 0)
        c.add(box(e, (.0205, .0270, .009), .0085, q), "#17181b", 500, .0030, "eye" + s, gloss=.97, dent=0); c.add(box(e + V(-g * .001 + .005, .012, .0095), (.0062, .0072, .003), .0028, q), "#9dff4e", 90, .0018, "eye" + s, glow=.75, dent=0)
        br = V(*b[13 if g > 0 else 14][2]); c.add(cap(br + V(-g * .017, -.001, .006), br + V(g * .017, .001, -.004), .0062, .0056), "#7ddb2e", 180, .0028, "brow" + s, glow=.55, dent=.0004)
    # headphones
    c.add(chain([(np.sin(a) * .150, .335 + np.cos(a) * .185, -.012) for a in np.linspace(-1.55, 1.55, 15)], [.0125] * 15), "#232428", 900, .005, "top", gloss=.55)
    for g in (1, -1):
        c.add(cyl((g * .146, .335, -.008), .046, .020, .010, rot(0, 0, np.pi / 2)), "#1e1f23", 500, .005, "top", gloss=.6); c.add(torus((g * .166, .335, -.008), .030, .0034, rot(0, 0, np.pi / 2)), "#7dff5a", 260, .0028, "top", glow=.9, dent=0)
        c.add(cap((g * .168, .322, -.008), (g * .168, .348, -.008), .0036), "#7dff5a", 80, .0024, "top", glow=.9, dent=0)
    # leaves up top
    def blade(a, L, w, up, o=(0, 0, 0)):
        pts = [V(*o) + V(np.sin(a) * L * t * (.35 + .75 * t), .478 + L * up * (t - .30 * t * t), np.cos(a) * L * t * (.35 + .75 * t)) for t in np.linspace(0, 1, 7)]; wd = [.5, .9, 1.0, .92, .72, .42, .10]; side = V(np.cos(a), 0, -np.sin(a)) ; sg = []
        for i in range(6):
            for k in (-1, 0, 1): sg.append(cap(pts[i] + side * k * w * wd[i] * .55, pts[i + 1] + side * k * w * wd[i + 1] * .55, w * wd[i] * .40, w * wd[i + 1] * .40))
        return union(sg, .008)
    lf = lambda v, n, col: col * (.86 + .22 * noise(v * V(1, .3, 1), 70) + .30 * np.clip((v[:, 1] - .47) / .12, 0, 1))[:, None]
    for bn, bl in (("leaf", [(0.2, .13, .028, 1.5), (3.3, .12, .027, 1.4)]), ("leafL", [(1.35, .115, .025, 1.25), (2.4, .10, .023, 1.2)]), ("leafR", [(-1.35, .115, .025, 1.25), (-2.2, .11, .023, 1.2)])):
        c.add(union([blade(*q) for q in bl], .006), "#6fa62c", 900, .0045, bn, gloss=.2, sss=.6, paint=lf)
    # husk skirt, leaf arms, hands, feet
    husk = []
    for a in np.linspace(0, 2 * np.pi, 7)[:-1] + .5:
        d = V(np.sin(a), 0, np.cos(a)); husk.append(both(ell(d * .078 + V(0, .150, 0), (.085, .100, .085)), box(d * .118 + V(0, .13, 0), (.058, .12, .058), .02, rot(0, a)), .02))
    hs = both(union(husk, .004), box((0, .10, 0), (.3, .088, .3), .01), .012); c.add(hs, "#5f9427", 1500, .006, "body", gloss=.2, sss=.5, paint=lambda v, n, col: col * (.85 + .25 * noise(v * V(1, .3, 1), 60) + .5 * np.clip((v[:, 1] - .12) / .07, 0, 1))[:, None])
    for s, g, i in (("L", 1, 3), ("R", -1, 6)):
        A, E, W = V(*b[i][2]), V(*b[i + 1][2]), V(*b[i + 2][2]); arm = union([chain([A + V(-g * .02, .03, 0), (A + E) / 2 + V(g * .008, .008, 0), E, W], [.016, .032, .029, .016], .006), chain([A + V(-g * .015, .0, -.012), (A + E) / 2 + V(0, -.02, -.015), E + V(-g * .01, -.02, -.012)], [.014, .026, .008])], .01)
        c.add(arm, "#6ba12c", 900, .005, weigh(c, [("arm" + s, A, E, .03), ("fore" + s, E, W, .03)], .3), gloss=.22, sss=.6, paint=lambda v, n, col: col * (.88 + .24 * noise(v * V(1, .4, 1), 60))[:, None])
        u = (W - E) / np.linalg.norm(W - E); h = [ell(W + u * .020, (.022, .022, .022))] + [cap(W + u * .024, W + u * .052 + V(0, 0, dz) + V(g * dx, 0, 0), .0098, .0085) for dz, dx in ((.016, .006), (0, .012), (-.016, .006))] + [cap(W + u * .012 + V(0, 0, .014), W + u * .030 + V(-g * .018, .006, .028), .0095, .0085)]
        c.add(union(h, .007), "#7cb735", 700, .0042, "hand" + s, gloss=.22, sss=.6)
        L = V(g * .050, 0, 0); c.add(both(union([cap(L + V(0, .11, 0), L + V(g * .004, .040, .004), .024, .022), ell(L + V(g * .006, .018, .022), (.034, .030, .050))], .012), box((0, .5, 0), (1, .498, 1), .001), .004), "#4f7d22", 600, .005, "leg" + s, gloss=.2, sss=.5)
    m, tri, N, C = mouth(smooth, .302, V(.9, .7, .2), V(.42, .22, .08), .0036, .82); c.extra["mouth"] = dict(bone="top", names=list(SHAPES), n=len(N), pos=[[round(float(x), 5) for x in m[k].reshape(-1)] for k in SHAPES], idx=tri.reshape(-1).tolist(), nor=[round(float(x), 3) for x in N.reshape(-1)], col=[round(float(x), 3) for x in C.reshape(-1)])
    # wardrobe
    ski = cut(cut(both(union([ell((0, .335, 0), (.164, .206, .164))], 0), box((0, .56, 0), (.3, .250, .3), .01), .01), box((0, .384, .16), (.090, .052, .09), .03), .008), cyl((0, .54, 0), .045, .05), .008)
    c.add(ski, "#24252b", 2600, .0055, "top", part="mask", knit=1, gloss=.03, dent=.0012)
    coat = union([cut(cyl((0, .17, 0), .192, .135, .02, None, .168), cyl((0, .15, .0), .160, .20, .01, None, .148), .01), ], .0); coat = cut(coat, box((0, .10, .19), (.018, .30, .10), .008), .012)
    lap = [cap((s * .030, .285, .162), (s * .085, .335, .128), .016, .022) for s in (1, -1)] + [chain([(np.sin(a) * .158, .318 + .012 * np.cos(a * 2), np.cos(a) * .158) for a in np.linspace(.65, 2 * np.pi - .65, 12)], [.021] * 12)]
    c.add(union([coat] + lap, .010), "#b59a6b", 3400, .006, tb, part="coat", knit=.4, gloss=.05, dent=.002)
    for s, g, i in (("L", 1, 3), ("R", -1, 6)): A, E, W = V(*b[i][2]), V(*b[i + 1][2]), V(*b[i + 2][2]); c.add(chain([A + V(-g * .03, .01, 0), E, W - (W - E) * .2], [.044, .043, .040], .01), "#b59a6b", 700, .006, weigh(c, [("arm" + s, A, E, .03), ("fore" + s, E, W, .03)], .3), part="coat", knit=.4, gloss=.05, dent=.002)
    c.add(cut(union([ell((0, .452, 0), (.212, .014, .190), rot(.08)), cut(ell((0, .485, -.004), (.128, .098, .128)), ell((0, .592, 0), (.050, .034, .10)), .02)], .014), ell((0, .40, 0), (.120, .060, .12)), .004), "#8c7a5e", 2000, .006, "top", part="hat", knit=.5, gloss=.05, dent=.002)
    c.add(torus((0, .478, -.002), .122, .013, None, (1, 1.3, 1)), "#2d2722", 500, .005, "top", part="hat", knit=.3)
    c.add(union([chain([(s * .002, .322, .154), (s * .026, .326, .152), (s * .052, .314, .142), (s * .070, .330, .128)], [.013, .0135, .010, .003]) for s in (1, -1)], .004), "#231a16", 700, .0036, "top", part="stache", knit=.4)
    bow = []
    for i in range(9): a = i * 2.4; e = .35 + .5 * (i / 9); bow.append(torus((.058 + np.cos(a) * .026 * (1.2 - i / 11), .462 + .010 + i * .0036, .060 + np.sin(a) * .026 * (1.2 - i / 11)), .0165, .0050, rot(np.pi / 2 - e, -a + np.pi / 2), (1, 1.7, .8)))
    c.add(union(bow + [ell((.058, .470, .06), (.030, .010, .030))], .002), "#c52c30", 1900, .0032, "top", part="bow", gloss=.8, dent=0)
    return c

def decoy():
    b = [["root", -1, [0, 0, 0]], ["body", 0, [0, .09, 0]], ["armL", 1, [.14, .30, 0]], ["armR", 1, [-.14, .30, 0]], ["lid", 1, [0, .50, 0]]]; c = Clay("decoy", b); cb = "#b58a55"
    c.add(cyl((0, .30, 0), .135, .20, .008), "#e8bd3a", 1500, .006, "body", dent=.003, gloss=.05, paint=lambda v, n, col: col * (.9 + .2 * noise(v, 16))[:, None] * np.where(np.abs(((v[:, 1] - .1) / .055) % 1 - .5) > .42, .82, 1)[:, None])
    for y in (.20, .31): c.add(cyl((.004, y, .002), .1395, .024, .003, rot(.05 if y > .3 else -.08, 0, .06)), "#a9adb2", 700, .005, "body", gloss=.75, dent=.001)
    c.add(cyl((0, .505, 0), .165, .012, .004, rot(.05, 0, -.10)), cb, 600, .005, "lid", dent=.002); c.add(union([box((np.sin(a) * .04, .57, np.cos(a) * .04), (.018, .055, .004), .002, rot(-.4 * np.cos(a), a, 0)) for a in (0, 2.1, 4.2)], .002), "#8fae52", 400, .004, "lid", dent=.001)
    for s, g in (("L", 1), ("R", -1)): c.add(box((g * .20, .30, 0), (.070, .034, .006), .002, rot(0, 0, g * .5)), cb, 240, .004, "arm" + s, dent=.002)
    for g in (1, -1):
        c.add(cyl((g * .046, .405, .131), .032, .006, .002, rot(np.pi / 2)), "#f6f1e4", 200, .0035, "body"); c.add(cyl((g * .046 - .006, .398, .139), .013, .004, .002, rot(np.pi / 2)), "#151515", 100, .0028, "body"); c.add(cap((g * .022, .440, .138), (g * .072, .458, .124), .006), "#151515", 100, .003, "body")
        for z in (.075, -.075): c.add(cyl((g * .115, .040, z), .040, .012, .004, rot(0, 0, np.pi / 2)), "#1c1c20", 260, .004, "root", gloss=.4)
    c.add(chain([(np.sin(a) * .034, .345 - .012 * (np.sin(a) ** 2) * 1.6, .139) for a in np.linspace(-1.2, 1.2, 7)], [.005] * 7), "#151515", 140, .003, "body"); c.add(box((0, .082, 0), (.12, .012, .10), .004), cb, 260, .005, "root"); return c

def commander():
    """A Doberman, nose to +z. Shoulder height about .74."""
    b = [["root", -1, [0, 0, 0]], ["hips", 0, [0, .62, -.27]], ["chest", 1, [0, .63, .12]], ["neck", 2, [0, .74, .27]], ["head", 3, [0, .97, .37]], ["jaw", 4, [0, .955, .42]], ["earL", 4, [.045, 1.055, .335]], ["earR", 4, [-.045, 1.055, .335]],
         ["eyeL", 4, [.041, 1.012, .432]], ["eyeR", 4, [-.041, 1.012, .432]], ["lidL", 4, [.041, 1.012, .432]], ["lidR", 4, [-.041, 1.012, .432]], ["browL", 4, [.041, 1.046, .438]], ["browR", 4, [-.041, 1.046, .438]], ["tail", 1, [0, .70, -.41]]]
    for s, g in (("L", 1), ("R", -1)):
        i = len(b); b += [["fleg" + s, 2, [.085 * g, .60, .16]], ["fshin" + s, i, [.088 * g, .335, .145]], ["fpaw" + s, i + 1, [.088 * g, .055, .155]]]
        i = len(b); b += [["bleg" + s, 1, [.085 * g, .60, -.30]], ["bshin" + s, i, [.092 * g, .37, -.255]], ["bhock" + s, i + 1, [.092 * g, .20, -.37]], ["bpaw" + s, i + 2, [.092 * g, .045, -.345]]]
    c = Clay("commander", b); B = {q[0]: V(*q[2]) for q in b}; blk, tan = srgb("#2b2220"), srgb("#a8602c")
    f = [ell((0, .625, .10), (.118, .165, .185)), ell((0, .64, -.10), (.098, .125, .22)), ell((0, .645, -.30), (.098, .120, .135)), chain([(0, .66, .17), (0, .80, .29), (0, .945, .355)], [.112, .080, .066], .02)]
    skull = [ell((0, .985, .372), (.070, .066, .082)), chain([(0, .968, .425), (0, .950, .52), (0, .943, .590)], [.052, .040, .032], .01), ell((0, .955, .600), (.031, .027, .030))]
    ear = []
    for g in (1, -1): ear.append((("earL" if g > 0 else "earR"), cut(chain([(g * .045, 1.03, .34), (g * .055, 1.12, .335), (g * .052, 1.205, .330)], [.032, .024, .005], .004), chain([(g * .052, 1.05, .375), (g * .058, 1.13, .362), (g * .054, 1.19, .345)], [.018, .015, .003]), .004)))
    lg = []
    for s in "LR":
        A, K, P = B["fleg" + s], B["fshin" + s], B["fpaw" + s]; lg.append(chain([A, K, P + V(0, .02, 0)], [.060, .036, .027], .02)); lg.append(ell(P + V(0, -.022, .028), (.036, .034, .055)))
        A, K, H, P = (B[q + s] for q in ("bleg", "bshin", "bhock", "bpaw")); lg.append(chain([A, K, H, P + V(0, .02, 0)], [.088, .050, .028, .025], .02)); lg.append(ell(P + V(0, -.012, .032), (.035, .034, .053)))
    seg = [("hips", (0, .62, -.38), (0, .64, -.14), .11), ("chest", (0, .63, -.02), (0, .64, .20), .12), ("neck", (0, .76, .27), (0, .90, .34), .07), ("head", (0, .98, .37), (0, .945, .60), .06)]
    for s in "LR": seg += [("fleg" + s, B["fleg" + s] - V(0, .06, 0), B["fshin" + s], .045), ("fshin" + s, B["fshin" + s], B["fpaw" + s], .035), ("fpaw" + s, B["fpaw" + s] - V(0, .02, 0), B["fpaw" + s] + V(0, -.02, .04), .034), ("bleg" + s, B["bleg" + s] - V(0, .05, 0), B["bshin" + s], .060), ("bshin" + s, B["bshin" + s], B["bhock" + s], .035), ("bhock" + s, B["bhock" + s], B["bpaw" + s], .030), ("bpaw" + s, B["bpaw" + s], B["bpaw" + s] + V(0, -.01, .04), .034)]
    ww = weigh(c, seg, .14); ji, hi = c.bi["jaw"], c.bi["head"]
    def w2(v):
        W = ww(v); j = np.clip((.936 - v[:, 1]) / .012, 0, 1) * np.clip((v[:, 2] - .40) / .03, 0, 1); W[:, ji] = W[:, hi] * j; W[:, hi] *= 1 - j; return W
    def coat(v, n, col):
        x, y, z = v.T; t = np.zeros(len(v)); nz = lambda s=30: .010 * noise(v, s)
        t = np.maximum(t, np.clip((.952 + nz() - y) / .008, 0, 1) * np.clip((z - .455) / .02, 0, 1)); t = np.maximum(t, np.clip((.030 + nz() - np.hypot(np.abs(x) - .062, (y - .965) * 1.1)) / .008, 0, 1) * (z > .37))
        t = np.maximum(t, np.clip((.040 + nz() - np.hypot(np.abs(x) - .052, y - .635)) / .01, 0, 1) * (z > .20)); fl = np.abs(x) > .04
        t = np.maximum(t, np.clip((.27 + nz() * 2 - y) / .014, 0, 1) * (z > 0)); t = np.maximum(t, np.clip((.19 + nz() * 2 - y) / .014, 0, 1) * (z < 0)); t = np.maximum(t, np.clip((.40 - y) / .02, 0, 1) * np.clip((.075 - np.abs(x)) / .01, 0, 1) * fl * (z < 0) * .9)
        k = np.clip(t, 0, 1)[:, None]; return (blk * (1 - k) + tan * k) * (.93 + .16 * noise(v, 22))[:, None]
    c.add(both(union([union(f, .05), union(skull, .03), union(lg, .028)], .035), box((0, 1, 0), (2, .998, 2), .001), .004), blk, 13000, .0068, w2, gloss=.42, dent=.0013, paint=coat, knit=.05)
    for n, e in ear: c.add(e, blk, 420, .0048, n, gloss=.3, paint=lambda v, n, col: col * 1.0 + (srgb("#7d5140") - col) * np.clip((n[:, 2:3] - .55) * 2, 0, .8))
    c.add(ell((0, .966, .622), (.021, .016, .015)), "#121012", 200, .0035, "head", gloss=.95, dent=0); c.add(chain([(0, .915, .44), (0, .912, .52), (0, .918, .575)], [.026, .023, .017], .006), tan * .85, 420, .005, "jaw", gloss=.3)
    c.add(union([ell((0, .934, .52), (.019, .006, .058)), ell((0, .930, .575), (.018, .006, .020))], .004), "#c9606a", 260, .0035, "jaw", gloss=.75, sss=1, part="tongue")
    for s, g in (("L", 1), ("R", -1)):
        e = B["eye" + s]; v, t, n, col = eyeball(e, .0205, "#53301a"); c.raw(v, t, n, col, "eye" + s, mat=(0, 1, 0, .1)); c.raw(*sparkle(e, .0205), "eye" + s, mat=(0, 1, 0, .85)); v, t, n, col = eyelid(e, .0205, blk * 1.05, blk * .5); c.raw(v, t, n, col, "lid" + s, mat=(0, .3, 0, 0))
        q = B["brow" + s]; c.add(ell(q + V(0, .002, -.002), (.019, .0105, .013), rot(0, 0, g * -.2)), tan * 1.05, 160, .0035, "brow" + s, gloss=.25)
    c.add(torus((0, .845, .312), .076, .0115, rot(.62), (1, 1.4, 1)), "#23303a", 600, .005, "neck", gloss=.6); c.add(ell((0, .775, .366), (.014, .017, .006)), "#d9b45a", 120, .003, "neck", gloss=1, dent=0)
    c.add(chain([(0, .69, -.40), (0, .735, -.455), (0, .775, -.475)], [.024, .019, .012], .004), blk, 260, .006, "tail", gloss=.3); return c

def violinist():
    """Eight inches of sorrow. Stands .25 tall."""
    b = [["root", -1, [0, 0, 0]], ["body", 0, [0, .10, 0]], ["head", 1, [0, .165, 0]], ["armR", 1, [-.034, .150, .004]], ["bow", 3, [-.030, .150, .062]]]; c = Clay("violinist", b); s1 = "#1b1b20"
    c.add(both(union([ell((0, .115, 0), (.036, .052, .028)), cap((.015, .09, 0), (.017, .015, 0), .016, .013), cap((-.015, .09, 0), (-.017, .015, 0), .016, .013), ell((.018, .009, .010), (.014, .012, .024)), ell((-.018, .009, .010), (.014, .012, .024)), chain([(.034, .150, 0), (.062, .128, .030), (.052, .158, .070)], [.012, .011, .010], .004)], .008), box((0, .5, 0), (1, .4995, 1), .0005), .001), s1, 1700, .0034, "body", knit=.2, dent=.0006)
    c.add(union([ell((0, .200, .002), (.030, .034, .029)), ell((0, .197, .032), (.008, .008, .008)), ell((.029, .198, 0), (.006, .010, .007)), ell((-.029, .198, 0), (.006, .010, .007))], .006), "#cf9670", 900, .0028, "head", sss=.9, dent=.0004)
    for g in (1, -1): c.add(ell((g * .011, .205, .0265), (.0062, .0040, .004)), "#201510", 50, .0016, "head", dent=0); c.add(cap((g * .004, .220, .027), (g * .019, .213, .023), .0026), "#231915", 60, .0016, "head", dent=0); c.add(chain([(g * .002, .188, .034), (g * .012, .186, .031), (g * .020, .178, .024)], [.004, .004, .002]), "#231915", 90, .0018, "head", dent=0)
    c.add(union([cyl((0, .240, 0), .028, .014, .004), cyl((0, .228, 0), .046, .003, .002)], .004), s1, 500, .003, "head"); c.add(ell((.052, .160, .078), (.010, .010, .010)), "#cf9670", 80, .003, "body", sss=.9)
    vi = rot(0, .55, .25); o = V(.014, .170, .062); c.add(union([ell(o + V(.0, 0, 0), (.019, .007, .017), vi), ell(o + V(.022, .003, .013), (.015, .007, .014), vi), cap(o + V(.03, .006, .018), o + V(.066, .012, .040), .0035, .003)], .003), "#a4491f", 500, .0024, "body", gloss=.9, dent=0)
    c.add(chain([(-.034, .150, .004), (-.062, .128, .030), (-.032, .150, .060)], [.012, .010, .009], .004), s1, 300, .003, "armR", knit=.2, dent=.0004); c.add(ell((-.030, .152, .066), (.009, .009, .009)), "#cf9670", 70, .003, "armR", sss=.9)
    c.add(cap((-.050, .166, .040), (.060, .188, .085), .0016), "#e9dcc0", 80, .0016, "bow", dent=0); return c

ALL = dict(cornbot=cornbot, decoy=decoy, commander=commander, violinist=violinist)
if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    out = sys.argv[1]; names = sys.argv[2:] or list(ALL)
    def go(n): ALL[n]().pack(f"{out}/{n}.clay")
    import os
    pids = []
    for n in names:
        pid = os.fork()
        if pid == 0: go(n); os._exit(0)
        pids.append(pid)
    for p in pids: os.waitpid(p, 0)
