#!/usr/bin/env python3
"""Every sound effect in the film, made from scratch: noise, bells, springs, throats and a few orchestra samples.

Writes public/secretsanta-vr/sfx/{sfx.mp3,sfx.json,amb.mp3}. sfx.json gives, for each name, where it starts, how long it is and how loud to play it.
"""
import json, os, sys
import numpy as np
from scipy.signal import butter, sosfilt, stft, istft, fftconvolve
from score import Cue, Grid, SR, save, midi

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/secretsanta-vr/sfx"); os.makedirs(OUT, exist_ok=True)
R = np.random.default_rng(11); S = {}; pi2 = 2 * np.pi
def sfx(name, vol=1.0): # vol: how loud next to the others
  def deco(f): S[name] = (f, vol); return f
  return deco

# ---- building blocks
N = lambda d: int(round(d * SR))
T = lambda d: np.arange(N(d)) / SR
def nz(d): return R.standard_normal(N(d))
def lp(x, f, o=2): return sosfilt(butter(o, f, "lp", fs=SR, output="sos"), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, "hp", fs=SR, output="sos"), x)
def bp(x, a, b, o=2): return sosfilt(butter(o, (a, b), "bp", fs=SR, output="sos"), x)
def ex(d, tau, a=.0015): t = T(d); return np.exp(-t / tau) * np.minimum(1, t / a)
def env(d, *p): return np.interp(T(d), [q[0] for q in p], [q[1] for q in p])
def curve(d, *p): return np.exp(np.interp(T(d), [q[0] for q in p], [np.log(q[1]) for q in p])) # pitches slide by ratio
def osc(f, kind="sin", ph=0):
  p = np.cumsum(f) / SR + ph; return {"sin": lambda: np.sin(pi2 * p), "tri": lambda: 2 * np.abs(2 * (p % 1) - 1) - 1, "saw": lambda: sum(np.sin(pi2 * p * k) / k for k in range(1, 15)), "sq": lambda: sum(np.sin(pi2 * p * k) / k for k in range(1, 16, 2))}[kind]()
def modal(d, parts, a=.001): t = T(d); return sum(g * np.sin(pi2 * f * t + R.random() * 6) * np.exp(-t / tau) for f, tau, g in parts) * np.minimum(1, t / a)
def at(d, *items):
  y = np.zeros(N(d))
  for t, x, *g in items: i = N(max(0, t)); x = x[:max(0, len(y) - i)]; y[i:i + len(x)] += x * (g[0] if g else 1)
  return y
def fit(x, d): x = x[:N(d)]; return np.pad(x, (0, N(d) - len(x)))
def shape(x, fn, n=1024):
  """a filter that moves: fn(freqs, times) gives the gain"""
  f, t, Z = stft(x, SR, nperseg=n, noverlap=n * 3 // 4); return fit(istft(Z * fn(f[:, None], t[None]), SR, nperseg=n, noverlap=n * 3 // 4)[1], len(x) / SR)
def band(d, pts, width=.5, x=None): # noise in a band that slides. width in octaves
  x = nz(d) if x is None else x; return shape(x, lambda f, t: np.exp(-.5 * (np.log2(np.maximum(f, 20) / np.exp(np.interp(t, [p[0] for p in pts], [np.log(p[1]) for p in pts]))) / width) ** 2), 512)
def drive(x, k): return np.tanh(x * k) / np.tanh(k)
def room(x, sec=.35, wet=.2, d=None): n = N(sec); h = R.standard_normal(n) * np.exp(-6 * np.arange(n) / n); h = lp(h, 5000); h /= np.sqrt((h ** 2).sum()); y = np.pad(x, (0, n)); return fit(y + wet * fftconvolve(y, h)[:len(y)], d or len(y) / SR)
def drop(f0, f1, tau, d=None): d = d or tau * 5; t = T(d); return np.sin(pi2 * np.cumsum(f1 + (f0 - f1) * np.exp(-t / (tau * .5))) / SR) * ex(d, tau) # a drum skin
def bubble(f, d=.06, up=1.6): t = T(d); return np.sin(pi2 * np.cumsum(f * (1 + (up - 1) * t / d)) / SR) * np.sin(np.pi * np.minimum(1, t / d)) ** .6 * np.exp(-t / d * 2)
def grains(d, rate, mk, env_=lambda t: 1):
  y = np.zeros(N(d) + N(.6)); t = 0
  while t < d: t += R.exponential(1 / max(1e-3, rate(t) if callable(rate) else rate)); x = mk(t); i = N(min(t, d)); y[i:i + len(x)] += (x * env_(t))[:len(y) - i]
  return y[:N(d)]
def stick(d, rate, res, tau=.02, jit=.25): # things that creak: a sticky surface letting go again and again
  y = np.zeros(N(d)); t = 0
  while t < d: y[min(len(y) - 1, N(t))] += 1 + .5 * R.standard_normal(); t += (1 + jit * R.standard_normal() * .5) / rate(t)
  return sum(g * fftconvolve(y, modal(.12, [(f, tau, 1)]))[:len(y)] for f, g in res)

VOW = dict(A=(730, 1090, 2440), E=(530, 1840, 2480), I=(300, 2250, 3000), O=(480, 880, 2400), U=(320, 800, 2250), V=(620, 1200, 2400), M=(230, 1000, 2100), W=(300, 650, 2200), R=(480, 1300, 1700))
def vox(d, f0, vow, amp, breath=.06, size=1.0, jit=.006, rough=0, tilt=1.15):
  """a singing throat. f0: (time, Hz) points, vow: (time, vowel) points, amp: (time, level) points; size > 1 is a smaller head"""
  t = T(d); wob = np.interp(t, np.arange(0, d + .05, .03), 1 + jit * R.standard_normal(len(np.arange(0, d + .05, .03)))); f = curve(d, *f0) * wob; ph = np.cumsum(f) / SR; c = np.arange(0, len(t), 128); y = np.zeros(len(t)); F = np.array([[VOW[v][i] * size for i in range(3)] for _, v in vow]); tv = [q for q, _ in vow]; Fi = [np.interp(t[c], tv, F[:, i]) for i in range(3)]; mouth = np.interp(t[c], tv, [.35 if v == "M" else .7 if v in "UW" else 1 for _, v in vow])
  H = lambda q: sum(g / np.sqrt(1 + ((q - Fi[i]) / (b * size)) ** 2) for i, (g, b) in enumerate(((1, 75), (.55, 95), (.28, 140)))) + .015
  for k in range(1, int(min(44, 7000 / f.min())) + 1): q = k * f[c]; y += np.interp(np.arange(len(t)), c, H(q) * mouth * (q < 8000)) * np.sin(pi2 * k * ph) / k ** (tilt - .55)
  if rough: y *= 1 - rough * .5 * (1 + np.sin(pi2 * np.cumsum(np.full(len(t), 31.) * wob ** 8) / SR))
  if breath: n = shape(nz(d), lambda q, s: sum(g / np.sqrt(1 + ((q - np.interp(s, tv, F[:, i])) / (170 * size)) ** 2) for i, g in enumerate((.6, .8, .7))), 512); y = y + n * breath * 2 * np.sqrt(np.mean(y ** 2)) / (np.sqrt(np.mean(n ** 2)) + 1e-9)
  return y * env(d, *amp)
def crowd(n, d, fn, spread=.12): # fn(pitch factor, head size) makes one person
  y = np.zeros(N(d))
  for i in range(n): k = [.52, .62, 1.0, 1.12, 1.25, .56, 1.05, 1.5, .6, .95][i % 10] * (1 + .06 * R.standard_normal()); x = fn(k, 1 + .18 * (k - .8)); y += fit(np.concatenate([np.zeros(N(R.random() * spread)), x]), d) * (.7 + .5 * R.random())
  return room(y, .5, .22, d)
def orch(d, fn, trim=0): c = Cue("sfx", d, seed=5); fn(c); y = sum(c.stem(i).mean(1)[:N(d)] * 1.0 for i in c.ev); y = fit(y, d); e = np.ones(len(y)); k = N(min(.12, d / 4)); e[-k:] = np.linspace(1, 0, k); return y * e
def loop(x, d, fade=.5): # a piece of length d that joins up with itself, with a little spare on both ends
  a, k = N(d), N(fade); y = x[:a].copy(); w = np.sqrt(np.linspace(0, 1, k)); y[:k] = x[:k] * w + x[a:a + k] * w[::-1]; p = N(.1); return np.concatenate([y[-p:], y, y[:p]])

# ---- knocks and thumps
@sfx("pin", .9)
def _(): return at(.16, (0, modal(.1, [(190, .03, 1), (430, .018, .7), (1250, .006, .5)])), (0, bp(nz(.02), 900, 5000) * ex(.02, .004), .6))
@sfx("pluck", .7)
def _(): return modal(.4, [(587 * k, .16 / k ** .7, 1 / k) for k in range(1, 9)]) + .2 * bp(nz(.4), 1500, 5000) * ex(.4, .006)
@sfx("thud", 1.0)
def _(): return at(.4, (0, drop(130, 58, .08, .4)), (0, lp(nz(.06), 700) * ex(.06, .015), .8))
@sfx("bodythud", 1.45)
def _(): return at(.7, (0, drop(110, 44, .13, .7), 1.2), (0, lp(nz(.12), 500) * ex(.12, .03), 1), (.05, modal(.3, [(210, .05, .5), (340, .04, .3)])), (.16, drop(90, 50, .06, .3), .4))
@sfx("dun", 1.1)
def _(): return at(1.5, (0, drop(95, 41, .34, 1.5), 1.3), (0, lp(nz(.3), 260) * ex(.3, .08), 1.4), (0, bp(nz(.05), 300, 2500) * ex(.05, .012), .5))
@sfx("gavel", 1.0)
def _(): return at(.4, (0, modal(.3, [(470, .045, 1), (1120, .03, .7), (1730, .016, .4), (150, .06, .9)])), (0, hp(nz(.01), 2000), .4))
@sfx("stamp", 1.15)
def _(): return at(.45, (0, drop(150, 62, .07, .4), 1.2), (0, bp(nz(.08), 300, 3500) * ex(.08, .016), .9), (.1, bp(nz(.05), 1500, 6000) * ex(.05, .02), .15), (.13, modal(.1, [(800, .02, .3)])))
@sfx("chop", .9)
def _(): return at(.32, (0, band(.1, [(0, 900), (.1, 3500)]) * env(.1, (0, 0), (.09, 1), (.1, .2)), .8), (.09, modal(.15, [(330, .03, 1), (880, .02, .8), (1500, .012, .5)])), (.09, bp(nz(.05), 700, 5000) * ex(.05, .01), .9))
@sfx("boots", .75)
def _(): return at(.22, (0, drop(140, 70, .04, .2)), (0, bp(nz(.05), 400, 2600) * ex(.05, .014), .6), (.05, bp(nz(.05), 900, 5000) * ex(.05, .012), .25))
@sfx("pat", .5)
def _(): return at(.12, (0, bp(nz(.05), 300, 1600) * ex(.05, .012)), (0, drop(240, 150, .02, .1), .6))
@sfx("paws", .5)
def _(): return at(.62, *[(k * .14 + .01 * R.random(), bp(nz(.03), 1200, 5200) * ex(.03, .006) + fit(drop(260, 170, .012, .03), .03) * .8, .7 + .3 * R.random()) for k in range(4)])
@sfx("scamper", .7)
def _(): return at(1.0, *[(.92 * (k / 12) ** .9, fit(drop(330 - 8 * (k % 2) * 6, 190, .016, .06), .06) + bp(nz(.06), 900, 4200) * ex(.06, .007) * .8, .55 + .35 * R.random()) for k in range(12)])
@sfx("strut", 1.6)
def _(): # heels in time with the band
  b = 60 / 204 * 2; return at(4.75, *[(k * b, at(.3, (0, modal(.1, [(620, .02, 1), (1500, .012, .7), (260, .03, .7)])), (0, bp(nz(.02), 1500, 6000) * ex(.02, .004), .6), (.075, bp(nz(.05), 500, 3000) * ex(.05, .012), .4)), .8 + .2 * (k % 2)) for k in range(8)])
@sfx("tip", 1.0)
def _(): return at(.14, (0, modal(.12, [(820, .02, 1), (1900, .01, .4), (300, .02, .5)])))
@sfx("tick", 0.85)
def _(): return at(.08, (0, modal(.06, [(2300, .006, 1), (3900, .004, .7), (900, .01, .5)])))
@sfx("click", .8)
def _(): return at(.1, (0, modal(.05, [(1700, .006, 1), (3300, .004, .8), (420, .012, .8)])), (.045, modal(.04, [(2400, .004, .5)])))
@sfx("switch", 1.0)
def _(): return at(.7, (0, modal(.3, [(140, .06, 1.2), (390, .04, .9), (1250, .02, .8), (2750, .01, .6)])), (0, bp(nz(.05), 600, 6000) * ex(.05, .008), .9), (.05, modal(.1, [(900, .01, .5)])), (.06, osc(np.full(N(.6), 100.), "saw") * env(.6, (0, .10), (.6, 0))))
@sfx("shutter", .9)
def _(): return at(.24, (0, bp(nz(.05), 1200, 8000) * ex(.05, .006)), (0, modal(.05, [(2100, .006, .6)])), (.09, bp(nz(.06), 900, 7000) * ex(.06, .012), .8), (.09, modal(.06, [(700, .012, .7)])))
@sfx("snip", 2.11)
def _(): return at(.3, (0, bp(nz(.09), 3500, 9500) * env(.09, (0, .1), (.07, .6), (.09, 0)), .7), (.08, modal(.12, [(3100, .02, 1), (4700, .014, .8), (6900, .01, .5)])), (.08, hp(nz(.02), 3000) * ex(.02, .004), .8))
# ---- wood, doors, chairs
@sfx("creak", .75)
def _(): return stick(.85, lambda t: 34 + 70 * np.sin(np.pi * t / .85) ** 1.5, [(520, 1), (930, .7), (1650, .5), (2500, .2)]) * env(.85, (0, 0), (.08, .8), (.5, 1), (.85, 0))
@sfx("cabinet", .85)
def _(): return at(.5, (0, modal(.1, [(310, .02, 1), (780, .012, .7)])), (.03, stick(.22, lambda t: 70 + 260 * t, [(700, 1), (1300, .6)]) * env(.22, (0, .2), (.15, .6), (.22, 0)), .8), (.26, modal(.2, [(165, .05, 1.2), (420, .03, .8)])), (.26, lp(nz(.05), 1200) * ex(.05, .01), .8))
@sfx("door", 1.2)
def _(): return at(1.1, (0, modal(.1, [(1300, .008, .8), (500, .02, 1)])), (.06, modal(.08, [(900, .01, .6)])), (.1, stick(.55, lambda t: 28 + 90 * t, [(420, 1), (820, .8), (1500, .5)]) * env(.55, (0, 0), (.1, .7), (.4, .5), (.55, 0)), .7), (.68, drop(120, 60, .08, .4), .9), (.68, lp(nz(.05), 900) * ex(.05, .02), .5))
@sfx("roll", .6)
def _(): t = T(1.1); return lp(hp(nz(1.1), 70), 520) * (.55 + .45 * np.sin(pi2 * 13 * t + 2 * np.sin(5 * t)) ** 2) * env(1.1, (0, 0), (.15, 1), (.7, .8), (1.1, 0)) + .25 * stick(1.1, lambda t: 26, [(900, .3), (1700, .2)]) * env(1.1, (0, 0), (.2, 1), (1.1, 0))
@sfx("slide", 0.85)
def _(): return bp(nz(.6), 300, 2600) * env(.6, (0, 0), (.12, 1), (.42, .8), (.6, 0)) * (1 + .3 * np.sin(pi2 * 46 * T(.6)))
@sfx("skid", 1.33)
def _(): f = curve(.7, (0, 1500), (.3, 1150), (.7, 820)); return (osc(f * (1 + .012 * lp(nz(.7), 60) / .05), "saw") * .5 + band(.7, [(0, 1700), (.7, 1000)], .35) * 1.2) * env(.7, (0, 0), (.05, 1), (.45, .7), (.7, 0))
@sfx("couch", .85)
def _(): t = T(.9); return at(1.0, (0, drop(110, 55, .1, .5), .9), (0, lp(nz(.3), 900) * ex(.3, .07), .5), *[(.05 + .13 * k, stick(.12, lambda t: 130 - 30 * k, [(760 - 60 * k, 1), (1450 - 90 * k, .6)]) * ex(.12, .05), .5 / (1 + k * .5)) for k in range(5)])
@sfx("flop", .95)
def _(): return at(.7, (0, band(.18, [(0, 700), (.18, 300)]) * env(.18, (0, 0), (.16, 1), (.18, .5)), .5), (.16, drop(95, 48, .11, .5), 1.1), (.16, lp(nz(.4), 1100) * ex(.4, .09), .7))
# ---- metal and glass
def clink(f, tau=.25, g=1): return modal(tau * 5, [(f, tau, g), (f * 2.32, tau * .6, g * .6), (f * 4.25, tau * .35, g * .35), (f * 6.63, tau * .2, g * .2)])
@sfx("ding", .95)
def _(): return room(modal(1.9, [(1568, .75, 1), (1573, .6, .5), (3136, .35, .4), (4320, .22, .3), (6480, .1, .15)]) + at(1.9, (0, hp(nz(.01), 4000), .15)), .8, .25, 2.0)
@sfx("microding", .9)
def _(): return at(1.2, (0, modal(1.1, [(2093, .32, 1), (2110, .28, .6), (5600, .12, .4), (8900, .05, .2)])), (0, modal(.05, [(700, .01, .5)])))
@sfx("clang", .85)
def _(): return modal(.9, [(410, .22, .9), (977, .2, .8), (1610, .15, .7), (2380, .1, .5), (3700, .06, .4)]) + .3 * bp(nz(.9), 1500, 8000) * ex(.9, .01)
@sfx("clatter", .8)
def _(): return at(.95, *[(t, clink(700 + 1500 * R.random(), .05 + .05 * R.random()) + fit(bp(nz(.03), 1200, 8000) * ex(.03, .006), .03).sum() * 0, .9 * (1 - t * .7) * (.5 + .5 * R.random())) for t in (0, .06, .1, .19, .24, .33, .37, .46, .58, .72)], (0, bp(nz(.05), 500, 5000) * ex(.05, .012), .6))
@sfx("crash", 2.1)
def _(): return at(1.7, (0, drop(140, 60, .07, .4), .8), (0, bp(nz(.5), 700, 9000) * ex(.5, .07), 1), *[(.012 + 1.15 * R.random() ** 2.2, clink(500 + 2600 * R.random() ** 1.6, .04 + .1 * R.random()), .55 * (.4 + .6 * R.random())) for _ in range(30)], (.75, modal(.8, [(620, .02, 0)]) + sum(at(.8, (.05 * k ** .8, clink(1250, .02), .35 * .86 ** k)) for k in range(12))))
@sfx("binthud", .7)
def _(): return at(.35, (0, modal(.25, [(225, .06, 1), (350, .045, .7), (610, .03, .4)])), (0, bp(nz(.08), 700, 5000) * ex(.08, .018), .55))
@sfx("binclang", 1.01)
def _(): return at(.8, (0, modal(.8, [(318, .2, .9), (771, .17, .8), (1243, .13, .7), (2140, .09, .5), (3320, .05, .3)])), (0, bp(nz(.06), 700, 6000) * ex(.06, .012), .5))
@sfx("ornaments", 1.13)
def _(): return at(1.8, *[(1.35 * R.random() ** 1.5, clink(1900 + 2600 * R.random(), .05 + .08 * R.random()), .3 + .6 * R.random()) for _ in range(22)], *[(1.2 * R.random(), hp(nz(.06), 5000) * ex(.06, .012), .22) for _ in range(9)])
@sfx("kaching", 1.0)
def _(): return at(1.4, (0, modal(.08, [(900, .012, 1), (2100, .008, .8)])), (.05, bp(nz(.07), 800, 5000) * ex(.07, .015), .7), (.13, modal(1.2, [(2637, .32, 1), (2650, .3, .7), (5274, .18, .5), (7900, .1, .3)]), .9), (.21, modal(1.1, [(3520, .28, .9), (7040, .12, .4)]), .7), (.3, lp(nz(.12), 1500) * ex(.12, .03), .5), (.42, drop(170, 90, .04, .2), .6))
def glitter(d, n, lo, hi, tau=.12, up=False): return at(d, *[((k / n if up else R.random()) * (d - .35) + .02 * R.random(), modal(tau * 5, [(f := lo * (hi / lo) ** ((k / n * .7 + .3 * R.random()) if up else R.random()), tau, 1), (f * 2.76, tau * .5, .3)]), .35 + .5 * R.random()) for k in range(n)])
@sfx("sparkle", .7)
def _(): return room(glitter(1.3, 22, 2100, 6800, .1, True), .7, .3, 1.7)
@sfx("shimmer", .7)
def _(): return room(orch(2.0, lambda c: (c.note("ork", 0, 84, 2, 90), c.gliss("cel", .1, .9, "G6", "G8", scale=(0, 2, 4, 7, 9), key=7, v=52))) * 3 + glitter(2.0, 26, 2600, 8200, .1) * .10, .9, .3, 2.4)
@sfx("dream", .8)
def _(): return room(glitter(2.4, 40, 1200, 7000, .2, True) * .6 + band(2.4, [(0, 500), (1.6, 3200), (2.4, 5000)], .7) * env(2.4, (0, 0), (1.5, .5), (2.4, 0)) * .5, 1.0, .35, 3.0)
@sfx("sleighbell", 0.53)
def _(): return orch(1.7, lambda c: [c.note("ork", t, 83, .5, v) for t, v in ((0, 92), (.22, 70), (.44, 88), (.66, 66), (.88, 84), (1.05, 60))])
@sfx("tada", .8)
def _(): return orch(1.6, lambda c: (c.note("ork", .0, 55, 1.4, 84), c.note("ork", .24, 55, 1.4, 104), c.note("ork", .24, 83, .8, 90)))
@sfx("gliss", .8)
def _(): return orch(2.2, lambda c: (c.gliss("harp", 0, .75, "G3", "G6", scale=(0, 2, 4, 7, 9), key=7, v=84, ring=1.6), c.gliss("harp", .3, .95, "G4", "D7", scale=(0, 2, 4, 7, 9), key=7, v=60, ring=1.4)))
@sfx("choir", .85)
def _(): return orch(3.2, lambda c: ([c.note("choir", .0, n, 2.6, 108) for n in ("G3", "D4", "G4", "B4", "D5", "G5")], [c.note("vn1t", .1, n, 2.3, 70) for n in ("B5", "D6")], c.gliss("cel", .1, 1.0, "G5", "G7", scale=(0, 2, 4, 7, 9), key=7, v=46), c.swell("choir", (0, .55), (.5, 1), (1.9, .9), (2.8, .2))))
@sfx("sadviolin", .85)
def _(): return orch(1.75, lambda c: (c.mel(("violin", "solo"), Grid(0, bpm=150), "E6:1 D6:.75 C6:.75 B5:1.4", v=92, art=1.08), c.bend("violin", (0, -1), (.12, 0), (.95, 0), (1.05, -.6), (1.2, 0)), c.bend("solo", (0, -1), (.12, 0), (.95, 0), (1.05, -.6), (1.2, 0))))
@sfx("fiddle", .85)
def _(): return orch(3.4, lambda c: (c.mel(("fiddle", "violin"), Grid(.02, bpm=150), "G5:.25 A5 B5 G5 D6 B5 G5 B5 C6 E6 D6 C6 B5 A5 G5 A5 F#5 A5 D6 A5 F#5 G5 A5 F#5 G5:.5 B5:.25 D6 G6:.8", v=100, art=.8)))
@sfx("twang", .85)
def _(): f = curve(.7, (0, 150), (.1, 135), (.7, 128)); return drive(osc(f * (1 + .05 * np.exp(-T(.7) * 5) * np.sin(pi2 * 24 * T(.7))), "saw") * ex(.7, .16) * (1 + .5 * np.sin(pi2 * 24 * T(.7))), 1.6)
@sfx("boing", .8)
def _(): t = T(.95); f = (165 + 190 * t) * (1 + .34 * np.exp(-t * 2.2) * np.sin(pi2 * (11 + 5 * t) * t)); return (osc(f) + .45 * osc(f * 2) + .3 * osc(f * 3) + .15 * osc(f * 5)) * ex(.95, .28, .004)
@sfx("scratch", .8)
def _(): f = curve(.34, (0, 700), (.1, 2600), (.16, 900), (.24, 2900), (.34, 500)); return (osc(f, "saw") * .5 + band(.34, [(0, 900), (.1, 3500), (.18, 1100), (.26, 3800), (.34, 700)], .5) * 1.4) * env(.34, (0, .2), (.04, 1), (.28, .9), (.34, 0))
# ---- electronics
@sfx("beep", 0.98)
def _(): return (osc(np.full(N(.1), 1318.)) + .25 * osc(np.full(N(.1), 2637.))) * env(.1, (0, 0), (.008, 1), (.06, .8), (.1, 0))
for _i, (_a, _b) in enumerate(((697, 1209), (770, 1336), (852, 1477), (941, 1336))):
  S[f"dtmf{_i}"] = ((lambda a=_a, b=_b: (osc(np.full(N(.14), float(a))) + osc(np.full(N(.14), float(b)))) * env(.14, (0, 0), (.005, 1), (.12, 1), (.14, 0))), 1.0)
@sfx("ring", 1.16)
def _(): return at(1.25, *[(t, modal(.5, [(f, .12, 1), (f * 2, .07, .35), (f * 3.9, .02, .2)])) for t, f in ((0, 784), (.12, 988), (.24, 1175), (.36, 988), (.62, 784), (.74, 988), (.86, 1175))])
@sfx("hangup", 0.88)
def _(): return at(.42, (0, osc(curve(.16, (0, 620), (.16, 520))) * env(.16, (0, 0), (.01, 1), (.13, .8), (.16, 0))), (.17, osc(curve(.22, (0, 440), (.22, 330))) * env(.22, (0, 0), (.01, 1), (.12, .8), (.22, 0))))
@sfx("alarm", .55)
def _(): return (osc(np.full(N(.3), 2350.)) + .3 * osc(np.full(N(.3), 4700.))) * env(.3, (0, 0), (.01, 1), (.24, 1), (.3, 0))
@sfx("siren", .75)
def _(): f = np.where((T(1.8) % .9) < .45, 587., 440.); f = lp(f - f[0], 40) + f[0]; return lp(drive(osc(f, "saw"), 1.4), 2600) * env(1.8, (0, 0), (.02, 1), (1.72, 1), (1.8, 0))
@sfx("buzz", 0.99)
def _(): return lp(osc(np.full(N(.65), 108.), "sq") + osc(np.full(N(.65), 115.), "sq"), 1900) * env(.65, (0, 0), (.01, 1), (.58, 1), (.65, 0))
@sfx("zap", .75)
def _(): t = T(.6); f = curve(.6, (0, 2600), (.12, 700), (.6, 90)) * (1 + .5 * np.sign(np.sin(pi2 * 57 * t)) * np.exp(-t * 5)); return (osc(f, "saw") + .6 * band(.6, [(0, 5000), (.6, 700)], 1.0) * (R.random(N(.6)) > .3)) * ex(.6, .16)
@sfx("compute", .55)
def _(): sc = [0, 2, 4, 7, 9, 12, 14, 16]; return at(1.8, *[(k * .1, osc(np.full(N(.07), 660 * 2 ** (R.choice(sc) / 12)), "sq") * env(.07, (0, 0), (.004, 1), (.05, .6), (.07, 0)), .5) for k in range(16)])
@sfx("swarm", 1.51)
def _(): return at(2.2, *[(1.9 * R.random(), osc(curve(.09, (0, f := 500 + 1600 * R.random()), (.09, f * (1.5 + R.random())))) * env(.09, (0, 0), (.02, 1), (.09, 0)), .3 + .4 * R.random()) for _ in range(52)], (0, band(2.2, [(0, 700), (1.1, 2600), (2.2, 900)], .6) * env(2.2, (0, 0), (1.0, .5), (2.2, 0)), .8))
@sfx("hum", .5)
def _(): t = T(.95); return (sum(np.sin(pi2 * 120 * k * t) / k ** 1.1 for k in (1, 2, 3, 4, 6)) + .25 * bp(nz(.95), 200, 1200)) * (1 + .08 * np.sin(pi2 * 7 * t)) * env(.95, (0, 0), (.06, 1), (.86, 1), (.95, 0))
@sfx("winch", .6)
def _(): d = 1.9; f = curve(d, (0, 60), (.25, 118), (1.6, 122), (d, 70)); return (lp(osc(f, "saw"), 1500) * .6 + bp(nz(d), 700, 3000) * .22 * (.5 + .5 * np.sign(osc(f * .5)))) * env(d, (0, 0), (.15, 1), (1.65, 1), (d, 0))
@sfx("flash", .5)
def _(): return at(1.1, (0, bp(nz(.12), 600, 5000) * ex(.12, .03)), (.03, osc(curve(1.0, (0, 2600), (1.0, 7200))) * env(1.0, (0, .0), (.1, .16), (.8, .1), (1, 0))))
# ---- air
@sfx("swish", .6)
def _(): return band(.26, [(0, 900), (.12, 3000), (.26, 1400)], .6) * env(.26, (0, 0), (.11, 1), (.26, 0))
@sfx("whoosh", .85)
def _(): return band(.62, [(0, 350), (.3, 1500), (.62, 500)], .8) * env(.62, (0, 0), (.28, 1), (.62, 0)) + .4 * lp(nz(.62), 220) * env(.62, (0, 0), (.3, 1), (.62, 0))
@sfx("ribbon", .7)
def _(): return band(.55, [(0, 1600), (.55, 6200)], .45) * env(.55, (0, 0), (.1, .7), (.42, 1), (.55, 0)) * (1 + .4 * np.sin(pi2 * 38 * T(.55)))
@sfx("cloth", 0.94)
def _(): return at(.5, *[(t, band(.16, [(0, 500), (.07, 1800), (.16, 700)], .7) * env(.16, (0, 0), (.06, 1), (.16, 0)), g) for t, g in ((0, 1), (.15, .8), (.28, .5))])
@sfx("tissue", 1.24)
def _(): return band(.34, [(0, 1500), (.3, 4500), (.34, 5000)], .7) * env(.34, (0, 0), (.24, .8), (.3, 1), (.34, 0)) * (1 + .5 * lp(nz(.34), 90) / .1 * .3)
@sfx("steam", .6)
def _(): return hp(nz(1.2), 2600) * env(1.2, (0, 0), (.1, 1), (.6, .7), (1.2, 0)) + .15 * osc(curve(1.2, (0, 1700), (.3, 2300), (1.2, 2100))) * env(1.2, (0, 0), (.3, 1), (1.2, 0))
@sfx("wind", .6)
def _(): d = 3.0; return (band(d, [(0, 380), (.9, 640), (1.7, 430), (2.4, 700), (d, 420)], .3) * 1.4 + band(d, [(0, 200), (d, 260)], .7)) * env(d, (0, 0), (.6, 1), (2.0, .8), (d, 0))
@sfx("poof", 1.35)
def _(): return at(.9, (0, drop(130, 60, .06, .4), .7), (0, lp(nz(.8), 1900) * ex(.8, .13, .006)), (0, hp(nz(.8), 3000) * ex(.8, .2, .02), .25))
@sfx("jet", 2.0)
def _(): d = 5.0; return (shape(nz(d), lambda f, t: 1 / (1 + (f / (180 + 260 * np.minimum(t, 3.2) ** 1.3)) ** 2)) * 1.6 + .10 * osc(curve(d, (0, 700), (3.4, 2700), (d, 2900))) * env(d, (0, .2), (3, 1), (d, .3)) + .8 * lp(nz(d), 90)) * env(d, (0, 0), (.5, .35), (2.2, 1), (3.4, .9), (d, 0))
@sfx("jetby", 1.0)
def _(): d = 3.2; return (shape(nz(d), lambda f, t: 1 / (1 + (f / np.interp(t, [0, 1.2, 1.7, d], [500, 2400, 900, 260])) ** 2)) * 1.5 + .22 * osc(curve(d, (0, 980), (1.2, 960), (1.7, 610), (d, 560)), "saw") * .5) * env(d, (0, 0), (.8, .3), (1.35, 1), (2.0, .5), (d, 0))
@sfx("flame", 2.0)
def _(): d = 1.7; return at(d, (0, band(.5, [(0, 220), (.25, 1300), (.5, 500)], .9) * env(.5, (0, 0), (.16, 1), (.5, 0)), 1.2), (.1, (lp(nz(1.6), 420) * 1.5 + .35 * bp(nz(1.6), 500, 2200)) * (1 + .5 * lp(nz(1.6), 18) / .02 * .3).clip(.2, 2) * env(1.6, (0, 0), (.2, 1), (.9, .6), (1.6, 0)), 1), (.2, grains(1.3, 22, lambda t: hp(nz(.008), 2000)), .5))
@sfx("launch", .85)
def _(): return at(.95, (0, (osc(curve(.75, (0, 420), (.6, 2100), (.75, 2500))) + .3 * osc(curve(.75, (0, 840), (.6, 4200), (.75, 5000)))) * env(.75, (0, 0), (.04, .8), (.6, .7), (.75, 0)) * (1 + .1 * np.sin(pi2 * 28 * T(.75)))), (0, band(.8, [(0, 400), (.6, 2600), (.8, 1500)], .8) * env(.8, (0, 0), (.2, 1), (.8, 0)), 1.0))
# ---- paper, tape, ribbon
def crackle(d, rate, lo=1500, hi=9000, tau=.004): return grains(d, rate, lambda t: bp(nz(.02), lo, hi) * ex(.02, tau * (.5 + R.random())), lambda t: .4 + R.random() ** 2)
@sfx("rustle", .65)
def _(): return crackle(.75, 130, 1300, 8500, .006) * env(.75, (0, 0), (.1, 1), (.45, .7), (.75, 0))
@sfx("unroll", 0.88)
def _(): return (band(.7, [(0, 900), (.7, 3200)], .7) * .6 + crackle(.7, 90, 1500, 8000)) * env(.7, (0, 0), (.08, 1), (.55, .8), (.7, 0)) * (1 + .5 * np.sin(pi2 * 19 * T(.7)))
@sfx("papers", .75)
def _(): return at(1.8, *[(1.2 * R.random(), band(.2, [(0, 1200), (.1, 3600), (.2, 1700)], .7) * env(.2, (0, 0), (.08, 1), (.2, 0)), .3 + .5 * R.random()) for _ in range(20)], (0, crackle(1.6, 60), .5))
@sfx("flutter", .6)
def _(): t = T(.85); return band(.85, [(0, 1100), (.85, 2100)], .8) * (.5 + .5 * np.sin(pi2 * (17 + 9 * t) * t)) ** 2 * env(.85, (0, 0), (.1, 1), (.6, .7), (.85, 0))
@sfx("page", .8)
def _(): return at(.95, (0, band(.6, [(0, 700), (.35, 2600), (.6, 1500)], .7) * env(.6, (0, 0), (.3, 1), (.6, 0)), .9), (.05, crackle(.6, 70, 1500, 8000) * env(.6, (0, .4), (.3, 1), (.6, 0)), .7), (.58, bp(nz(.12), 400, 3500) * ex(.12, .025), .8), (.58, drop(180, 90, .03, .15), .3))
@sfx("flip", 1.07)
def _(): return at(.24, (0, band(.14, [(0, 1100), (.14, 3400)], .6) * env(.14, (0, 0), (.1, 1), (.14, 0))), (.12, bp(nz(.06), 700, 5000) * ex(.06, .01), .9))
@sfx("rip", .9)
def _(): d = .7; return (crackle(d, lambda t: 260 + 900 * t, 900, 8500, .003) * 1.2 + band(d, [(0, 1500), (d, 4200)], .7) * .5) * env(d, (0, .3), (.06, 1), (.55, 1), (d, 0))
@sfx("tapepull", 1.43)
def _(): d = .75; return (stick(d, lambda t: 190 + 420 * t, [(1500, 1), (2600, .9), (4100, .6)], .004, .5) + .35 * band(d, [(0, 2000), (d, 4800)], .6)) * env(d, (0, 0), (.04, 1), (.62, 1), (d, 0))
@sfx("tape", 1.35)
def _(): return at(.5, (0, (stick(.34, lambda t: 260 + 700 * t, [(1700, 1), (3000, .9), (4600, .5)], .004, .5) + .3 * band(.34, [(0, 2400), (.34, 5200)], .6)) * env(.34, (0, 0), (.03, 1), (.3, 1), (.34, 0))), (.36, modal(.1, [(1900, .01, 1), (3600, .007, .7)])), (.36, hp(nz(.02), 2500) * ex(.02, .004), .8))
@sfx("zip", .75)
def _(): d = .5; return (stick(d, lambda t: 120 + 340 * t, [(2300, 1), (3700, .8), (1200, .4)], .003, .1) + .25 * band(d, [(0, 1800), (d, 5000)], .5)) * env(d, (0, 0), (.04, .8), (.44, 1), (d, 0))
@sfx("ratchet", .75)
def _(): return at(1.0, *[(k * .052, modal(.05, [(1500, .006, 1), (2900, .004, .7), (520, .01, .6)]), .7 + .3 * R.random()) for k in range(17)])
# ---- wet
@sfx("pop", .7)
def _(): return at(.14, (0, osc(curve(.07, (0, 320), (.05, 1150), (.07, 1250))) * env(.07, (0, 0), (.006, 1), (.04, .7), (.07, 0))), (0, bp(nz(.015), 600, 4000) * ex(.015, .003), .35))
@sfx("plop", .75)
def _(): return at(.24, (0, bubble(330, .11, 2.4)), (0, drop(190, 95, .03, .2), .7), (.09, bubble(620, .05, 1.7), .35))
@sfx("drip", .75)
def _(): x = bubble(980, .05, 1.9); return room(at(.5, (0, x), (.11, bubble(1300, .035, 1.6), .3)), .6, .3, .9)
@sfx("bubble", .7)
def _(): return grains(2.4, lambda t: 17, lambda t: bubble(230 + 620 * R.random(), .05 + .06 * R.random(), 1.4 + .6 * R.random()), lambda t: .3 + .7 * R.random()) * env(2.4, (0, 0), (.3, 1), (1.8, 1), (2.4, 0))
@sfx("squish", .8)
def _(): d = .42; return (band(d, [(0, 500), (.2, 1500), (d, 700)], .5) * (.4 + .6 * np.abs(np.sin(pi2 * 21 * T(d)))) + grains(d, 60, lambda t: bubble(400 + 900 * R.random(), .025), lambda t: .5)) * env(d, (0, 0), (.08, 1), (.3, .7), (d, 0))
@sfx("splat", 1.69)
def _(): return at(.6, (0, drop(170, 80, .05, .3), .8), (0, bp(nz(.35), 350, 4200) * ex(.35, .045), 1), (.03, grains(.4, 70, lambda t: bubble(500 + 1300 * R.random(), .025), lambda t: .6 * np.exp(-t * 6)), .8))
@sfx("sizzle", .6)
def _(): return (hp(nz(1.9), 3200) * .55 + crackle(1.9, 120, 2500, 11000, .002) * 1.1) * env(1.9, (0, 0), (.05, 1), (.7, .6), (1.9, 0))
@sfx("pee", 1.55)
def _(): d = 4.8; return (band(d, [(0, 2600), (d, 2100)], .55) * .45 + grains(d, 95, lambda t: bubble(1100 + 1500 * R.random(), .02), lambda t: .25 + .5 * R.random())) * env(d, (0, 0), (.2, 1), (3.6, .9), (4.0, .3), (4.2, .7), (4.5, .2), (d, 0)) * (1 + .12 * np.sin(pi2 * 3.1 * T(d)))
@sfx("pour", .7)
def _(): d = 2.3; f = curve(d, (0, 480), (d, 1150)); return (shape(nz(d), lambda q, t: np.exp(-.5 * (np.log2(np.maximum(q, 20) / np.interp(t, [0, d], [500, 1200])) / .22) ** 2) * 1.6 + .12 * (q > 1500)) + grains(d, 60, lambda t: bubble((480 + 300 * t) * (1 + R.random()), .03), lambda t: .4)) * env(d, (0, 0), (.15, 1), (2.0, 1), (d, 0))
@sfx("slurp", .8)
def _(): d = .85; return (band(d, [(0, 700), (d, 2600)], .4) * (.45 + .55 * np.sin(pi2 * 27 * T(d) + 3 * np.sin(9 * T(d))) ** 2) + grains(d, 50, lambda t: bubble(500 + 1500 * t, .03, 1.5), lambda t: .5)) * env(d, (0, 0), (.12, 1), (.7, .9), (d, 0))
@sfx("spit", 0.79)
def _(): return at(.8, (0, vox(.12, [(0, 210), (.12, 170)], [(0, "U"), (.12, "V")], [(0, 0), (.02, 1), (.12, 0)]), .7), (.05, bp(nz(.45), 700, 7500) * env(.45, (0, 0), (.02, 1), (.2, .5), (.45, 0)) * (.6 + .4 * np.sign(np.sin(pi2 * 34 * T(.45)))), 1.3), (.2, grains(.5, 40, lambda t: bubble(1400 + 1400 * R.random(), .02), lambda t: .4 * np.exp(-t * 4)), .8))
@sfx("gulp", .9)
def _(): return at(.5, (0, vox(.2, [(0, 180), (.09, 120), (.2, 95)], [(0, "V"), (.2, "U")], [(0, 0), (.03, 1), (.13, .8), (.2, 0)], .02)), (.2, bubble(260, .12, 2.6), 1.0), (.2, drop(200, 90, .03, .2), .5))
# ---- big
@sfx("rumble", 1.13)
def _(): d = 2.2; return lp(nz(d), 130, 3) * (1 + .6 * np.sin(pi2 * 3.3 * T(d) + 2 * np.sin(2.1 * T(d)))) * env(d, (0, 0), (.4, 1), (1.2, .8), (d, 0)) * 3 + .15 * bp(nz(d), 150, 500) * env(d, (0, 0), (.5, 1), (d, 0))
@sfx("thunder", 2.19)
def _(): d = 3.0; return at(d, (0, bp(nz(.5), 300, 6000) * ex(.5, .07) * (1 + np.abs(lp(nz(.5), 60)) * 6)), (.02, lp(nz(2.9), 170, 3) * ex(2.9, .8, .02) * 5 * (1 + .5 * np.sin(pi2 * 4.1 * T(2.9)))), (.18, bp(nz(.4), 150, 2200) * ex(.4, .1), .6), (0, drop(90, 34, .3, 1.2), 1.0))
@sfx("quake", 0.71)
def _(): d = 2.2; return (lp(nz(d), 110, 3) * 4 * (1 + .4 * np.sin(pi2 * 11 * T(d))) + grains(d, 26, lambda t: clink(500 + 1800 * R.random(), .02), lambda t: .22 * R.random()) + grains(d, 15, lambda t: fit(modal(.08, [(300 + 400 * R.random(), .015, 1)]), .08), lambda t: .5)) * env(d, (0, 0), (.2, 1), (1.3, .9), (d, 0))
@sfx("blast", 1.25)
def _(): d = 2.2; return drive(at(d, (0, drop(170, 38, .28, 1.6), 1.5), (0, lp(nz(d), 1400) * ex(d, .2, .004), 1.2), (0, bp(nz(.4), 900, 8000) * ex(.4, .05), .7), (.1, band(1.8, [(0, 1600), (1.8, 260)], .9) * ex(1.8, .5, .05), .8)), 1.4)
@sfx("smash", 1.55)
def _(): return at(1.5, (0, drop(150, 50, .12, .8), 1.2), (0, bp(nz(.4), 250, 5500) * ex(.4, .06), 1.1), *[(.9 * R.random() ** 2, modal(.12, [(250 + 900 * R.random(), .02, 1), (1300 + 900 * R.random(), .01, .5)]), .6 * R.random() + .2) for _ in range(18)], (.05, crackle(.8, 90, 700, 6000, .006) * env(.8, (0, 1), (.8, 0)), .6))
@sfx("treehit", 1.0)
def _(): return at(1.2, (0, drop(130, 55, .09, .5), 1), (0, crackle(.9, lambda t: 260 * np.exp(-t * 4) + 20, 500, 5500, .007) * env(.9, (0, 1), (.9, 0)), 1.2), (.05, band(.7, [(0, 1800), (.7, 700)], .8) * ex(.7, .16, .02), .8), *[(.05 + .6 * R.random(), clink(2000 + 1500 * R.random(), .05), .25) for _ in range(8)])
@sfx("popper", 0.63)
def _(): return at(1.4, (0, bp(nz(.12), 250, 7000) * ex(.12, .012), 1.5), (0, drop(260, 90, .03, .2), 1), (.03, grains(1.2, lambda t: 80 * np.exp(-t * 1.6), lambda t: bp(nz(.05), 1800, 8000) * env(.05, (0, 0), (.02, 1), (.05, 0)), lambda t: .3 * R.random()), .9), (.02, glitter(1.0, 10, 2500, 6000, .05), .2))
@sfx("rocket", .7)
def _(): d = 1.15; return (osc(curve(d, (0, 900), (d, 2500)) * (1 + .02 * np.sin(pi2 * 31 * T(d)))) * .5 + band(d, [(0, 1500), (d, 4200)], .5) * .8) * env(d, (0, 0), (.05, 1), (.85, .5), (d, 0))
@sfx("firework", 1.0)
def _(): return at(2.4, (0, drop(110, 40, .2, 1.0), 1.3), (0, lp(nz(.9), 1500) * ex(.9, .1), 1.1), (.18, grains(1.9, lambda t: 110 * np.exp(-t * 1.7) + 4, lambda t: hp(nz(.02), 2200) * ex(.02, .003), lambda t: .75 * np.exp(-t * .9) * R.random()), 1.0))
@sfx("build", 1.01)
def _(): d = 2.5; ts = np.cumsum([.27 * .93 ** k for k in range(14)]); return at(d, *[(t - .2, modal(.15, [(900 + 160 * (k % 3), .03, 1), (2300, .015, .6), (300, .02, .7)]) + fit(bp(nz(.03), 1000, 6000) * ex(.03, .005), .15) * .6, .8) for k, t in enumerate(ts)], (.35, stick(.5, lambda t: 60 + 90 * np.abs(np.sin(9 * t)), [(1200, 1), (2400, .7)], .008) * env(.5, (0, 0), (.1, .5), (.5, 0)), .7), (1.2, osc(curve(.6, (0, 180), (.3, 330), (.6, 220)), "saw") * env(.6, (0, 0), (.1, .22), (.5, .2), (.6, 0))), (1.7, at(.5, *[(k * .04, modal(.05, [(1700, .006, 1), (3100, .004, .6)])) for k in range(11)]), .6))
@sfx("rain", .5)
def _(): return loop((hp(nz(5), 1200) * .3 + grains(5, 260, lambda t: bubble(1800 + 2600 * R.random(), .008), lambda t: .2 + .5 * R.random() ** 2)), 4.0)
# ---- voices
@sfx("sigh", 0.94)
def _(): return vox(1.15, [(0, 330), (.2, 350), (1.15, 170)], [(0, "V"), (.4, "A"), (1.15, "U")], [(0, 0), (.12, .7), (.4, 1), (1.15, 0)], .55, 1.15)
@sfx("giggle", .75)
def _(): return at(1.15, *[(k * .15, vox(.13, [(0, 430 - 22 * k), (.05, 470 - 24 * k), (.13, 360 - 18 * k)], [(0, "E"), (.13, "I")], [(0, 0), (.03, 1), (.08, .7), (.13, 0)], .3, 1.18), 1 - .1 * k) for k in range(6)])
@sfx("ahh", .8)
def _(): return vox(1.0, [(0, 185), (.15, 200), (1.0, 118)], [(0, "A"), (1.0, "V")], [(0, 0), (.08, 1), (.5, .8), (1.0, 0)], .22)
@sfx("hmp", .8)
def _(): return vox(.3, [(0, 190), (.1, 250), (.3, 200)], [(0, "M"), (.3, "M")], [(0, 0), (.04, 1), (.2, .8), (.3, 0)], .05)
@sfx("mmm", .8)
def _(): return at(1.2, (0, vox(1.1, [(0, 170), (.25, 210), (.6, 185), (1.1, 140)], [(0, "M"), (1.1, "M")], [(0, 0), (.1, 1), (.8, .9), (1.1, 0)], .04), .8), (.06, vox(1.0, [(0, 300), (.25, 360), (.6, 320), (1.0, 250)], [(0, "M"), (1.0, "M")], [(0, 0), (.1, 1), (.7, .9), (1.0, 0)], .04, 1.15), .7))
@sfx("huh", 1.2)
def _(): return at(.6, *[(o, vox(.42, [(0, 120 * k), (.15, 125 * k), (.42, 215 * k)], [(0, "V"), (.42, "V")], [(0, 0), (.04, 1), (.3, .9), (.42, 0)], .18, .95 + .1 * k), .8) for o, k in ((0, 1), (.04, 1.25), (.08, .85))])
@sfx("ahem", 1.35)
def _(): return at(.8, (0, vox(.2, [(0, 330), (.2, 290)], [(0, "V"), (.2, "M")], [(0, 0), (.03, 1), (.14, .8), (.2, 0)], .3, 1.2, rough=.8)), (.24, vox(.42, [(0, 300), (.12, 340), (.42, 230)], [(0, "E"), (.18, "M"), (.42, "M")], [(0, 0), (.04, 1), (.3, .7), (.42, 0)], .12, 1.2, rough=.3)))
@sfx("sob", .75)
def _(): return at(1.2, *[(k * .2, vox(.18, [(0, 340 - 20 * k), (.06, 380 - 20 * k), (.18, 270 - 20 * k)], [(0, "V"), (.18, "U")], [(0, 0), (.03, 1), (.1, .6), (.18, 0)], .25, 1.1), .9 - .1 * k) for k in range(4)], (.86, band(.3, [(0, 1500), (.3, 3600)], .6) * env(.3, (0, 0), (.2, .5), (.3, 0)), .35))
@sfx("snore", .7)
def _(): return at(2.1, (0, (lp(osc(curve(.95, (0, 62), (.95, 78)), "saw"), 900) * .8 + bp(nz(.95), 250, 1500) * .8) * (.35 + .65 * np.abs(np.sin(pi2 * 15.5 * T(.95)))) * env(.95, (0, 0), (.3, .6), (.85, 1), (.95, 0))), (1.15, (osc(curve(.8, (0, 1050), (.8, 620))) * .35 + band(.8, [(0, 1500), (.8, 700)], .5) * .5) * env(.8, (0, 0), (.1, 1), (.8, 0)), .6))
@sfx("whisper", .55)
def _():
  d = 1.9; syl = [(k * .16 + .03 * R.random(), "AEIOUV"[R.integers(6)]) for k in range(11)]; x = shape(nz(d), lambda f, t: sum(g / np.sqrt(1 + ((f - np.interp(t, [s for s, _ in syl], [VOW[v][i] * 1.15 for _, v in syl])) / 190) ** 2) for i, g in enumerate((.35, 1, .9))), 512); a = sum(np.exp(-.5 * ((T(d) - s - .06) / .036) ** 2) for s, _ in syl); return x * a + at(d, *[(s, hp(nz(.05), 4200) * env(.05, (0, 0), (.02, 1), (.05, 0)), .35) for s, _ in syl[::2]])
@sfx("shh", .7)
def _(): return bp(nz(1.0), 1900, 7000) * env(1.0, (0, 0), (.08, 1), (.7, .8), (1.0, 0))
@sfx("yawn", .75)
def _(): return vox(2.0, [(0, 260), (.7, 430), (1.2, 380), (2.0, 170)], [(0, "V"), (.5, "A"), (1.2, "O"), (2.0, "U")], [(0, 0), (.3, .5), (.9, 1), (1.4, .7), (2.0, 0)], .3, 1.2)
@sfx("pant", .65)
def _(): return at(1.9, *[(k * .23, (band(.19, [(0, 1100 + 500 * (k % 2)), (.19, 1500 - 300 * (k % 2))], .55) * env(.19, (0, 0), (.08, 1), (.19, 0))), .8 if k % 2 else 1) for k in range(8)])
@sfx("honk", .9)
def _(): f = curve(.5, (0, 150), (.06, 205), (.4, 195), (.5, 150)); return drive(bp(osc(f, "saw") * (1 + .35 * np.sin(pi2 * 33 * T(.5))), 250, 2600) * env(.5, (0, 0), (.03, 1), (.4, .9), (.5, 0)), 2) + .15 * bp(nz(.5), 600, 3500) * env(.5, (0, 0), (.05, 1), (.5, 0))
def wah(notes): # a clerk at the other end of the line, who sounds like a muted trombone
  y = np.zeros(N(sum(d for _, _, d in notes) + .1)); i = 0
  for f0, f1, d in notes: x = vox(d * .92, [(0, f0 * .94), (.05, f0), (d * .92, f1)], [(0, "W"), (d * .4, "A"), (d * .92, "W")], [(0, 0), (.04, 1), (d * .65, .9), (d * .92, 0)], .0, 1.1, .002, tilt=.75); y[i:i + len(x)] += x; i += N(d)
  return drive(y / (np.abs(y).max() + 1e-9), 1.6)
S["wah0"] = (lambda: wah([(262, 247, .3), (220, 196, .55)]), .8); S["wah1"] = (lambda: wah([(247, 247, .16), (247, 233, .22), (196, 175, .55)]), .8)
S["wah2"] = (lambda: wah([(294, 294, .15), (262, 262, .15), (294, 277, .2), (208, 175, .6)]), .8); S["yes"] = (lambda: wah([(262, 277, .18), (330, 392, .5)]), .9)
def yell(k, size, d=1.3): return vox(d, [(0, 270 * k), (.2, 380 * k), (d * .6, 360 * k), (d, 250 * k)], [(0, "I"), (.15, "E"), (d, "I")], [(0, 0), (.06, 1), (d * .65, .8), (d, 0)], .12, size)
@sfx("yay", 0.67)
def _(): return crowd(9, 1.6, yell)
@sfx("cheer", .95)
def _(): return crowd(10, 2.1, lambda k, z: yell(k, z, 1.5) if R.random() < .6 else vox(1.5, [(0, 260 * k), (.4, 470 * k), (1.5, 280 * k)], [(0, "W"), (.3, "U"), (1.5, "U")], [(0, 0), (.1, 1), (1.0, .8), (1.5, 0)], .1, z)) + .35 * at(2.1, *[(.3 + 1.5 * R.random(), bp(nz(.03), 700, 4200) * ex(.03, .006), .5) for _ in range(34)])
@sfx("ooh", .75)
def _(): return crowd(8, 1.7, lambda k, z: vox(1.4, [(0, 240 * k), (.45, 330 * k), (1.4, 230 * k)], [(0, "U"), (1.4, "U")], [(0, 0), (.25, 1), (.9, .8), (1.4, 0)], .1, z))
@sfx("hello", .7)
def _(): return crowd(9, 2.0, lambda k, z: at(.75, (0, vox(.65, [(0, 230 * k), (.14, 260 * k), (.3, 330 * k), (.65, 210 * k)], [(0, "V"), (.14, "E"), (.26, "R"), (.4, "O"), (.65, "U")], [(0, 0), (.05, .8), (.18, .55), (.34, 1), (.65, 0)], .12, z))), .95)
def ha(k, z, n=6, r=.17): return at(n * r + .1, *[(i * r, vox(.14, [(0, 250 * k * (1 - .03 * i)), (.05, 290 * k * (1 - .03 * i)), (.14, 210 * k)], [(0, "V"), (.05, "A"), (.14, "V")], [(0, 0), (.03, 1), (.09, .7), (.14, 0)], .3, z), 1 - .09 * i) for i in range(n)])
@sfx("laugh", 0.71)
def _(): return crowd(8, 2.2, lambda k, z: ha(k, z, R.integers(6, 10), .15 + .04 * R.random()), .35)
@sfx("clap", 1.19)
def _(): return at(2.1, *[(o + j * r + .012 * R.standard_normal(), bp(nz(.05), 700 + 300 * R.random(), 3600) * ex(.05, .009), .35 + .3 * R.random()) for o, r in [(R.random() * .25, .19 + .07 * R.random()) for _ in range(8)] for j in range(8)]) * env(2.1, (0, 1), (1.3, 1), (2.1, 0))
# ---- animals and toys
def bark(k=1.0, d=.24): return drive(vox(d, [(0, 330 * k), (.05, 620 * k), (.14, 480 * k), (d, 260 * k)], [(0, "U"), (.06, "A"), (d, "V")], [(0, 0), (.015, 1), (.12, .8), (d, 0)], .35, 1.35, rough=.5) * 2, 1.8) + fit(bp(nz(.03), 800, 5000) * ex(.03, .006), d) * .2
@sfx("bark", .9)
def _(): return at(.75, (0, bark(1.0)), (.33, bark(1.08), .9))
@sfx("woof", 1.35)
def _(): return at(.4, (0, bark(.72, .28)))
@sfx("whimper", .65)
def _(): return at(1.0, *[(t, (osc(curve(d, (0, 820), (d * .3, 1180), (d, 760)) * (1 + .02 * np.sin(pi2 * 19 * T(d)))) + .3 * osc(curve(d, (0, 1640), (d * .3, 2360), (d, 1520)))) * env(d, (0, 0), (d * .3, 1), (d, 0)), g) for t, d, g in ((0, .3, .8), (.36, .24, .7), (.66, .32, 1))])
@sfx("howl", 0.9)
def _(): return room(vox(2.3, [(0, 330), (.45, 640), (1.4, 610), (2.3, 380)], [(0, "V"), (.3, "O"), (1.2, "U"), (2.3, "U")], [(0, 0), (.25, .8), (1.0, 1), (1.7, .8), (2.3, 0)], .08, 1.25), .6, .25, 2.6)
@sfx("sniff", 1.24)
def _(): return at(.75, *[(k * .19, band(.12, [(0, 1700), (.12, 3300)], .5) * env(.12, (0, 0), (.07, 1), (.12, 0)), .7 + .15 * k) for k in range(3)])
@sfx("meow", 1.13)
def _(): return vox(.75, [(0, 520), (.2, 830), (.45, 760), (.75, 470)], [(0, "I"), (.2, "E"), (.4, "A"), (.75, "U")], [(0, 0), (.08, .8), (.35, 1), (.75, 0)], .06, 1.5)
@sfx("birds", .7)
def _(): return at(1.9, *[(t, osc(curve(.11, (0, f), (.04, f * 1.35), (.11, f * .95)) * (1 + .05 * np.sin(pi2 * 60 * T(.11)))) * env(.11, (0, 0), (.02, 1), (.11, 0)), .7) for t, f in [(k * .155 + .02 * R.random(), 2500 + 900 * R.random()) for k in range(11)]])
@sfx("squeak", .7)
def _(): return (osc(curve(.17, (0, 900), (.06, 1500), (.17, 1050))) + .35 * osc(curve(.17, (0, 1800), (.06, 3000), (.17, 2100)))) * env(.17, (0, 0), (.02, 1), (.12, .7), (.17, 0)) + .15 * band(.17, [(0, 2500), (.17, 3500)]) * env(.17, (0, 0), (.05, 1), (.17, 0))
@sfx("squeaky", .6)
def _(): return at(1.9, *[(k * .21, osc(curve(.13, (0, 780 + 240 * (k % 2)), (.05, 1180 + 240 * (k % 2)), (.13, 860 + 240 * (k % 2)))) * env(.13, (0, 0), (.02, 1), (.1, .6), (.13, 0)), .8) for k in range(8)])
@sfx("blink", 0.79)
def _(): return at(.12, (0, modal(.1, [(1900, .012, 1), (3500, .008, .6)])), (0, bubble(700, .03, 1.5), .4))

@sfx("applause", 1.0)
def _():
  d = 6.6; G = [bp(nz(.05), f, f * 2.6) * ex(.05, .006 + .005 * R.random()) * (900 / f) ** .2 for f in np.geomspace(620, 2100, 26)]; y = np.zeros(N(d)); go = env(d, (0, .15), (.45, 1), (3.9, 1), (5.4, .35), (d, 0))
  for _ in range(64):
    t, r, g, v = .5 * R.random() ** 1.5, .17 + .09 * R.random(), G[R.integers(26)], .3 + .7 * R.random() ** 2; stop = 3.6 + 2.8 * R.random()
    while t < min(stop, d - .06): i = N(t); y[i:i + len(g)] += g * v * (.8 + .4 * R.random()); t += r * (1 + .05 * R.standard_normal())
  woo = lambda k, L: vox(L, [(0, 300 * k), (.25, 520 * k), (L * .7, 560 * k), (L, 360 * k)], [(0, "W"), (.2, "U"), (L, "U")], [(0, 0), (.1, 1), (L * .7, .8), (L, 0)], .1)
  fweet = np.sin(pi2 * np.cumsum(np.interp(T(.55), [0, .16, .24, .42, .55], [1500, 2500, 1900, 2900, 2300])) / SR) * env(.55, (0, 0), (.04, 1), (.18, .8), (.22, .2), (.28, 1), (.48, .8), (.55, 0))
  return y * go * .32 + at(d, (.7, woo(1.0, .9), .30), (1.7, woo(1.35, .8), .22), (2.5, woo(.8, 1.0), .26), (1.25, fweet, .05), (3.1, fweet[::-1], .035))

# ---- the toy train in the living room (they leave the dice as they found them, so the sounds after them stay the same)
def quietly(f):
  def g(): st = R.bit_generator.state; y = f(); R.bit_generator.state = st; return y
  return g
@sfx("train", .5)
@quietly
def _():
  d = 1.6; puff = lambda k: bp(nz(.16), 500, 3200) * ex(.16, .034, .010) * k + lp(nz(.16), 300) * ex(.16, .05, .008) * k * 1.4; click = lambda k: modal(.05, [(2300, .004, 1), (3900, .003, .6), (900, .008, .5)]) * k
  return at(d, *[(.03 + i * .2, puff((1, .55, .7, .5)[i % 4]), .5) for i in range(8)], *[(.10 + i * .4 + j * .055, click((.8, .55)[j]), .16) for i in range(4) for j in (0, 1)], (.012, bp(nz(1.55), 200, 900) * env(1.55, (0, 0), (.03, 1), (1.5, 1), (1.55, 0)), .035))
@sfx("choo", .5)
@quietly
def _():
  def toot(L): t = T(L); return sum(g * np.sin(pi2 * f * t * 1.0 + .5 * np.sin(pi2 * 5.5 * t)) for f, g in ((988, 1), (1244.5, .8), (1480, .45), (1976, .2))) * env(L, (0, 0), (.03, 1), (L - .10, .85), (L, 0)) + bp(nz(L), 900, 4200) * env(L, (0, 0), (.02, 1), (L, 0)) * .45
  return room(at(.95, (0, toot(.17), 1), (.25, toot(.55), 1)), .3, .15, 1.15)

# ---- the air of each place, made to go round for ever
def murmur(d, n=26):
  y = np.zeros(N(d))
  for _ in range(n):
    k = R.choice([.5, .55, .6, .95, 1.05, 1.15]); t = R.random() * 1.0
    while t < d - .5: L = .14 + .16 * R.random(); v = "AEIOUV"[R.integers(6)]; w = "AEIOUV"[R.integers(6)]; f = 215 * k * (1 + .12 * R.standard_normal()); x = vox(L, [(0, f), (L, f * .93)], [(0, v), (L, w)], [(0, 0), (L * .3, 1), (L, 0)], .1); i = N(t); m = min(len(x), len(y) - i); y[i:i + m] += x[:m] * .5; t += L * (1.05 + .3 * R.random()) + (R.random() < .12) * 1.2 * R.random()
  h = R.standard_normal(N(1.3)) * np.exp(-5 * np.arange(N(1.3)) / N(1.3)); return lp(fftconvolve(y, h / np.sqrt((h ** 2).sum()))[:len(y)], 1500)
def rms(x, k): return x * k / (np.sqrt((x ** 2).mean()) + 1e-9)
BEDS = {
  "hill": (12, .14, lambda d: rms(band(d, [(0, 300), (3, 520), (5.5, 340), (8, 600), (10.5, 380), (d, 300)], .4), 1) + rms(lp(nz(d), 300), .5) + at(d, *[(t, clink(3300 + 900 * R.random(), .06), .25) for t in (2.1, 2.3, 7.4, 7.55, 7.8)])),
  "office": (10, .09, lambda d: rms(lp(nz(d), 220), .7) + .1 * np.sin(pi2 * 100 * T(d)) + grains(d, 5, lambda t: hp(nz(.006), 1500), lambda t: .8 * R.random()) + at(d, *[(k * 1.0, modal(.05, [(1900 - 300 * (k % 2), .005, 1)]), .7) for k in range(int(d))])),
  "kitchen": (10, .09, lambda d: sum(np.sin(pi2 * 60 * k * T(d)) / k ** 1.3 for k in (1, 2, 3, 5)) * .35 + rms(lp(nz(d), 500), .35) + at(d, *[(k * 1.0, modal(.05, [(2100 - 300 * (k % 2), .005, 1)]), .5) for k in range(int(d))])),
  "cyber": (10, .12, lambda d: sum(np.sin(pi2 * f * T(d) + 2 * np.sin(pi2 * r * T(d))) * g for f, r, g in ((55, .1, .6), (110, .2, .5), (164.8, .3, .25), (220, .1, .15))) + rms(band(d, [(0, 900), (5, 2600), (d, 900)], .5), .18) + at(d, *[(d * R.random(), osc(np.full(N(.05), 900. * 2 ** (R.integers(0, 12) / 6))) * env(.05, (0, 0), (.01, 1), (.05, 0)), .16) for _ in range(26)])),
  "terminal": (12, .17, lambda d: rms(murmur(d), .9) + rms(lp(nz(d), 260), .45) + at(d, *[(t, modal(1.6, [(f, .4, 1), (f * 2, .2, .3)]), .22) for t, f in ((4.0, 784), (4.45, 622))])),
  "vault": (10, .1, lambda d: rms(lp(nz(d), 170), .8) + .3 * np.sin(pi2 * 50 * T(d)) + .16 * np.sin(pi2 * 150 * T(d) + np.sin(pi2 * .2 * T(d))) + at(d, *[(t, room(bubble(1200, .04), .8, .5), .2) for t in (3.2, 8.1)])),
  "living": (12, .13, lambda d: rms(lp(nz(d), 380) * (1 + .5 * lp(nz(d), 3) / .008 * .3).clip(.3, 2), .8) + grains(d, 13, lambda t: bp(nz(.02), 700, 7000) * ex(.02, .0015 + .004 * R.random()), lambda t: 3.0 * R.random() ** 4 + .3)),
  "theater": (12, .08, lambda d: rms(murmur(d, 12), .6) + rms(lp(nz(d), 240), .45)),
  "limbo": (10, .09, lambda d: rms(band(d, [(0, 700), (5, 1500), (d, 700)], .5), .4) + sum(np.sin(pi2 * f * T(d) + 3 * np.sin(pi2 * r * T(d))) * .16 for f, r in ((196, .1), (293.7, .2), (392, .1), (587, .3)))),
}

def weigh(x):
  """how loud a short sound seems: its strongest tenth of a second, with the ear's favourite pitches counted more"""
  y = hp(x, 90, 1); y = y + .9 * hp(y, 1500, 1); w = N(.1); c = np.cumsum(np.concatenate([[0], np.pad(y, (0, w)) ** 2])); return np.sqrt((c[w:] - c[:-w]).max() / w)

if __name__ == "__main__":
  only = sys.argv[1:]; pos = .06; out = [np.zeros(N(.06))]; J = {"sfx": {}, "amb": {}}; raw = {}
  for name, (f, vol) in S.items():
    x = np.asarray(f(), float); k = N(.004); x[:k] *= np.linspace(0, 1, k) ** .5 if name != "rain" else 1; k = min(len(x) // 4, N(.02)); x[-k:] *= np.linspace(1, 0, k) if name != "rain" else 1
    x = x / (np.abs(x).max() + 1e-9) * .82; raw[name] = x; g = min(3, .16 / weigh(x)) * vol; a, d = (.1, 4.0) if name == "rain" else (0, len(x) / SR)
    J["sfx"][name] = [round(pos + a, 4), round(d, 4), round(float(g), 3)]; out += [x, np.zeros(N(.06))]; pos += len(x) / SR + .06
  y = np.concatenate(out)
  if os.path.isdir("/tmp/w"): np.savez("/tmp/w/sfx.npz", **raw)
  if only: sys.exit()
  save(y, f"{OUT}/sfx.mp3", 80); pos = .05; out = [np.zeros(N(.05))]
  for name, (d, vol, f) in BEDS.items():
    L = np.asarray(f(d + 1.2), float); Rt = np.asarray(f(d + 1.2), float); a, b = loop(L, d, 1.0), loop(Rt, d, 1.0); z = np.stack([a + .35 * b, b + .35 * a], 1); z = z / (np.sqrt((z ** 2).mean()) + 1e-9) * .09; z = np.tanh(z * 1.1) / 1.1
    J["amb"][name] = [round(pos + .1, 4), d, vol]; out += [z, np.zeros((N(.05), 2))]; pos += len(z) / SR + .05
  save(np.concatenate([o if o.ndim == 2 else np.stack([o, o], 1) for o in out]), f"{OUT}/amb.mp3", 80); json.dump(J, open(f"{OUT}/sfx.json", "w"), separators=(",", ":")); print(len(S), "effects,", {k: os.path.getsize(f"{OUT}/{k}") // 1024 for k in ("sfx.mp3", "amb.mp3")}, "KB")
