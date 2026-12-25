"""A tiny digital clay kit: soft shapes that melt into each other (signed distance fields),
turned into meshes, thinned out, and packed for the web page."""
import gzip, json, struct
import numpy as np
from skimage.measure import marching_cubes
import fast_simplification

V = lambda *a: np.array(a, np.float32)
rng = np.random.default_rng(12)

# ---- shapes: each is a function of points (N,3) giving distance to the surface
def ell(c, r, R=None):
    c, r = V(*c), V(*(r if hasattr(r, "__len__") else (r,) * 3))
    def f(p):
        q = p - c
        if R is not None: q = q @ R
        k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / (r * r), axis=1)
        return np.where(k0 < 1e-4, -r.min(), k0 * (k0 - 1) / (k1 + 1e-9))
    f.box = (c - r.max(), c + r.max()); return f
def cap(a, b, ra, rb=None):
    a, b = V(*a), V(*b); rb = ra if rb is None else rb; ab = b - a; L = float(ab @ ab) + 1e-12
    def f(p):
        t = np.clip((p - a) @ ab / L, 0, 1); return np.linalg.norm(p - a - t[:, None] * ab, axis=1) - (ra + (rb - ra) * t)
    m = max(ra, rb); f.box = (np.minimum(a, b) - m, np.maximum(a, b) + m); return f
def chain(pts, rs, k=.0):
    seg = [cap(pts[i], pts[i + 1], rs[i], rs[i + 1]) for i in range(len(pts) - 1)]
    return union(seg, k) if len(seg) > 1 else seg[0]
def box(c, h, r=.01, R=None):
    c, h = V(*c), V(*h) - r
    def f(p):
        q = p - c
        if R is not None: q = q @ R
        q = np.abs(q) - h; return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
    m = np.linalg.norm(h) + r if R is not None else h + r; f.box = (c - m, c + m); return f
def cyl(c, r, h, rd=.006, R=None, r2=None):
    """upright cylinder/cone, half height h"""
    c = V(*c); r2 = r if r2 is None else r2
    def f(p):
        q = p - c
        if R is not None: q = q @ R
        t = np.clip(q[:, 1] / h * .5 + .5, 0, 1); rr = r + (r2 - r) * t
        d = np.stack([np.hypot(q[:, 0], q[:, 2]) - rr + rd, np.abs(q[:, 1]) - h + rd], 1)
        return np.linalg.norm(np.maximum(d, 0), axis=1) + np.minimum(d.max(1), 0) - rd
    m = np.hypot(max(r, r2), h) if R is not None else V(max(r, r2), h, max(r, r2)); f.box = (c - m, c + m); return f
def torus(c, r, t, R=None, sq=(1, 1, 1)):
    c = V(*c); sq = V(*sq)
    def f(p):
        q = p - c
        if R is not None: q = q @ R
        q = q / sq; return (np.hypot(np.hypot(q[:, 0], q[:, 2]) - r, q[:, 1]) - t) * sq.min()
    m = (r + t) * sq.max(); f.box = (c - m, c + m); return f
def rot(x=0, y=0, z=0):
    cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    return (np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])).astype(np.float32)

def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def union(fs, k=.0):
    def f(p):
        d = np.full(len(p), 9., np.float32)
        for g in fs:   # only touch points near each shape: hair has hundreds of locks
            lo, hi = g.box; m = np.all((p > lo - .05 - k) & (p < hi + .05 + k), 1)
            if m.all(): d = smin(d, g(p), k)
            elif m.any(): d[m] = smin(d[m], g(p[m]), k)
            if not m.all():
                far = ~m; d[far] = np.minimum(d[far], .05)
        return d
    f.box = (np.min([g.box[0] for g in fs], 0), np.max([g.box[1] for g in fs], 0)); return f
def cut(a, b, k=.0):
    f = lambda p: -smin(-a(p), b(p), k); f.box = a.box; return f
def both(a, b, k=0.):
    f = lambda p: -smin(-a(p), -b(p), k); f.box = (np.maximum(a.box[0], b.box[0]), np.minimum(a.box[1], b.box[1])); return f

# ---- handmade wobble
_N = rng.random((32, 32, 32)).astype(np.float32)
def noise(p, s):
    q = p * s + 100; i = np.floor(q).astype(int); f = q - i; f = f * f * (3 - 2 * f); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                r = r + _N[(i[:, 0] + a) % 32, (i[:, 1] + b) % 32, (i[:, 2] + c) % 32] * np.abs(1 - a - f[:, 0]) * np.abs(1 - b - f[:, 1]) * np.abs(1 - c - f[:, 2])
    return r * 2 - 1
def dented(f, amp=.0014, s=28):
    g = lambda p: f(p) + amp * noise(p, s) + amp * .5 * noise(p, s * 2.7); g.box = (f.box[0] - .004, f.box[1] + .004); return g

# ---- to triangles
def grad(f, p, e=.0016):
    n = np.stack([f(p + V(*(e if j == i else 0 for j in range(3)))) - f(p - V(*(e if j == i else 0 for j in range(3)))) for i in range(3)], 1)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
def mesh(f, step=.006, tris=2000):
    lo, hi = f.box[0] - step * 2.5, f.box[1] + step * 2.5
    n = np.ceil((hi - lo) / step).astype(int) + 1; c = 3; nc = n // c + 2
    ax = [lo[i] + np.arange(nc[i]) * step * c for i in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing="ij"), -1).reshape(-1, 3).astype(np.float32); D = f(G).reshape(nc)
    F = np.repeat(np.repeat(np.repeat(D, c, 0), c, 1), c, 2)
    n2 = np.array(F.shape); idx = np.argwhere(np.abs(F) < step * c * 1.9)
    F[tuple(idx.T)] = f((lo + (idx) * step).astype(np.float32))
    v, t, _, _ = marching_cubes(F.astype(np.float32), 0.0, spacing=(step,) * 3); v = v + lo
    t = t[:, ::-1] if _wind(v, t) < 0 else t
    if len(t) > tris: v, t = fast_simplification.simplify(v.astype(np.float32), t.astype(np.int32), target_reduction=1 - tris / len(t), agg=4)
    v = v.astype(np.float32); return v, t.astype(np.int32)
def _wind(v, t): return np.einsum("ij,ij->i", v[t[:, 0]], np.cross(v[t[:, 1]], v[t[:, 2]])).sum()

srgb = lambda h: V(*(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))

class Clay:
    """Collects pieces (skin, sweater, hair...), then packs them as one mesh per part."""
    def __init__(s, name, bones):
        s.name, s.bones, s.pieces, s.extra = name, bones, [], {}
        s.bi = {b[0]: i for i, b in enumerate(bones)}
    def add(s, f, col, tris=1500, step=.006, bind=None, part="main", knit=0, gloss=.12, sss=0, glow=0, dent=.0012, paint=None, dpos=None, ao=1, shadow=1):
        """bind: bone name, or function(points) -> (N, bones) weights"""
        g = dented(f, dent) if dent else f
        v, t = mesh(g, step, tris); n = grad(g, v)
        c = np.repeat((srgb(col) if isinstance(col, str) else V(*col))[None], len(v), 0)
        if paint: c = paint(v, n, c)
        W = np.zeros((len(v), len(s.bones)), np.float32)
        if callable(bind): W = bind(v)
        else: W[:, s.bi[bind or s.bones[0][0]]] = 1
        s.pieces.append(dict(f=g, v=v, t=t, n=n, c=np.clip(c, 0, 1), W=W, part=part, mat=(knit, gloss, sss, glow), d=dpos(v) if dpos else v, ao=ao)); return s
    def raw(s, v, t, n, c, bind, part="main", mat=(0, .1, 0, 0), ao=0):
        W = np.zeros((len(v), len(s.bones)), np.float32); W[:, s.bi[bind]] = 1
        s.pieces.append(dict(f=None, v=v.astype(np.float32), t=t.astype(np.int32), n=n, c=c, W=W, part=part, mat=mat, d=v, ao=ao)); return s
    def pack(s, path):
        parts = {}
        for p in s.pieces: parts.setdefault(p["part"], []).append(p)
        head, blob, stat = {"name": s.name, "bones": s.bones, "parts": [], **s.extra}, [], []
        def put(a): 
            b = a.tobytes(); b += b"\0" * (-len(b) % 4); o = sum(map(len, blob)); blob.append(b); return o
        for name, ps in parts.items():
            solid = [q["f"] for q in s.pieces if q["f"] is not None and q["part"] in ("main", name)]
            v = np.concatenate([p["v"] for p in ps]); n = np.concatenate([p["n"] for p in ps]); c = np.concatenate([p["c"] for p in ps]); W = np.concatenate([p["W"] for p in ps]); d = np.concatenate([p["d"] for p in ps])
            m = np.concatenate([np.repeat(V(*p["mat"])[None], len(p["v"]), 0) for p in ps]); k = np.concatenate([np.full(len(p["v"]), p["ao"], np.float32) for p in ps])
            t, o = [], 0
            for p in ps: t.append(p["t"] + o); o += len(p["v"])
            t = np.concatenate(t); occ = np.zeros(len(v), np.float32)
            U = union(solid, 0)
            for h, w in ((.008, .9), (.02, .8), (.045, .6), (.09, .4)): occ += w * np.clip((h - U(v + n * h)) / h, 0, 1)
            ao = 1 - k * np.clip(occ * .42, 0, .78)
            top = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, top, 1); w4 = w4 / (w4.sum(1, keepdims=True) + 1e-9)
            wi = np.round(w4 * 255).astype(int); wi[:, 0] += 255 - wi.sum(1)
            lo, hi = v.min(0), v.max(0); sc = np.maximum(hi - lo, 1e-5)
            pos = np.round((v - lo) / sc * 65535).astype(np.uint16); dq = np.clip(np.round(d * 8192), -32767, 32767).astype(np.int16)
            e = dict(name=name, n=len(v), tris=len(t), lo=lo.round(5).tolist(), sc=sc.round(5).tolist())
            e["pos"] = put(np.concatenate([pos, np.zeros((len(v), 1), np.uint16)], 1)); e["nor"] = put(np.concatenate([np.round(n * 127), np.zeros((len(v), 1))], 1).astype(np.int8))
            e["col"] = put(np.round(np.concatenate([c, ao[:, None]], 1) * 255).astype(np.uint8)); e["mat"] = put(np.round(np.clip(m, 0, 1) * 255).astype(np.uint8))
            e["det"] = put(np.concatenate([dq, np.zeros((len(v), 1), np.int16)], 1))
            if len(s.bones) > 1: e["si"] = put(top.astype(np.uint8)); e["sw"] = put(wi.astype(np.uint8))
            big = len(v) > 65535; e["big"] = big; e["idx"] = put(t.astype(np.uint32 if big else np.uint16)); head["parts"].append(e); stat.append(f"{name}:{len(t)}")
        write(path, head, b"".join(blob)); print(s.name, " ".join(stat), flush=True)

def write(path, head, body):
    j = json.dumps(head, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4)
    with open(path, "wb") as f: f.write(gzip.compress(struct.pack("<I", len(j)) + j + body, 9))
