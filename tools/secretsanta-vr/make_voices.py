"""Cuts the storybook's narration into lines and gives each line to whoever says it.

The performance is the book's own narrator. Spoken lines are re-pitched per character with the
WORLD vocoder, so they can come out of that character's mouth in the scene.
Usage: python3 make_voices.py words.json <narration/audio dir> <out dir>
"""
import json, os, subprocess, sys
import numpy as np, pyworld as pw, soundfile as sf
from scipy.signal import butter, sosfilt
from concurrent.futures import ProcessPoolExecutor

SR = 24000
# who: (pitch of a calm line in Hz, formants, how far a shout climbs, liveliness of the melody)
# Kept close to real speaking voices: a speech recognizer lost half the words when these were pitched like cartoon mice.
CAST = {
    "narr": None, "justin": (155, 1.02, .35, 1.0), "ashley": (195, 1.07, .22, .95), "vito": (125, .96, .35, 1.0), "mom": (184, 1.04, .22, 1.05),
    "jacq": (215, 1.08, .22, 1.05), "cornbot": (235, 1.17, .30, .7), "cop": (120, .90, .35, 1.0),
}
# how a line is played, by scene and line: up to 1.3 for a shout, "sob" and "tired" for the sad ones. The narrator reads most of them politely
ACT = {
    ("s1", 5): .3, ("s2", 1): .7, ("s2", 2): .7, ("s2", 3): .7, ("s2", 4): .8, ("s2", 5): .7, ("s2", 6): .8, ("s2", 8): .6, ("s2", 9): .3, ("s2", 10): .6, ("s2", 12): .4,
    ("s3", 8): .4, ("s3", 12): .9, ("s3", 14): .9, ("s4", 2): 1.0, ("s4", 4): 1.1, ("s4", 7): 1.3, ("s4", 8): .8, ("s5", 3): "sob", ("s6", 2): .8, ("s7", 5): 1.3, ("s7", 7): 1.1, ("s7", 8): 1.1,
    ("s8", 4): .5, ("s8", 6): 1.2, ("s8", 8): .7, ("s8", 9): .8, ("s9", 0): 1.3, ("s9", 4): 1.2, ("s9", 13): .6, ("s10b", 2): 1.2, ("s11", 1): 1.2, ("s11", 2): 1.2, ("s12", 7): "tired",
    ("s15", 0): 1.1, ("s15", 1): 1.1, ("end", 0): "tired",
}
BASE = 158  # Hz, where the narrator's voice sits in dialogue; half of what he does around it is kept
# scene: [who, page, first word, last word, silence after (seconds; None keeps the narrator's own pause)]
P = None
CUES = {
    "s1": [["narr", 1, 0, 2, 1.0], ["narr", 1, 3, 17, .7], ["justin", 1, 18, 19, P], ["narr", 1, 20, 21, P], ["justin", 1, 22, 37, .9],
           ["cornbot", 1, 38, 38, 1.0], ["narr", 1, 39, 40, .3], ["cornbot", 1, 41, 57, .5], ["narr", 1, 58, 65, .5], ["narr", 1, 66, 68, .6], ["narr", 1, 69, 74, .8]],
    "s2": [["narr", 2, 0, 1, .5], ["mom", 2, 2, 3, .5], ["mom", 2, 4, 4, .5], ["mom", 2, 5, 7, .6], ["mom", 2, 8, 11, .5], ["mom", 2, 12, 13, .4], ["mom", 2, 14, 18, .7],
           ["narr", 2, 19, 21, .7], ["jacq", 2, 22, 28, .3], ["jacq", 2, 29, 36, .8], ["cornbot", 2, 37, 37, P], ["narr", 2, 38, 39, P], ["cornbot", 2, 40, 42, .9],
           ["narr", 2, 43, 53, .9], ["justin", 2, 54, 55, P], ["narr", 2, 56, 63, .7], ["justin", 2, 64, 68, 1.0], ["narr", 2, 69, 74, 2.0]],
    "s3": [["narr", 3, 0, 6, P], ["narr", 3, 7, 15, .9], ["narr", 3, 16, 23, 1.4], ["ashley", 3, 24, 32, 1.0], ["narr", 3, 33, 35, .7], ["vito", 3, 36, 45, .6],
           ["vito", 3, 46, 53, .3], ["vito", 3, 54, 54, .8], ["vito", 3, 55, 59, .3], ["narr", 3, 60, 61, .2], ["vito", 3, 62, 63, .6], ["vito", 3, 64, 73, .9],
           ["ashley", 3, 74, 78, P], ["narr", 3, 79, 80, P], ["ashley", 3, 81, 83, .8], ["narr", 3, 84, 86, .7], ["narr", 3, 87, 92, 1.0]],
    "s4": [["narr", 4, 0, 8, .8], ["narr", 4, 9, 19, .7], ["ashley", 4, 20, 22, P], ["narr", 4, 23, 24, P], ["ashley", 4, 25, 29, .9], ["narr", 4, 30, 33, .9],
           ["narr", 4, 34, 38, .8], ["ashley", 4, 39, 41, .8], ["vito", 4, 42, 45, P], ["narr", 4, 46, 47, .6], ["narr", 4, 48, 54, 1.6]],
    "s5": [["narr", 5, 0, 3, .8], ["narr", 5, 4, 9, .8], ["narr", 5, 10, 14, .6], ["ashley", 5, 15, 18, 1.0], ["narr", 5, 19, 22, .5], ["narr", 5, 23, 26, .8], ["narr", 5, 27, 34, 2.6], ["narr", 5, 35, 36, 1.4]],
    "s6": [["narr", 6, 0, 4, .5], ["narr", 6, 5, 9, .5], ["justin", 6, 10, 18, .8], ["narr", 6, 19, 27, 1.6], ["narr", 6, 28, 36, .9], ["justin", 6, 37, 43, P], ["narr", 6, 44, 45, .4],
           ["cornbot", 6, 46, 47, P], ["narr", 6, 48, 54, 1.0]],
    "s7": [["narr", 7, 0, 4, .7], ["narr", 7, 5, 8, 1.1], ["narr", 7, 9, 14, 1.0], ["narr", 7, 15, 16, .5], ["narr", 7, 17, 18, .7], ["justin", 7, 19, 19, P], ["narr", 7, 20, 21, P], ["justin", 7, 22, 27, .3], ["justin", 7, 28, 37, 1.0]],
    "s8": [["narr", 8, 0, 7, .9], ["cornbot", 8, 8, 11, 1.1], ["cornbot", 8, 12, 13, 1.1], ["cornbot", 8, 14, 17, 1.1], ["cornbot", 8, 18, 19, .8], ["narr", 8, 20, 30, .9], ["cornbot", 8, 31, 31, .4],
           ["narr", 8, 32, 33, .5], ["cornbot", 8, 34, 38, .3], ["cornbot", 8, 39, 42, .5], ["narr", 8, 43, 46, .4], ["narr", 8, 47, 59, 1.0]],
    "s9": [["justin", 9, 0, 1, .4], ["narr", 9, 2, 7, 1.0], ["narr", 9, 8, 10, .8], ["narr", 9, 11, 15, .9], ["justin", 9, 16, 26, 1.0], ["narr", 9, 27, 28, .6], ["cornbot", 9, 29, 29, .5], ["cornbot", 9, 30, 36, .8],
           ["cornbot", 9, 37, 37, .4], ["narr", 9, 38, 39, .3], ["narr", 9, 40, 43, .8], ["cornbot", 9, 44, 53, .9], ["narr", 9, 54, 63, .7], ["cornbot", 9, 64, 67, .7], ["narr", 9, 68, 73, 1.0]],
    "s10a": [["narr", 10, 0, 7, .5], ["narr", 10, 8, 15, 1.0], ["narr", 10, 16, 25, 1.6], ["narr", 10, 26, 34, 2.2]],
    "s10b": [["narr", 10, 35, 42, 2.4], ["narr", 10, 43, 52, 1.2], ["cop", 10, 53, 56, .3], ["narr", 10, 57, 62, .6], ["narr", 10, 63, 68, 1.2]],
    "s11": [["narr", 11, 0, 3, .4], ["cop", 11, 4, 5, .3], ["cop", 11, 6, 8, .9], ["narr", 11, 9, 19, 1.4], ["narr", 11, 20, 23, .7], ["narr", 11, 24, 29, 1.2], ["narr", 11, 30, 36, 1.0],
            ["narr", 11, 37, 48, 1.4], ["narr", 11, 49, 59, 2.0]],
    "s12": [["narr", 12, 0, 9, .8], ["narr", 12, 10, 20, 1.2], ["narr", 12, 21, 33, .5], ["cornbot", 12, 34, 35, .4], ["cornbot", 12, 36, 37, .9], ["narr", 12, 38, 40, .7], ["narr", 12, 41, 51, .7], ["cornbot", 12, 52, 53, .7], ["narr", 12, 54, 58, 1.4]],
    "s13": [["narr", 13, 0, 7, 1.0], ["narr", 13, 8, 14, 1.0], ["narr", 13, 15, 34, 1.0], ["justin", 13, 35, 36, P], ["narr", 13, 37, 38, P], ["justin", 13, 39, 44, .5], ["justin", 13, 45, 50, .5], ["justin", 13, 51, 54, .6]],
    "s15": [["ashley", 15, 0, 2, .6], ["ashley", 15, 3, 6, .4], ["narr", 15, 7, 8, .9], ["narr", 15, 9, 10, .6], ["narr", 15, 11, 15, 1.0], ["narr", 15, 16, 23, .6], ["narr", 15, 24, 29, .5], ["narr", 15, 30, 40, .7], ["narr", 15, 41, 47, 1.2],
            ["narr", 15, 48, 56, .7], ["narr", 15, 57, 64, 1.4], ["narr", 15, 65, 70, 1.0]],
    "end": [["cornbot", 12, 52, 53, .2]],
}

def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)

def quiet(x, a, b):
    """The quietest instant between a and b seconds: where to cut."""
    h, w = 60, 240
    i0, i1 = int(max(0, a) * SR), int(min(len(x) / SR, b) * SR)
    if i1 - i0 < w * 2: return (i0 + i1) // 2
    e = [np.mean(x[i:i + w] ** 2) for i in range(i0, i1 - w, h)]
    return i0 + int(np.argmin(e)) * h + w // 2

def voice(x, who, act=0):
    if CAST[who] is None: return x
    pitch, form, climb, wide = CAST[who]; e = act if isinstance(act, (int, float)) else 0
    f0, t = pw.harvest(x, SR, f0_floor=60, f0_ceil=500)
    f0 = pw.stonemask(x, f0, t, SR); sp = pw.cheaptrick(x, f0, t, SR); ap = pw.d4c(x, f0, t, SR)
    n = sp.shape[1]; hz = np.arange(n) * SR / 2 / (n - 1)
    src = np.clip(np.arange(n) / (form * (1 + .07 * e * np.exp(-(hz / 1100) ** 2))), 0, n - 1); lo = src.astype(int); hi = np.minimum(lo + 1, n - 1); fr = src - lo
    warp = lambda m: m[:, lo] * (1 - fr) + m[:, hi] * fr
    sp2, ap2 = np.ascontiguousarray(np.exp(warp(np.log(sp + 1e-16)))), np.ascontiguousarray(np.clip(warp(ap), 0, 1))
    v = f0 > 0; f = f0.copy()
    if v.any():
        m = np.exp(np.mean(np.log(f0[v]))); goal = pitch * (m / BASE) ** .5 * (1 + climb * e)
        if e:  # a raised voice: higher, wider, and brighter, because the throat works harder
            wide *= 1 + .25 * e
            sung = np.convolve(v.astype(float), np.ones(5) / 5, "same")[:, None]  # vowels only, or every s and t would hiss
            sp2 = np.ascontiguousarray(sp2 * 10 ** (.55 * e * np.clip(np.log2(np.maximum(hz, 1) / 700) / 2, 0, 1) * sung)); ap2 = np.ascontiguousarray(ap2 ** (1 + .5 * e))
        f[v] = goal * (f0[v] / m) ** wide; top = 520 if who in ("ashley", "jacq", "mom", "cornbot") else 430; f[v] = np.where(f[v] > top * .8, top * .8 + top * .3 * np.tanh((f[v] - top * .8) / (top * .3)), f[v])
        u = np.linspace(0, 1, len(f)); wob = np.sin(2 * np.pi * (5.6 * t + .25 * np.sin(2 * np.pi * .9 * t)))
        if act == "sob": f = f * 1.12 * (1 + .055 * wob * np.clip(u * 3, .3, 1)) * (1.06 - .16 * u); sp2 = np.ascontiguousarray(sp2 * (1 + .45 * wob * np.clip(u * 3, .3, 1))[:, None] ** 2)
        if act == "tired": f = f * (.96 - .13 * u); ap2 = np.ascontiguousarray(ap2 ** .7)
    y = pw.synthesize(f, sp2, ap2, SR)[:len(x)]
    y = np.pad(y, (0, len(x) - len(y)))
    if who == "cornbot":  # a little speaker in a robot: doubled, ringing, small
        k = np.arange(len(y)); d = int(.011 * SR)
        y = y + .5 * np.concatenate([np.zeros(d), y[:-d]]) if len(y) > d else y
        y = .8 * y + .28 * y * np.sin(2 * np.pi * 92 * k / SR)
        y = sosfilt(butter(2, [220, 7800], "band", fs=SR, output="sos"), y); y = np.tanh(y * 1.6) / 1.4
    return y

def one(a):
    scene, k, who, x = a; act = ACT.get((scene, k), 0); loud = 1 + .3 * act if isinstance(act, (int, float)) else .9
    y = voice(x, who, act); r = np.sqrt(np.mean(y[np.abs(y) > .01] ** 2)) if (np.abs(y) > .01).any() else 1
    y = y * ((.115 if who == "narr" else .125 * loud) / r); y = np.tanh(y * 1.05) / 1.05
    n = int(.012 * SR); y[:n] *= np.linspace(0, 1, n); y[-n:] *= np.linspace(1, 0, n)
    return scene, k, y

def main():
    words, src, out = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
    os.makedirs(out, exist_ok=True); clips, jobs, meta = {}, [], {}
    for scene, cues in CUES.items():
        rows = []
        for k, (who, pg, a, b, gap) in enumerate(cues):
            pid = f"page-{pg:02d}"; W = words[pid]
            x = clips.setdefault(pid, load(f"{src}/{pid}.mp3"))
            i0 = 0 if a == 0 else quiet(x, W[a - 1][2] - .06, max(W[a][1] + .05, W[a - 1][2] + .1))
            i1 = len(x) if b == len(W) - 1 else quiet(x, W[b][2] - .06, max(W[b + 1][1] + .05, W[b][2] + .1))
            seg = x[i0:i1]
            loud = np.where(np.convolve(np.abs(seg), np.ones(240) / 240, "same") > .006)[0]   # trim the pauses at the ends
            s0, s1 = (max(0, loud[0] - 500), min(len(seg), loud[-1] + 1400)) if len(loud) else (0, len(seg))
            if gap is None: gap = max(.05, (len(seg) - s1) / SR)
            jobs.append((scene, k, who, seg[s0:s1].copy()))
            rows.append({"who": who, "gap": round(gap, 3), "text": " ".join(w[0] for w in W[a:b + 1]).strip("“”()"), "w": [round(W[i][1] - (i0 + s0) / SR, 2) for i in range(a, b + 1)]})
        meta[scene] = rows
    with ProcessPoolExecutor(4) as ex: done = {(s, k): y for s, k, y in ex.map(one, jobs, chunksize=2)}
    for scene, rows in meta.items():
        parts, pos, t = [], 0, 0
        for k, r in enumerate(rows):
            y = done[(scene, k)]; d = len(y) / SR
            hop = SR // 25; env = [float(np.sqrt(np.mean(y[i:i + hop] ** 2))) for i in range(0, len(y), hop)]; top = np.percentile(env, 92) + 1e-6
            r.update(off=round(pos / SR, 3), dur=round(d, 3), t=round(t, 3)); t += d + r.pop("gap")
            if r["who"] != "narr": r["env"] = "".join(str(int(min(9, 9 * (e / top) ** .8))) for e in env)
            parts += [y, np.zeros(int(.12 * SR))]; pos += len(y) + int(.12 * SR)
        sf.write(f"/tmp/v_{scene}.wav", np.concatenate(parts), SR)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"/tmp/v_{scene}.wav", "-c:a", "libmp3lame", "-b:a", "80k", f"{out}/{scene}.mp3"], check=True)
        print(scene, "lines", len(rows), "len %.1f" % t)
    json.dump(meta, open(f"{out}/lines.json", "w"), ensure_ascii=False, separators=(",", ":"))

if __name__ == "__main__": main()
