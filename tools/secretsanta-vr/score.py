"""A small orchestra: write tunes as text, land the beats on the action, render each instrument with fluidsynth and mix.

Everything is placed in seconds of film time. A Grid turns beats into seconds, so a downbeat can sit exactly on a slammed door.
Needs fluidsynth and the MuseScore General sound font (MIT licence).
"""
import hashlib, os, re, subprocess, tempfile
import numpy as np, mido, soundfile as sf
from scipy.signal import fftconvolve, butter, sosfilt

SF = os.environ.get("SOUNDFONT", "/usr/share/sounds/sf2/MuseScore_General_Full.sf2"); SR = 44100
CACHE = os.environ.get("STEMS", os.path.join(tempfile.gettempdir(), "stems")); os.makedirs(CACHE, exist_ok=True)

# name: bank, program, where it sits (-1 left, 1 right), trim in dB, how much hall
INS = {
  "vn1": (20, 48, -.55, 0, .45), "vn2": (25, 48, -.25, -1, .45), "va": (30, 48, .2, -1, .45), "vc": (40, 48, .45, -1, .4), "cb": (50, 48, .55, 0, .35),
  "vn1s": (20, 49, -.5, 1, .55), "vn2s": (25, 49, -.22, 0, .55), "vas": (30, 49, .22, 0, .55), "vcs": (40, 49, .45, 0, .5), "cbs": (50, 49, .5, 0, .4),
  "vn1t": (20, 44, -.5, 0, .5), "vn2t": (25, 44, -.2, 0, .5), "vat": (30, 44, .22, 0, .5), "vct": (40, 44, .45, 0, .45), "cbt": (50, 44, .5, 0, .4),
  "vn1p": (20, 45, -.5, 6, .4), "vn2p": (25, 45, -.2, 6, .4), "vap": (30, 45, .22, 6, .4), "vcp": (40, 45, .42, 5, .35), "cbp": (50, 45, .5, 4, .3), "pizz": (0, 45, 0, 2, .4),
  "solo": (8, 40, -.12, 1, .55), "violin": (0, 40, -.15, 0, .5), "cello": (0, 42, .22, -1, .5), "fiddle": (0, 110, -.1, 2, .35),
  "fl": (0, 73, -.15, -3, .45), "picc": (0, 72, -.1, -7, .45), "ob": (0, 68, .1, -4, .45), "eh": (0, 69, .15, -3, .45), "cl": (0, 71, -.18, 0, .4), "bn": (0, 70, .15, -1, .35),
  "hn": (0, 60, -.3, -2, .6), "tpt": (0, 56, .3, -4, .5), "mute": (0, 59, .25, 0, .4), "tbn": (0, 57, .35, -6, .5), "tuba": (0, 58, .4, -3, .4), "brass": (0, 61, .25, -4, .5),
  "timp": (0, 47, .1, 3, .5), "cel": (0, 8, -.35, 4, .5), "glock": (0, 9, -.3, 1, .5), "mbox": (0, 10, -.1, 8, .45), "vib": (0, 11, -.2, 1, .35), "mar": (0, 12, .25, 3, .3), "xyl": (0, 13, .3, 5, .35), "bells": (0, 14, -.4, 0, .6), "dulc": (0, 15, .2, 6, .4),
  "harp": (0, 46, -.42, 3, .5), "pno": (0, 0, -.08, 2, .3), "ep": (0, 4, .1, 1, .25), "gtr": (0, 24, .28, 2, .25), "jgtr": (0, 26, .28, 1, .25), "bass": (0, 32, .04, -3, .12), "uke": (8, 24, .25, 2, .25), "banjo": (0, 105, .25, -2, .2),
  "choir": (0, 52, 0, 6, .65), "ooh": (0, 53, .1, 2, .6), "acc": (0, 21, .15, 0, .3), "org": (0, 19, 0, -2, .6), "whist": (0, 78, 0, -8, .4), "kal": (0, 108, -.1, 4, .35),
  "sq": (0, 80, -.35, -6, .06), "sq2": (0, 80, .35, -7, .06), "tri": (8, 80, 0, -2, .03),
  "wood": (0, 115, .2, 6, .35), "blk": (1, 115, .15, 5, .35), "cast": (8, 115, -.3, 6, .35), "taiko": (0, 116, 0, 0, .45),
  "kit": (128, 0, 0, 0, .15), "brush": (128, 40, 0, 1, .15), "jazz": (128, 32, 0, 0, .15), "ork": (128, 48, 0, 1, .45), "chipkit": (128, 25, 0, -2, .02),
}
PC = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
def pc(s): return (PC[s[0]] + s.count("#") - s[1:].count("b")) % 12
def midi(s): m = re.match(r"([A-G][#b]*)(-?\d)$", s); return PC[m[1][0]] + m[1].count("#") - m[1][1:].count("b") + 12 * (int(m[2]) + 1)
QUAL = {"": (0, 4, 7), "m": (0, 3, 7), "7": (0, 4, 7, 10), "m7": (0, 3, 7, 10), "maj7": (0, 4, 7, 11), "6": (0, 4, 7, 9), "m6": (0, 3, 7, 9), "dim": (0, 3, 6), "dim7": (0, 3, 6, 9), "aug": (0, 4, 8), "sus": (0, 5, 7), "9": (0, 4, 7, 10, 2), "maj9": (0, 4, 7, 11, 2), "m9": (0, 3, 7, 10, 2), "add9": (0, 4, 7, 2), "5": (0, 7), "m7b5": (0, 3, 6, 10)}
def chord(s, tr=0):
  a, _, bass = s.partition("/"); m = re.match(r"([A-G][#b]?)(.*)$", a); r = (pc(m[1]) + tr) % 12; return [(r + i) % 12 for i in QUAL[m[2]]], ((pc(bass) + tr) % 12 if bass else r)

class Grid:
  """beats to seconds. r is how much faster the end is than the start."""
  def __init__(s, t0, t1=None, beats=None, bpm=None, r=1.0):
    s.t0 = t0; s.n = beats; s.r = r; s.d = (t1 - t0) if t1 is not None else beats * 60 / bpm if beats else None; s.spb = 60 / bpm if bpm else s.d / beats
  def __call__(s, b):
    if s.r == 1 or not s.n: return s.t0 + b * s.spb
    a = np.log(s.r); return s.t0 + s.d * (1 - np.exp(-a * b / s.n)) / (1 - np.exp(-a))

class Cue:
  def __init__(s, name, dur, seed=1): s.name = name; s.dur = dur; s.ev = {}; s.cc = {}; s.rng = np.random.default_rng(seed); s.trim = {}; s.fades = []; s.extra = []
  def note(s, ins, t, n, d, v=80, hum=.006):
    n = midi(n) if isinstance(n, str) else int(n)
    if t < 0 or t > s.dur + 3: return
    s.ev.setdefault(ins, []).append((max(0, t + s.rng.normal(0, hum)), n, max(.03, d), int(np.clip(v + s.rng.normal(0, 3), 8, 127))))
  def mel(s, ins, G, text, at=0, tr=0, v=80, art=.96, swing=0, hum=.006, shape=0, stop=None):
    """'C5:1.5 Bb4:.5 r:1 E4+G4' : pitches with lengths in beats; a length stays until changed. ' = short, > = accent, ~ = joined to the next"""
    b = at; L = 1.0; tok = text.split(); total = sum(1 for _ in tok)
    for k, w in enumerate(tok):
      if w == "|": continue
      marks = [m for m in "'~>" if m in w]; w = re.sub("['~>]", "", w); w, _, l = w.partition(":"); L = float(l) if l else L; a = art; vv = v + shape * np.sin(np.pi * k / max(1, total - 1))
      if "'" in marks: a = .42
      if "~" in marks: a = 1.06
      if ">" in marks: vv += 18
      if w != "r":
        q = lambda x: x + (swing if abs(x % 1 - .5) < .01 else 0); t = G(q(b)); e = G(q(b + L))
        if stop is None or t < stop: [s.note(i, t, midi(n) + tr, (min(e, stop) if stop else e) * a + t * (1 - a) - t, vv, hum) for i in ([ins] if isinstance(ins, str) else ins) for n in w.split("+")]
      b += L
    return b
  @staticmethod
  def prog(text, tr=0, at=0):
    out = []; b = at
    for w in text.split():
      if w == "|": continue
      c, _, l = w.partition(":"); l = float(l or 4); out.append((b, l, *chord(c, tr))) if c != "r" else None; b += l
    return out
  @staticmethod
  def voice(pcs, lo, hi, n, prev=None):
    c = [x for x in range(lo, hi + 1) if x % 12 in pcs]; best = None
    for i in range(len(c) - n + 1):
      w = c[i:i + n]
      if n >= 3 and len(set(x % 12 for x in w)) < min(3, len(pcs)): continue
      k = sum(abs(a - b) for a, b in zip(w, prev)) if prev else abs(np.mean(w) - (lo + hi) / 2) * n
      if best is None or k < best[0]: best = (k, w)
    return best[1] if best else c[:n]
  def pad(s, G, P, parts=("vn2s", "vas", "vcs"), lo=52, hi=76, v=60, bass="cbs", blo=33, art=1.02, tied=True):
    prev = None; last = {}
    for b, l, pcs, r in P:
      w = s.voice(pcs, lo, hi, len(parts), prev); prev = w
      for ins, n in zip(parts, reversed(w)): s.note(ins, G(b), n, (G(b + l) - G(b)) * art, v)
      if bass: s.note(bass, G(b), blo + (r - blo) % 12, (G(b + l) - G(b)) * art, v)
  def oom(s, G, P, meter=4, bass="cbp", parts=("vn2p", "vap", "vap"), lo=57, hi=74, v=70, every=2, blo=33, art=.45, off=1.0, five=True):
    """bass on the strong beats, chords on the others"""
    prev = None
    for b, l, pcs, r in P:
      w = s.voice(pcs, lo, hi, len(parts), prev); prev = w; k = 0
      while k < l - 1e-6:
        x = b + k; beat = (x % meter) if meter == 3 else (x % every)
        if beat < 1e-6: n = blo + (r - blo) % 12; alt = five and meter != 3 and (x % (2 * every)) >= every and r == pcs[0] and l > every; s.note(bass, G(x), n + (7 if alt and n + 7 < blo + 14 else -5 if alt else 0), (G(x + 1) - G(x)) * .8, v + 6)
        else: [s.note(i, G(x), n, (G(x + 1) - G(x)) * art, v - 6) for i, n in zip(parts, w)]
        k += off if meter == 3 else min(off, every)
  def arp(s, ins, G, P, step=.5, lo=60, hi=84, v=60, shape="up", art=1.4):
    for b, l, pcs, r in P:
      c = [x for x in range(lo, hi + 1) if x % 12 in pcs]; seq = c if shape == "up" else c + c[-2:0:-1] if shape == "wave" else c[::-1]; k = 0
      while k * step < l - 1e-6: s.note(ins, G(b + k * step), seq[k % len(seq)], (G(b + step) - G(b)) * art, v + (6 if k % 4 == 0 else 0)); k += 1
  def walk(s, ins, G, P, v=80, lo=33, step=1, art=.92):
    prev = None
    for i, (b, l, pcs, r) in enumerate(P):
      nx = P[i + 1][3] if i + 1 < len(P) else r; n = lo + (r - lo) % 12; seq = [n]; m = int(round(l / step)); tones = [x for x in range(lo, lo + 17) if x % 12 in pcs]
      for k in range(1, m): seq.append(min(tones, key=lambda x: abs(x - (seq[-1] + (3 if k < m / 2 else -2))) + (4 if x == seq[-1] else 0)))
      if m > 1: t = lo + (nx - lo) % 12; seq[-1] = t + (1 if s.rng.random() < .5 else -1)
      for k, x in enumerate(seq): s.note(ins, G(b + k * step), x, (G(b + (k + 1) * step) - G(b + k * step)) * art, v + (4 if k == 0 else 0))
  def drum(s, G, pat, hits, at=0, reps=1, step=.25, kit="kit", v=80, swing=0):
    """pat: rows of 'x..x' per drum; X loud, x normal, o soft"""
    for r in range(reps):
      for num, row in zip(hits, pat):
        for k, c in enumerate(row):
          if c in "Xxo": b = at + (r * len(row) + k) * step; b += swing if abs(b % 1 - .5) < .01 else 0; s.note(kit, G(b), num, .2, v + {"X": 18, "x": 0, "o": -26}[c], .004)
  def hit(s, t, ch, v=112, d=.35, low=36, brass=True, timp=True, crash=False, tr=0):
    """the whole orchestra, once"""
    pcs, r = chord(ch, tr)
    for ins, lo, hi, n in (("vn1", 72, 91, 2), ("vn2", 64, 79, 2), ("va", 57, 70, 2), ("vc", 43, 57, 2)): [s.note(ins, t, x, d, v, .003) for x in s.voice(pcs, lo, hi, n)]
    for ins in ("cb",) + (("tuba",) if brass else ()): s.note(ins, t, low + (r - low) % 12 - (12 if ins == "cb" and low > 40 else 0), d, v, .003)
    if brass: [s.note("tpt", t, x, d, v, .003) for x in s.voice(pcs, 62, 76, 2)]; [s.note("tbn", t, x, d, v, .003) for x in s.voice(pcs, 46, 60, 3)]; [s.note("hn", t, x, d, v, .003) for x in s.voice(pcs, 53, 67, 2)]
    if timp: s.note("timp", t, 36 + (r - 36) % 12 + (0 if (r - 36) % 12 > 3 else 0), 1.0, v, .003)
    if crash: s.note("ork", t, 57, 2.5, v - 14, .003)
  def roll(s, t0, t1, n="C3", v0=40, v1=110, ins="timp", rate=15):
    k = int((t1 - t0) * rate)
    for i in range(k): u = i / max(1, k - 1); s.note(ins, t0 + (t1 - t0) * i / k, n, 1.4 / rate, v0 + (v1 - v0) * u ** 1.4, .004)
  def gliss(s, ins, t0, t1, a, b, scale=(0, 2, 4, 5, 7, 9, 11), key=0, v=70, ring=.8):
    a, b = midi(a), midi(b); c = [x for x in range(min(a, b), max(a, b) + 1) if (x - key) % 12 in scale]; c = c if b > a else c[::-1]
    for i, n in enumerate(c): s.note(ins, t0 + (t1 - t0) * i / len(c), n, ring, v + 10 * np.sin(np.pi * i / len(c)), .002)
  def swell(s, ins, *pts):
    """how loud a held instrument is, as time and level (0 to 1) pairs"""
    for i in ([ins] if isinstance(ins, str) else ins): s.cc.setdefault(i, []).extend(pts)
  def bend(s, ins, *pts): s.cc.setdefault("bend:" + ins, []).extend(pts)
  def add(s, t, x, pan=0, wet=.3, vol=1.0): s.extra.append((t, np.asarray(x, np.float32), pan, wet, vol))

  def stem(s, ins):
    bank, prog, *_ = INS[ins]; ch = 9 if bank == 128 else 0; ms = []
    ms += [(0, 0, mido.Message("control_change", channel=ch, control=0, value=0 if bank == 128 else bank)), (0, 1, mido.Message("program_change", channel=ch, program=prog)), (0, 2, mido.Message("control_change", channel=ch, control=101, value=0)), (0, 2, mido.Message("control_change", channel=ch, control=100, value=0)), (0, 3, mido.Message("control_change", channel=ch, control=6, value=12))]
    for t, n, d, v in s.ev[ins]:
      if 0 <= n < 128: ms += [(int(t * 1000), 6, mido.Message("note_on", channel=ch, note=n, velocity=v)), (int((t + d) * 1000), 5, mido.Message("note_off", channel=ch, note=n))]
    for key, mk in ((ins, lambda x: mido.Message("control_change", channel=ch, control=11, value=int(np.clip(x * 127, 0, 127)))), ("bend:" + ins, lambda x: mido.Message("pitchwheel", channel=ch, pitch=int(np.clip(x / 12 * 8191, -8191, 8191))))):
      if key in s.cc:
        p = sorted(s.cc[key]); T = np.arange(0, s.dur + 3, .02); Y = np.interp(T, [a for a, _ in p], [b for _, b in p]); last = None
        for t, y in zip(T, Y):
          m = mk(y); w = m.value if m.type == "control_change" else m.pitch
          if w != last: ms.append((int(t * 1000), 4, m)); last = w
    ms.sort(key=lambda m: (m[0], m[1])); sig = hashlib.sha1((repr([(a, str(m)) for a, _, m in ms]) + SF + str(s.dur)).encode()).hexdigest()[:20]; out = f"{CACHE}/{sig}.wav"
    if not os.path.exists(out):
      mf = mido.MidiFile(ticks_per_beat=1000); tr = mido.MidiTrack(); mf.tracks.append(tr); tr.append(mido.MetaMessage("set_tempo", tempo=1000000)); last = 0
      for t, _, m in ms: tr.append(m.copy(time=t - last)); last = t
      tr.append(mido.Message("control_change", channel=ch, control=11, value=127, time=max(0, int((s.dur + 3) * 1000) - last))); mid = f"{CACHE}/{sig}.mid"; mf.save(mid)
      subprocess.run(["fluidsynth", "-ni", "-q", "-g", "1.0", "-R", "0", "-C", "0", "-r", str(SR), "-O", "float", "-T", "wav", "-F", out + ".tmp", SF, mid], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); os.replace(out + ".tmp", out); os.remove(mid)
    x, _ = sf.read(out, dtype="float32"); return x if x.ndim == 2 else np.stack([x, x], 1)

  def mix(s, stems, lufs=-17.0, tail=2.2, sleigh=None):
    n = int((s.dur + tail) * SR); dry = np.zeros((n, 2), np.float32); wet = np.zeros((n, 2), np.float32)
    def put(x, t, pan, w, g):
      a = int(t * SR); x = x[:max(0, n - a)] * g; m = x.shape[0]
      if m <= 0: return
      if x.ndim == 1: x = np.stack([x, x], 1)
      th = (pan + 1) * np.pi / 4; L, R = np.cos(th) * 1.414, np.sin(th) * 1.414; mid = x.mean(1); side = (x[:, 0] - x[:, 1]) * .35; y = np.stack([mid * L + side, mid * R - side], 1); dry[a:a + m] += y * (1 - w * .35); wet[a:a + m] += y * w
    for ins, x in stems.items(): _, _, pan, db, w = INS[ins]; put(x, 0, pan, w, 10 ** ((db + s.trim.get(ins, 0)) / 20))
    for t, x, pan, w, g in s.extra: put(x, t, pan, w, g)
    y = dry + np.stack([fftconvolve(wet[:, c], hall()[:, c])[:n] for c in (0, 1)], 1); y = sosfilt(butter(2, 32, "hp", fs=SR, output="sos"), y, axis=0)
    for a, b, k in s.fades: i, j = int(a * SR), int(b * SR); y[i:j] *= np.linspace(1, k, j - i)[:, None]; y[j:] *= k if k else 0
    e = int(.9 * SR); y[-e:] *= np.linspace(1, 0, e)[:, None] ** 1.5
    return level(y, lufs)

_hall = None
def hall(rt=1.9):
  global _hall
  if _hall is None:
    r = np.random.default_rng(7); n = int(rt * 1.15 * SR); t = np.arange(n) / SR; h = np.zeros((n, 2))
    for lo, hi, k in ((60, 400, 1.12), (400, 2500, 1.0), (2500, 9000, .55)): x = sosfilt(butter(2, (lo, hi), "bp", fs=SR, output="sos"), r.normal(size=(n, 2)), axis=0); h += x * np.exp(-6.9 * t / (rt * k))[:, None] * (1 if lo < 2000 else .7)
    p = int(.021 * SR); h = np.concatenate([np.zeros((p, 2)), h])[:n]; h[:p + int(.03 * SR)] *= np.linspace(0, 1, p + int(.03 * SR))[:, None]
    for d, g in ((.013, .5), (.019, .42), (.027, .36), (.036, .3), (.048, .22)): h[int(d * SR), r.integers(0, 2)] += g * .5
    _hall = (h / np.sqrt((h ** 2).sum(0)) * .85).astype(np.float32)
  return _hall

def loud(y):
  """integrated loudness, close enough to LUFS"""
  a = butter(2, 60, "hp", fs=SR, output="sos"); b = butter(1, 1500, "hp", fs=SR, output="sos"); k = sosfilt(a, y, axis=0); k = k + .58 * sosfilt(b, k, axis=0); w = int(.4 * SR); m = (k ** 2).sum(1); c = np.cumsum(np.concatenate([[0], m])); p = (c[w::w // 4] - c[:-w:w // 4][:len(c[w::w // 4])]) / w; p = p[p > 1e-7]
  if not len(p): return -99.
  g = p[10 * np.log10(p) > 10 * np.log10(p.mean()) - 10]; return -0.691 + 10 * np.log10(g.mean())
def level(y, lufs, peak=.89):
  y = y * 10 ** ((lufs - loud(y)) / 20); env = np.abs(y).max(1); w = int(.004 * SR); k = np.ones(w) / w
  from scipy.ndimage import maximum_filter1d, uniform_filter1d
  g = np.minimum(1, peak / np.maximum(maximum_filter1d(env, 2 * w + 1), 1e-6)); g = np.minimum(g, uniform_filter1d(np.minimum(g, maximum_filter1d(g, 1)), int(.06 * SR))); g = uniform_filter1d(g, w); y = y * g[:, None]; return np.clip(y, -.97, .97).astype(np.float32)
def save(y, path, kb=112):
  ch = 1 if y.ndim == 1 else 2; subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", str(ch), "-ar", str(SR), "-i", "-", "-codec:a", "libmp3lame", "-b:a", f"{kb}k", path], input=y.astype(np.float32).tobytes(), check=True)
