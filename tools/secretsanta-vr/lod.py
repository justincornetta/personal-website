"""Lighter copies of characters for crowded scenes.

    python lod.py SUFFIX KEEP name name ...

Reads public/secretsanta-vr/clay/NAME.clay, merges small triangles until KEEP (0..1) of them are left and writes
NAME<SUFFIX>.clay. Colours, bones and mouths stay the same; faces keep more detail than bodies, and eyes stay perfectly round.
"""
import sys, gzip, json, struct, os
import numpy as np, fast_simplification as fs
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/secretsanta-vr/clay/")
FIELDS = dict(pos=(np.uint16, 4), nor=(np.int8, 4), col=(np.uint8, 4), mat=(np.uint8, 4), det=(np.int16, 4), si=(np.uint8, 4), sw=(np.uint8, 4))


def eye(p, c):
    """an eyeball is never thinned at random, or the pupil frays: whole rings and spokes go, the rest stay where they were"""
    d = p - c; a = np.arctan2(np.hypot(d[:, 0], d[:, 1]), d[:, 2]); q = np.arctan2(d[:, 1], d[:, 0]) % (2 * np.pi)
    from people import EYE_RINGS as R, EYE_SPOKES as M
    ring = np.abs(a[:, None] - np.array(R)).argmin(1); spoke = np.round(q / (2 * np.pi / M)).astype(int) % M
    if len(p) != len(R) * M: return None
    at = np.zeros((len(R), M), int)
    for i in range(len(p)): at[(ring[i], spoke[i]) if ring[i] else (0, i % M)] = i
    rows = [at[i] for i, r in enumerate(R) if r not in (.10, .9)]; t = []
    for i in range(len(rows) - 1):
        for j in range(M):
            k = (j + 1) % M; t.append([rows[i][j], rows[i + 1][j], rows[i + 1][k]])
            if i: t.append([rows[i][j], rows[i + 1][k], rows[i][k]])
    t = np.array(t); used, inv = np.unique(t, return_inverse=True); return used, inv.reshape(-1, 3)


def main(suffix, keep, *names):
    for name in names:
        b = gzip.open(f"{D}{name}.clay").read(); n = struct.unpack("<I", b[:4])[0]; head, buf = json.loads(b[4:4 + n]), b[4 + n:]
        blob, size = [], 0

        def put(a):
            nonlocal size
            q = a.tobytes(); q += b"\0" * (-len(q) % 4); blob.append(q); size += len(q); return size - len(q)

        parts, stat = [], []
        for e in head["parts"]:
            F = {k: np.frombuffer(buf, t, e["n"] * w, e[k]).reshape(e["n"], w) for k, (t, w) in FIELDS.items() if k in e}
            tri = np.frombuffer(buf, np.uint32 if e.get("big") else np.uint16, e["tris"] * 3, e["idx"]).reshape(-1, 3).astype(np.int64)
            p = F["pos"][:, :3] / 65535 * np.array(e["sc"]) + np.array(e["lo"]); nor = F["nor"][:, :3] / 127
            # every separate lump of clay is thinned by itself, so an eyebrow never melts into a forehead
            m = coo_matrix((np.ones(len(tri) * 2), (np.r_[tri[:, 0], tri[:, 1]], np.r_[tri[:, 1], tri[:, 2]])), (e["n"], e["n"])); k, lab = connected_components(m, False)
            keepv, newt, off = [], [], 0
            for c in range(k):
                vi = np.flatnonzero(lab == c); ti = tri[lab[tri[:, 0]] == c]
                if len(ti) == 0: continue
                re = np.full(e["n"], -1); re[vi] = np.arange(len(vi)); t = re[ti]
                r = min(1.0, float(keep) * (1.5 if len(ti) < 700 else 1.0))
                bone = head["bones"][F["si"][vi[0], 0]] if "si" in F else [""]; whole = eye(p[vi], np.array(bone[2])) if bone[0] in ("eyeL", "eyeR") else None
                if whole: q, t2, near = p[vi][whole[0]], whole[1], vi[whole[0]]
                elif len(ti) > 60 and r < 1:
                    q, t2 = fs.simplify(p[vi].astype(np.float32), t.astype(np.int32), 1 - r); a, w, d = p[vi][t].transpose(1, 0, 2)
                    fn = np.cross(q[t2[:, 1]] - q[t2[:, 0]], q[t2[:, 2]] - q[t2[:, 0]]); vn = np.zeros_like(q)
                    for j in range(3): np.add.at(vn, t2[:, j], fn)
                    vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-9
                    _, near = cKDTree(np.c_[p[vi], nor[vi] * .01]).query(np.c_[q, vn * .01]); near = vi[near]
                else: q, t2, near = p[vi], t, vi
                keepv.append((q, near)); newt.append(t2 + off); off += len(q)
            q = np.concatenate([a for a, _ in keepv]); near = np.concatenate([a for _, a in keepv]); t = np.concatenate(newt)
            f = dict(name=e["name"], n=len(q), tris=len(t), lo=e["lo"], sc=e["sc"], big=len(q) > 65535)
            pos = np.clip(np.round((q - np.array(e["lo"])) / np.array(e["sc"]) * 65535), 0, 65535).astype(np.uint16)
            f["pos"] = put(np.concatenate([pos, np.zeros((len(q), 1), np.uint16)], 1))
            for key in F:
                if key != "pos": f[key] = put(F[key][near])
            f["idx"] = put(t.astype(np.uint32 if f["big"] else np.uint16)); parts.append(f); stat.append(f"{e['name']} {e['tris']}>{len(t)}")
        j = json.dumps({**head, "parts": parts}, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4)
        with open(f"{D}{name}{suffix}.clay", "wb") as o: o.write(gzip.compress(struct.pack("<I", len(j)) + j + b"".join(blob), 9))
        print(name, "; ".join(stat), flush=True)


if __name__ == "__main__": main(*sys.argv[1:])
