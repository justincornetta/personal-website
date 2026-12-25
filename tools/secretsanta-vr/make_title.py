#!/usr/bin/env python3
"""The letters of the film's title, cut out of the book's typeface: writes public/secretsanta-vr/title.js.

  pip install fonttools brotli uharfbuzz skia-pathops && python3 make_title.py
Each letter is a list of closed outlines (counter-clockwise ones are solid, the others are holes), in units of the capital height.
"""
import io, json, math, os
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.ttLib.removeOverlaps import removeOverlaps
from fontTools.pens.recordingPen import DecomposingRecordingPen

HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(HERE, "../../public/secretsanta-vr"); LINES = ["Ashley\u2019s", "Secret Santa"]
font = TTFont(os.path.join(PUB, "fonts/fraunces-bold.woff2")); font.flavor = None; raw = io.BytesIO(); font.save(raw); shaper = hb.Font(hb.Face(raw.getvalue())); removeOverlaps(font, [font.getBestCmap()[ord(c)] for c in set("".join(LINES)) - {" "}]); glyphs = font.getGlyphSet(); cap = font["OS/2"].sCapHeight or 700

def outline(name):
  pen = DecomposingRecordingPen(glyphs); glyphs[name].draw(pen); loops, now = [], []
  def bez(*p, n): # points along a curve, without its start
    k = len(p) - 1
    for i in range(1, n + 1):
      t = i / n; now.append(tuple(sum(math.comb(k, j) * (1 - t) ** (k - j) * t ** j * q[a] for j, q in enumerate(p)) for a in (0, 1)))
  steps = lambda *p: max(2, min(9, round(sum(math.dist(a, b) for a, b in zip(p, p[1:])) / cap * 13)))
  for op, a in pen.value:
    if op == "moveTo": now = [a[0]]
    elif op == "lineTo": now.append(a[0])
    elif op == "curveTo": bez(now[-1], *a, n=steps(now[-1], *a))
    elif op == "qCurveTo":
      pts = list(a); on = now[-1]
      for i, c in enumerate(pts[:-1]):
        end = pts[-1] if i == len(pts) - 2 else ((c[0] + pts[i + 1][0]) / 2, (c[1] + pts[i + 1][1]) / 2); bez(on, c, end, n=steps(on, c, end)); on = end
    elif op in ("closePath", "endPath"):
      if math.dist(now[0], now[-1]) < 1: now.pop()
      area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(now, now[1:] + now[:1])) / 2; loops.append((area, now))
  solid = max(loops, key=lambda l: abs(l[0]))[0] > 0
  return [[round(v / cap, 4) for p in (l if (a > 0) == solid else l) for v in p] for a, l in sorted(loops, key=lambda l: -abs(l[0]))], [(a > 0) == solid for a, l in sorted(loops, key=lambda l: -abs(l[0]))]

letters, rows = {}, []
for text in LINES:
  buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties(); hb.shape(shaper, buf, {"kern": True, "liga": False}); x, row = 0, []
  for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
    name = font.getGlyphName(info.codepoint); ch = text[info.cluster]
    if ch != " ":
      if ch not in letters: loops, solid = outline(name); letters[ch] = [[int(s), l] for l, s in zip(loops, solid)]
      row.append([ch, round((x + pos.x_offset) / cap, 4)])
    x += pos.x_advance
  rows.append({"w": round(x / cap, 4), "at": row})
with open(os.path.join(PUB, "title.js"), "w") as f:
  f.write("// Written by tools/secretsanta-vr/make_title.py: the title in the book's typeface, as outlines. 1 = solid, 0 = hole; units are capital heights.\n")
  f.write("export const LETTERS = " + json.dumps(letters, ensure_ascii=False, separators=(",", ":")) + ";\nexport const ROWS = " + json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + ";\n")
print({k: sum(len(l) // 2 for _, l in v) for k, v in letters.items()}, [r["w"] for r in rows], os.path.getsize(os.path.join(PUB, "title.js")))
