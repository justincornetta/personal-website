#!/usr/bin/env python3
"""The film score: one through-composed cue per scene, built from old carols and classics (all public domain) and timed to the action.

  python3 make_music.py            renders every cue into public/secretsanta-vr/music
  python3 make_music.py plan tea   renders only those
Times in the cues are seconds of film time (see the dump of each scene's lines and sounds).
"""
import json, os, sys
from multiprocessing import Pool
import numpy as np
from score import Cue, Grid, INS, SR, chord, midi, save, loud

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/secretsanta-vr/music"); CUES = {}
def cue(name, dur, lufs=-17.0, **o):
  def deco(f): CUES[name] = (f, dur, lufs, o); return f
  return deco

DECK = "C5:1.5 Bb4:.5 A4:1 G4 F4 G4 A4 F4 G4:.5 A4 Bb4 G4 A4:1.5 G4:.5 F4:1 E4 F4:2"; DECKC = "F:8 C7:2 F:2 F/C:1 C7:1 F:2"
DECKB = "G4:1.5 A4:.5 Bb4:1 G4 A4:1.5 Bb4:.5 C5:1 G4 A4:.5 B4 C5:1 D5:.5 E5 F5:1 E5 D5 C5:2"; DECKBC = "C7:4 F:3 C:1 F:2 Bb:2 C:1 G7:1 C7:2"
DECKD = "C5:1.5 Bb4:.5 A4:1 G4 F4 G4 A4 F4 D5:.5 D5 D5 D5 C5:1.5 Bb4:.5 A4:1 G4 F4:2"; DECKDC = "F:8 Bb:2 F:2 F/C:1 C7:1 F:2"
JING = "B4:1 B4 B4:2 B4:1 B4 B4:2 B4:1 D5 G4:1.5 A4:.5 B4:4 C5:1 C5 C5:1.5 C5:.5 C5:1 B4 B4 B4:.5 B4 B4:1 A4 A4 B4 A4:2 D5:2"; JINGC = "G:16 C:4 G:4 A7:4 D7:4"
JINGE = "B4:1 B4 B4:2 B4:1 B4 B4:2 B4:1 D5 G4:1.5 A4:.5 B4:4 C5:1 C5 C5:1.5 C5:.5 C5:1 B4 B4 B4:.5 B4 D5:1 D5 C5 A4 G4:4"; JINGEC = "G:16 C:4 G:4 D7:4 G:4"
WISH = "D4:1 | G4:1 G4:.5 A4 G4 F#4 | E4:1 E4 E4 | A4:1 A4:.5 B4 A4 G4 | F#4:1 D4 D4 | B4:1 B4:.5 C5 B4 A4 | G4:1 E4 D4:.5 D4 | E4:1 A4 F#4 | G4:2"; WISHC = "G:3 C:3 A7:3 D:3 G:3 Em:3 Am:1 D7:2 G:3"
WISHB = "D4:1 | G4 G4 G4 | F#4:2 F#4:1 | G4 F#4 E4 | D4:2 A4:1 | B4:1 A4:.5 A4 G4 G4 | D5:1 D4 D4:.5 D4 | E4:1 A4 F#4 | G4:2"; WISHBC = "G:3 D:3 Em:1 A7:2 D:3 G:3 G/B:3 C:1 D7:2 G:3"
TREE = "C4:.5 | F4:.75 F4:.25 F4:1.5 G4:.5 | A4:.75 A4:.25 A4:1.5 A4:.5 | G4:.5 A4 Bb4:1 E4 | G4 F4 r:.5"; TREEC = "F:3 F:3 Gm:1 C7:2 C7:1 F:2"
TREEB = "C5:.5 | C5 A4 D5:1.5 C5:.5 | C5 Bb4 Bb4:1.5 Bb4:.5 | Bb4 G4 C5:1.5 Bb4:.5 | Bb4 A4 A4:1 r:.5"; TREEBC = "F:1 Bb:1 F:1 C7:3 C7:3 F:3"
NOEL = "F#4:.5 E4 | D4:1.5 E4:.5 F#4 G4 | A4:2 B4:.5 C#5 | D5:1 C#5 B4 | A4:2 B4:.5 C#5 | D5:1 C#5 B4 | A4 B4 C#5 | D5 A4 G4 | F#4:2"; NOELC = "D:3 A:3 Bm:2 G:1 D:3 G:3 D:1 G:1 A:1 D:1 D/F#:1 A7:1 D:3"
KINGS = "B4:2 A4:1 | G4:2 E4:1 | F#4 G4 F#4 | E4:3 | B4:2 A4:1 | G4:2 E4:1 | F#4 G4 F#4 | E4:3"; KINGSC = "Em:6 B7:3 Em:3 Em:6 B7:3 Em:3"
GOD = "E4:1 | E4 B4 B4 A4 | G4 F#4 E4 D4 | E4 F#4 G4 A4 | B4:3 E4:1 | E4 B4 B4 A4 | G4 F#4 E4 D4 | E4 F#4 G4 A4 | B4:3"; GODC = "Em:4 Em:2 C:1 D:1 C:2 Em:1 Am:1 B7:4 Em:4 Em:2 C:1 D:1 C:2 Em:1 Am:1 B7:3"
JOY = "D5:2 C#5:1.5 B4:.5 | A4:3 G4:1 | F#4:2 E4 | D4:3 A4:1 | B4:3 B4:1 | C#5:3 C#5:1 | D5:4"; JOYC = "D:4 D:3 G:1 D:2 A7:2 D:4 G:4 A7:4 D:4"
SILENT = "G4:1.5 A4:.5 G4:1 | E4:3 | G4:1.5 A4:.5 G4:1 | E4:3 | D5:2 D5:1 | B4:3 | C5:2 C5:1 | G4:3 | A4:2 A4:1 | C5:1.5 B4:.5 A4:1 | G4:1.5 A4:.5 G4:1 | E4:3 | A4:2 A4:1 | C5:1.5 B4:.5 A4:1 | G4:1.5 A4:.5 G4:1 | E4:3 | D5:2 D5:1 | F5:1.5 D5:.5 B4:1 | C5:3 | E5:3 | C5:1 G4 E4 | G4:1.5 F4:.5 D4:1 | C4:3"
SILENTC = "C:12 G7:6 C:6 F:6 C:6 F:6 C:6 G7:6 C:6 C/G:3 G7:3 C:3"
NICK = "B4:1 B4 B4 B4 A4 A4 A4:2 | G4:1 G4 G4 G4 B4:4 | E4:1 E4 E4 E4 D4 D4 G4:2 | A4:1 G4 A4 B4 A4:4"; NICKC = "G:4 D:4 Em:4 Bm:4 C:4 G:4 A7:4 D7:4"
NICKE = "B4:1 B4 B4 B4 A4 A4 A4:2 | G4:1 G4 G4 G4 B4:4 | E4:1 E4 E4 E4 D4 D4 G4:2 | A4:1 G4 A4 B4 G4:4"; NICKEC = "G:4 D:4 Em:4 Bm:4 C:4 G:4 D7:4 G:4"
WENC = "G4:1 G4 G4 A4 G4 G4 D4:2 E4:1 D4 E4 F#4 G4:2 G4:2"; WENCC = "G:4 G:2 D7:2 C:2 A7:1 D7:1 G:4"
CHILD = "A4:1 | C5:2 D5:1 | E5:1.5 F5:.5 E5:1 | D5:2 B4:1 | G4:1.5 A4:.5 B4:1 | C5:2 A4:1 | A4:1.5 G#4:.5 A4:1 | B4:2 G#4:1 | E4:2 A4:1 | C5:2 D5:1 | E5:1.5 F5:.5 E5:1 | D5:2 B4:1 | G4:1.5 A4:.5 B4:1 | C5:1.5 B4:.5 A4:1 | G#4:1.5 F#4:.5 G#4:1 | A4:3"; CHILDC = "Am:3 C:3 G:3 Em:3 Am:3 F:3 E:6 Am:3 C:3 G:3 Em:3 Am:3 E7:3 Am:3"
FAITH = "G4:1 | G4:2 D4:1 G4 | A4:2 D4:2 | B4:1 A4 B4 C5 | B4:2 A4:1 G4 | G4:2 F#4:1 E4 | F#4 G4 A4 B4 | F#4:2 E4:1.5 D4:.5 | D4:3"; FAITHC = "G:4 D:4 G:2 D/F#:1 Am:1 G:2 D:1 G:1 Em:2 D:1 A7:1 D:1 G:1 D:1 G:1 D/A:2 A7:2 D:3"
CANCAN = "D5:2 | E5:.5 G5 F#5 E5 | A5:1 A5 | A5:.5 B5 F#5 G5 | E5:1 E5 | E5:.5 G5 F#5 E5 | D5 D6 C#6 B5 | A5 G5 F#5 E5"; CANCANC = "D:2 A7:2 D:2 D:2 A7:2 A7:2 D:2 A7:2"
SHCH = "Bb4:1 A4:.5 Bb4 G4:1"
def bar(cells, n): return " ".join([cells] * n)

@cue("plan", 39.9)
def plan(c):
  # Carol of the Bells: a mission is being planned
  G = Grid(.2, bpm=183); c.mel("cel", G, bar(SHCH, 11), tr=12, v=72)
  c.mel("vn1p", G, bar(SHCH, 9), at=6, v=62); c.mel("glock", G, bar("Bb5:1 r:2", 5), at=18, v=48); c.pad(G, c.prog("Gm:3 Gm/F:3 Eb:3 D7:3 Gm:3 Gm/F:3 Eb:3 D7:3", at=6), v=52, bass=None); c.mel("cbp", G, "G2:3 F2 Eb2 D2 G2 F2 Eb2 D2", at=6, v=84); c.mel("ob", G, "D5:3 C5 Bb4 A4", at=18, v=66, art=1.02); c.swell(("vn2s", "vas", "vcs"), (0, .3), (8, .6), (11.3, 1), (12, .5))
  c.roll(10.6, 11.5, "G2", 30, 96); c.hit(11.5, "Gm", 104, .5); c.note("vct", 11.5, "G2", 1.5, 90); c.note("cbt", 11.5, "G2", 1.5, 90)
  # he explains; tiptoeing basses under the words
  S = Grid(12.6, bpm=112); c.mel("cbp", S, "G2:1 r D2 r G2 r A2 r Bb2 r A2 r G2 r D2 r", v=82); c.mel("vap", S, "r:1 Bb3+D4 r Bb3+D4 r Bb3+D4 r C4+D4 r Bb3+G4 r C4+F#4 r Bb3+D4 r A3+C4", v=56); c.mel("bn", S, "r:3 Bb3:1' A3:.5' Bb3' G3:1' r:4.5 Bb3:.5' A3' Bb3' G3:1'", v=66)
  # the computer looks: the same bell figure, faster and climbing
  R = Grid(21.7, 24.35, 32); [c.mel(("xyl", "mar") if k < 4 else ("xyl", "mar", "cel"), R, "Bb4:1 A4 Bb4 G4", at=4 * k, tr=k * 1 + (12 if k > 3 else 0), v=58 + 5 * k, art=.6) for k in range(8)]; c.roll(23.2, 24.35, "C3", 20, 70); c.mel("vn1t", R, "G4:8 A4 Bb4 C5", v=58, art=1.02)
  # found it
  D = Grid(24.7, bpm=159); c.note("bells", 24.4, "F5", 2, 70); c.note("harp", 24.4, "F6", 2, 80); c.mel(("fl", "glock"), D, DECK, tr=12, v=78); c.mel("cl", D, DECK, v=66); c.oom(D, c.prog(DECKC), v=74, five=True); c.drum(D, ["x...o..."], [83], reps=8, kit="ork", v=46); c.pad(D, c.prog(DECKC), v=44, bass=None)
  # dialling: waiting on C7, and a small wilted fanfare
  W = Grid(30.75, bpm=150); c.oom(W, c.prog("C7:8 F:4"), v=60, off=1); c.mel("cel", W, "r:1 E5:.5 G5 Bb5:1 r r E5:.5 G5 C6:1", tr=0, v=56); c.mel(("mute",), W, "C4:.5' F4:.25' F4' A4:1' C5:1.5", at=8.5, v=88); c.gliss("harp", 35.3, 35.95, "C4", "C6", key=5, v=52)
  B = Grid(36.9, bpm=126); c.mel(("bn", "cbp"), B, "F3:.5' r E3' r Eb3' r D3' r C3:1.2", v=92); c.mel("cl", B, "A3:.5' r Ab3' r G3' r F#3' r E3:1.2", v=70); c.note("bn", 39.55, "F2", .16, 104); c.note("cbp", 39.55, "F2", .3, 110); c.note("vap", 39.55, "A3", .2, 80)

AWAY = "C5:1 | C5 Bb4 A4 | A4 G4 F4 | F4 E4 D4 | C4:2 C4:1 | C4 D4 C4 | C4 G4 E4 | D4 C4 F4 | A4:2"; AWAYC = "F:3 F:3 Bb:3 F:3 C7:3 C7:3 F:3 F:3"
LULL = "A4:.5 A4 | C5:2 A4:.5 A4 | C5:2 A4:.5 C5 | F5:1 E5 D5 | D5 C5 G4:.5 A4 | Bb4:2 G4:.5 A4 | Bb4:2"; LULLC = "F:3 F:3 F:3 C7:3 C7:3 C7:3"
HARK = "D4:1 G4 G4:1.5 F#4:.5 | G4:1 B4 B4 A4 | D5:1 D5 D5:1.5 C5:.5 | B4:1 A4 B4:2"; HARKC = "G:4 G:1 G/B:1 D:2 G:2 Am:2 G:1 D:1 G:2"
KING1 = "B3:.5 C#4 D4 E4 F#4 D4 F#4:1 | F4:.5 C#4 F4:1 E4:.5 C4 E4:1 | B3:.5 C#4 D4 E4 F#4 D4 F#4 B4 | A4 F#4 D4 F#4 A4:2"
PLUM = "r:.5 G5:.25 E5 G5:.5 F#5 | D#5:.5 E5 D5:.25 D5 D5:.5 | C#5:.25 C#5 C#5:.5 C5:.25 C5 C5:.5 | B4:.25 E5 C5 E5 B4:.5 r"; PLUMC = "Em:2 B7:.5 Em:.5 G:1 A7:1 Am6:1 Em/B:1 B7:1"
TELL = "B4:.25 B4 B4:.5 B4:.25 B4 B4:.5 B4:.25 B4 E5:.5 F#5 G#5 | B4:.25 B4 B4:.5 B4:.25 B4 E5:.5 G#5:.25 G#5 F#5:.5 D#5 B4"
DASH = "D4:1 B4 A4 G4 D4:3 D4:.5 D4 | D4:1 B4 A4 G4 E4:4 | E4:1 C5 B4 A4 F#4:4 | D5:1 D5 C5 A4 B4:4"; DASHC = "G:8 G:4 C:4 Am:4 D7:4 D7:4 G:4"

@cue("call", 44.0)
def call(c):
  # hold music: the family on two giant phones, with a hotel-lobby Deck the Halls. A bar is 1.3 s, so every item Mom throws lands on a downbeat, one key higher each time
  G = Grid(1.1, bpm=4 / 1.3 * 60); up = "F6:12 F6:4 Gb6:4 G6:4 Ab6:4 A6:4 Bb6:4 C7:4"; P = c.prog(up); Q = c.prog("F6:6 Dm7:2 Gm7:2 F6:2 F/C:1 C7:1 F6:2 F6:6 Dm7:2 Gm7:2 F6:2 F/C:1 C7:1 F6:2", at=40)
  for b, l, pcs, r in P + Q:
    w = c.voice(pcs[:4], 55, 72, 3)
    for k in range(int(l)):
      x = b + k
      if x % 4 in (0, 2): c.note("bass", G(x), 33 + (r + (7 if x % 4 == 2 and l > 2 else 0) - 33) % 12, .5, 84)
      if x % 4 == 1: c.note("bass", G(x + .5), 33 + (r - 33) % 12, .2, 62)
      if (x % 8) in (0, 3, 6): [c.note("gtr", G(x + (.5 if x % 8 == 3 else 0)), n, .3, 66) for n in w]
      if (x % 8) in (1, 4): [c.note("gtr", G(x + .5), n, .2, 54) for n in w]
  c.drum(G, ["x.o.x.o.x.o.x.o.", "x.....x.........", "............x..."], [70, 36, 37], reps=18, kit="brush", v=52)
  c.mel("vib", G, "r:2 A4:.5 C5 D5 F5:2.5 r:6", v=62); c.mel("vib", G, "C5+F5+A5:1.5' r:2.5 Db5+Gb5+Bb5:1.5' r:2.5 D5+G5+B5:1.5' r:2.5 Eb5+Ab5+C6:1.5' r:2.5 E5+A5+C#6:1.5' r:2.5", at=12, v=80); c.mel("fl", G, "F5:.5 G5 Bb5 D6:2.5 C6:.5 Bb5 G5 E5:2.5", at=32, v=80)
  c.mel("fl", G, DECK, at=40, tr=12, v=78, swing=.0); c.mel("vib", G, "r:3 A4+C5:1' r:3 A4+C5:1' r:1 Bb4+E5:1' r A4+C5:1' r:4", at=40, v=54); c.mel(("fl", "vib"), G, "C5:1.5 Bb4:.5 A4:1 G4 F4 G4 A4 F4 G4:.5 A4 Bb4 G4 A4:1.5 G4:.5 F4:1 E4", at=56, tr=12, v=76)
  c.mel("vib", G, "F4+A4+D5:.6 r F4+A4+C5:.4", at=70.6, v=84); c.note("bass", 25.3, "F2", .3, 90); c.note("brush", 25.3, 49, 1, 44)
  # into the bin, one by one, and the sigh
  for t, n in zip((27.4, 27.8, 28.1, 28.5, 28.8, 29.2), ("F5", "Eb5", "Db5", "C5", "Bb4", "Ab4")): c.note("xyl", t, n, .2, 84); c.note("vn1p", t, n, .3, 90); c.note("cbp", t, midi(n) - 36, .3, 84)
  S = Grid(29.3, bpm=80); c.mel("cl", S, "Ab4:1 G4:.5 F4 E4:1.6", v=62, art=1.0); c.pad(S, c.prog("Fm:2 C7:2"), v=46, bass=None)
  # he closes his eyes: the music leaves the ground
  c.pad(Grid(32.0, bpm=60), c.prog("Bbmaj7:2.6 Gm7:2.6 C9:1.3 F6:.1"), parts=("vn1s", "vn2s", "vas", "vcs"), hi=81, v=50); c.mel("eh", Grid(32.6, bpm=84), "C5:1.5 D5:.5 F5:2 E5:.5 D5 C5:2", v=58, art=1.02); c.swell(("vn1s", "vn2s", "vas", "vcs", "cbs"), (0, .7), (31.9, .35), (36, .7), (37.6, .4), (39.2, 1), (42.5, .9), (44, .3))
  c.gliss("harp", 37.5, 38.6, "C4", "E7", scale=(0, 2, 4, 6, 8, 10), v=66); c.gliss("harp", 38.7, 39.5, "C7", "C4", scale=(0, 2, 4, 6, 8, 10), v=52); c.note("ork", 37.7, 84, 2, 70)
  c.pad(Grid(39.2, bpm=60), c.prog("Dbmaj9:1.7 Ebadd9:1.5 Fmaj9:2.4"), parts=("vn1s", "vn2s", "vas", "vcs"), hi=86, v=66); c.pad(Grid(39.2, bpm=60), c.prog("Dbmaj9:1.7 Ebadd9:1.5 Fmaj9:2.4"), parts=("choir", "choir", "choir"), lo=57, hi=79, v=52, bass=None); c.arp("cel", Grid(39.2, bpm=60), c.prog("Dbmaj9:1.7 Ebadd9:1.5 Fmaj9:1.8"), step=.14, lo=72, hi=96, v=50, shape="wave")

@cue("tea", 43.0)
def tea(c):
  # O Christmas Tree as a tea-room waltz, until the kettle's fate comes out
  b = 60 / 128; W = Grid(2.2 - .5 * b, bpm=128); c.arp("cel", Grid(.35, bpm=128), c.prog("F:3 C7:1"), step=.5, lo=72, hi=96, v=54); c.mel(("vn1", "fl"), W, TREE, tr=12, v=70); c.mel("cel", W, TREE, tr=24, v=50)
  WB = Grid(2.2, bpm=128); c.oom(WB, c.prog(TREEC), meter=3, v=66); c.pad(WB, c.prog(TREEC), v=40, bass=None); c.mel(("cl", "vn2"), Grid(2.2 + 11.5 * b, bpm=128), TREEB, tr=0, v=66); c.oom(WB, c.prog(TREEBC, at=12), meter=3, v=64); c.pad(WB, c.prog(TREEBC, at=12), v=40, bass=None)
  for t, n in ((10.4, "F5"), (11.0, "A5"), (11.5, "C6")): c.note("xyl", t, n, .2, 82); c.note("glock", t, n, .4, 60)
  c.mel("ob", WB, "r:.5 C5:.5 F5:1 r:1 A5:.5 G5 F5:1 r:1", at=24.4, v=64); c.oom(WB, c.prog("F:3 C7:3", at=24), meter=3, v=56)
  # Vito went pale
  c.note("bn", 16.45, "B2", .5, 84); c.note("bn", 17.0, "Bb2", 1.3, 84); [c.note(i, 16.5, n, 1.9, 58) for i, n in (("vn1t", "F5"), ("vn2t", "D5"), ("vat", "B4"), ("vct", "Ab3"))]; c.swell(("vn1t", "vn2t", "vat", "vct"), (0, .8), (16.4, .9), (18.4, .25), (18.6, .8))
  # he set it out to dry: an innocent little tune, then the tuba comes over
  I = Grid(18.75, bpm=132); c.mel("whist", I, "F5:.5 G5 A5:1 C6:.5 A5 G5:1", v=70); c.oom(I, c.prog("F:3 C7:2"), v=58, every=2); T = Grid(21.2, bpm=120); c.mel("tuba", T, "C2:.5' F2:.75' F2:.25' F2:1.2 r:.3", v=104); c.mel("cbp", T, "C2:.5 F2:.75 F2:.25 F2:1.2", v=80)
  # the longest minute: a trickle and a ticking clock
  W2 = Grid(22.85, bpm=150); c.arp("harp", W2, c.prog("F:8"), step=.25, lo=72, hi=96, v=42, shape="down", art=2); c.mel("cel", W2, "A6:.25 F6 C6 A5 " * 7, v=36); c.mel("mute", Grid(23.75, bpm=100), "A4:.5 F4:.9", v=62)
  K = Grid(25.6, bpm=120); c.drum(K, ["x...x...x...x..."], [76], reps=1, kit="ork", v=70); c.drum(K, ["..x...x...x....."], [77], reps=1, kit="ork", v=64); c.mel("pizz", K, "F3:.5 A3 C4 A3 Bb3 D4 F4 D4 C4 E4 G4 E4", v=66); c.mel("cl", K, "r:1 F4:.5' A4' r:1 Bb4:.5' D5' r:1 C5:.5' Bb4'", v=58)
  # so I threw it away
  E = Grid(29.0, bpm=126); c.mel(("cl", "pizz"), E, "C5:.5' A4' F4' A4' G4:1 C4", v=66); c.note("cbp", 29.0, "F2", .3, 80); c.note("cbp", 29.95, "C2", .3, 80); c.note("pizz", 31.05, "Gb5", .2, 60)
  # I will NOT microwave tea: the opera
  c.hit(32.35, "Bbm", 108, .3, crash=True); c.hit(32.75, "Bbm", 96, .2); M = Grid(32.4, bpm=120); c.pad(M, c.prog("Bbm:2 Gb:1.4"), parts=("vn1t", "vn2t", "vat", "vct"), hi=82, v=78); c.mel(("vn1", "vc"), M, "Bb4:.5 Db5 F5:1 Gb5:.5 F5 Db5:.9", v=88); c.roll(33.9, 34.85, "F2", 40, 100); c.hit(34.9, "F7", 110, .5, crash=True); c.hit(35.3, "Bbm", 112, .16); c.hit(35.6, "Bbm", 118, .7)
  # Commander, hero of the hour; and the deflation
  H = Grid(37.45, bpm=118); c.mel(("tpt", "hn"), H, "C4:.5 F4:.75 F4:.25 F4:1 G4:.5 A4:.75 A4:.25 A4:.9", v=92); c.pad(H, c.prog("F:2.4 F:2"), parts=("vn1", "vn2", "va", "vc"), hi=84, v=84, bass="cb"); c.pad(H, c.prog("F:2.4 F:2"), parts=("tbn", "tbn", "tbn"), lo=45, hi=62, v=70, bass=None); c.roll(37.45, 39.3, "F2", 60, 90); c.note("ork", 37.45, 57, 2, 80); c.gliss("harp", 37.2, 37.6, "F3", "F6", key=5)
  D = Grid(39.75, bpm=92); c.mel("bn", D, "F3:.5 E3 Eb3 D3 Db3:1.8", v=80, art=1.0); c.mel("tuba", D, "F2:.5 E2 Eb2 D2 Db2:.8 C2:.5'", v=74); c.note("tuba", 42.35, "F1", .3, 88); c.note("cbp", 42.35, "F1", .4, 104); c.note("pizz", 42.35, "A3", .3, 80)

@cue("soup", 36.7)
def soup(c):
  # In the Hall of the Mountain King: the pot is too small and everything speeds up
  G = Grid(.35, bpm=128); c.mel(("cbp", "bn"), G, KING1, tr=-12, v=74, art=.6); c.mel("vcp", G, KING1, v=60, art=.6); c.mel("cbp", G, bar("B1:1 F#2", 8), v=60); c.drum(G, ["x...x..."], [36], reps=8, kit="ork", v=34)
  c.mel(("vcp", "cl"), G, KING1.split("| B3")[0], at=16, tr=7, v=74, art=.6); c.mel("vap", G, bar("r:.5 F#3+A3:.5", 8), at=16, v=56); c.mel("cbp", G, bar("F#1:1 C#2", 4), at=16, v=72); c.roll(9.8, 11.6, "F#2", 20, 70)
  c.note("vn1p", 11.65, "F#5", .3, 96); c.note("va", 11.65, "C5", .16, 90); [c.note(i, 11.75, n, 1.3, 56) for i, n in (("vn1t", "G5"), ("vn2t", "C#5"), ("vat", "A#4"))]; c.note("cbp", 13.2, "F#1", .4, 110); c.note("bn", 13.25, "F#2", .3, 96); c.note("cbp", 13.7, "B1", .3, 90)
  c.hit(14.65, "F#7", 92, .22); c.pad(Grid(14.7, bpm=60), c.prog("F#7:1.5"), parts=("vn1t", "vn2t", "vat", "vct"), hi=80, v=66); c.mel("cl", Grid(16.0, bpm=140), "B3:.5' C#4' D4'", v=60)
  A = Grid(17.3, 25.9, 32, r=1.55);
  c.mel(("vn2", "va"), A, KING1, v=84, art=.7); c.mel(("vc", "bn"), A, KING1, tr=-12, v=84, art=.7); c.mel(("vn1", "picc", "vn2"), A, KING1, at=16, tr=12, v=100, art=.75); c.mel(("tpt", "va"), A, KING1, at=16, v=94, art=.7); c.mel(("cb", "tuba"), A, bar("B1:1 F#2", 16), v=92, art=.5); c.mel(("hn", "tbn"), A, bar("r:.5 D4+F#4:.5'", 32), v=82)
  c.drum(A, ["x...x...", "..x...x."], [36, 38], reps=8, kit="ork", v=70); c.drum(A, ["X......."], [57], reps=8, at=16, kit="ork", v=66); c.swell(("vn2", "va", "vc", "bn", "hn", "tbn", "cb", "tuba"), (0, 1), (17.2, .55), (21.5, .8), (24, 1))
  # WHY, VITO? WHY?
  for t, ch, d in ((26.0, "Bm", 1.1), (27.25, "Em/G", 1.0)): c.hit(t, ch, 116, d, crash=True); c.pad(Grid(t, bpm=60), c.prog(ch + ":1.6"), parts=("choir", "choir", "choir", "vn1t"), lo=59, hi=83, v=88)
  c.mel(("bn", "pizz"), Grid(29.0, bpm=116), "F#3:.5' B3' D4' B3' F#3:1' r:.5 A#3:.5' C#4' A#3' F#3:1'", v=68); c.mel("cbp", Grid(29.0, bpm=116), "B1:1 F#1 B1 r:.5 F#1:1 C#2 F#1", v=70)
  X = Grid(32.3, bpm=170); c.mel(("xyl", "vn1p"), X, "B5:.25 A5 G5 F#5 E5 D5 C#5 B4 A4 G4 F#4 E4 D4 C#4 B3:.5", v=78); c.note("timp", 33.1, "B2", .5, 80); c.mel("cello", Grid(33.7, bpm=80), "D4:.7 C#4:.5 B3:1.1", v=56, art=1.0); c.note("cbp", 35.7, "F#1", .3, 82); c.note("cbp", 36.15, "B1", .5, 92); c.note("pizz", 36.15, "D4", .4, 74); c.note("pizz", 36.15, "F#4", .4, 74)

@cue("violin", 31.1, lufs=-18)
def violin(c):
  # What Child Is This: the sad song, first on a cello lying on the floor with her, then the tiny violin
  b = .72; G = Grid(2.45, bpm=60 / b); L = "A3:1 | C4:2 D4:1 | E4:1.5 F4:.5 E4:1 | D4:2 B3:1 | G3:1.5 A3:.5 B3:1 | C4:2 A3:1 | A3:1.5 G#3:.5 A3:1 | B3:2 G#3:1 | E3:2"
  c.pad(Grid(.2, bpm=60), c.prog("Am:2.9"), v=50, art=1.0); c.mel("cello", G, L, v=80, art=1.02, shape=8); c.pad(G, c.prog("Am:3 C:3 G:3 Em:3 Am:3 F:3 E:3 E7:2.4", at=1), parts=("vn1s", "vn2s", "vas", "vcs"), hi=76, v=52); c.mel("harp", G, "A3:.5 E4 A4 C5 E5 r C4 G4 C5 E5 G5 r G3 D4 G4 B4 D5 r E3 B3 E4 G4 B4 r A3 E4 A4 C5 E5 r F3 C4 F4 A4 C5 r E3 B3 E4 G#4 B4 r", at=1, v=44)
  c.roll(12.3, 13.3, "A2", 16, 74); c.roll(13.3, 14.6, "A2", 70, 14); c.note("ork", 12.75, 59, 3, 50); c.mel("eh", G, "r:3 G4:1.5 F4:.5 E4:1 D4:2 r:1", at=13, v=54, art=1.02)
  c.swell(("vn1s", "vn2s", "vas", "vcs", "cbs"), (0, .2), (2.4, .6), (9.5, .8), (12.7, 1), (16, .7), (20.4, .35), (21.2, .3), (24, .5), (28, .7), (30, .4), (31, .1))
  V = Grid(21.5, bpm=60 / .62); c.mel(("solo", "violin"), V, "G5:3 G5:1.5 F#5:.5 E5:1 D5:2 B4:1 A4:1.5 G#4:.5 B4:1 A4:2.6", v=92, art=1.12); c.swell("violin", (0, .6), (21.5, .35), (22.6, .7), (23.6, .6), (25, .75), (27, .6), (29.3, .7), (30.9, .2)); c.bend("solo", (0, 0), (21.45, -2), (21.8, -.1), (22, 0), (23.2, 0), (23.3, -.8), (23.5, 0), (27.0, 0), (27.05, -.9), (27.35, 0), (29.0, 0), (29.1, -1), (29.4, 0)); c.swell("solo", (0, .7), (21.5, .5), (22.6, 1), (23.6, .8), (25, 1), (27, .8), (29.3, .95), (30.9, .25)); c.pad(V, c.prog("C:3 C:3 G:3 E7:3 Am:2.6"), v=50, bass="cbs"); c.mel("cello", V, "E4:3 E4:3 D4:3 D4:1.5 E4:1.5 C4:2.6", v=52, art=1.0)

@cue("secret", 30.3)
def secret(c):
  # Jolly Old Saint Nicholas: "don't you tell a single soul"
  c.mel("mbox", Grid(.5, bpm=66), "B4:1 G4 D5:1.4", v=48); c.pad(Grid(.3, bpm=60), c.prog("G:3.6"), v=36, bass=None); c.note("xyl", 4.1, "G5", .1, 90); c.note("vn1p", 4.1, "G5", .2, 104); c.note("vn2p", 4.1, "B4", .2, 96); c.note("pizz", 4.42, "D6", .2, 80)
  c.mel("vap", Grid(5.9, bpm=150), "D4:.5 E4 F#4 G4", v=60); c.pad(Grid(5.9, bpm=60), c.prog("D7:1.6"), parts=("vn1t", "vn2t", "vat"), lo=60, hi=84, v=60, bass=None); c.swell(("vn1t", "vn2t", "vat"), (0, .3), (5.9, .3), (7.4, 1), (8, .8)); c.gliss("harp", 7.0, 7.5, "D4", "G6", key=7, v=70); c.note("bells", 7.5, "G5", 2, 74); c.note("glock", 7.5, "G6", 1, 96); c.note("cel", 7.5, "B6", 1, 90); [c.note(i, 7.52, n, 1.0, 82) for i, n in (("vn1", "D6"), ("vn2", "B5"), ("va", "G5"), ("hn", "G4"), ("vc", "D4"))]
  A = Grid(8.75, bpm=224); c.mel(("fl", "vn1"), A, NICK.split("| E4")[0], tr=12, v=82, art=.7); c.mel("glock", A, NICK.split("| E4")[0], tr=12, v=50); c.oom(A, c.prog("G:4 D:4 Em:4 Bm:4"), v=76); c.drum(A, ["x...o..."], [83], reps=8, kit="ork", v=46)
  # he whispers it low
  B = Grid(13.15, bpm=126); c.mel(("vcp", "bn"), B, "E3:1 E3 E3 E3 D3 D3 G3:2 A3:1 G3 A3 B3 A3:2", v=62, art=.5); c.mel("cbp", B, "C2:2 G2 G2 D2 A2 E2 D2", v=60); c.drum(B, ["o...o..."], [76], reps=6, kit="ork", v=52); c.mel("cl", B, "r:7 D4:.5' G4' r:4 F#4:.5' A4'", v=48)
  # top secret
  c.hit(18.1, "G7", 70, .12, brass=False, timp=True); T = Grid(18.6, bpm=126); c.mel("bn", T, "D3:.5' Eb3' D3' Eb3' D3' r D3'", v=70); c.mel("vap", T, "r:.5 Ab3+B3' r Ab3+B3' r r Ab3+B3'", v=60); c.gliss("harp", 21.75, 22.15, "G6", "G4", key=7, v=48)
  D = Grid(22.4, bpm=132); c.mel("cel", D, "E5:1 E5 E5 E5 D5 D5 G5:2", v=70); c.mel("vn1p", D, "E5:1 E5 E5 E5 D5 D5 G5:2", v=60); c.pad(D, c.prog("C:4 G:3.6"), v=48); c.arp("harp", D, c.prog("C:4 G:3.6"), step=.5, lo=55, hi=79, v=46)
  E = Grid(26.05, bpm=150); c.mel(("fl", "vn1p"), E, "A5:1' G5' A5' B5' G5:1'", v=78); c.oom(E, c.prog("D7:4 G:1"), v=70); c.note("pizz", 28.6, "D4", .2, 78); c.note("cbp", 28.6, "D2", .2, 84); c.note("pizz", 28.95, "G4", .3, 88); c.note("cbp", 28.95, "G1", .5, 96); c.note("glock", 28.95, "G6", .5, 60)

@cue("clock", 28.6)
def clock(c):
  # a cosy jazz trio by the fire, until he sees the date
  G = Grid(.35, bpm=100); sw = .16; P = c.prog("G6:4 C9:2 D7:2 Em7:1 A7:1 Am7:1 D7:1 G6:4 G6:2 C9:2 Am7:.8"); c.mel("vib", G, WENC, tr=12, v=62, swing=sw, art=1.1); c.walk("bass", G, P[:8], v=74); c.mel("bass", G, "G2:1 E2 C2 D2 A2:.8", at=16, v=74)
  prev = None
  for b, l, pcs, r in P:
    w = c.voice(pcs, 55, 70, 3, prev); prev = w
    for x in ([b + .5 + sw, b + 2] if l == 4 else [b + (.5 + sw if int(b) % 2 else 0)]): [c.note("pno", G(x), n, .4, 50) for n in w]
  c.drum(G, ["x.xx", "o..."], [40, 51], reps=20, step=.5, kit="brush", v=44, swing=sw); c.mel("pno", G, "D6:.5 E6 G6:2", at=17, v=52, swing=sw)
  c.hit(13.9, "Em", 118, .28, crash=True); c.hit(14.4, "Bbm/E", 124, .7, crash=True); [c.note(i, 14.5, n, 3.7, 62) for i, n in (("vn1t", "E6"), ("vn2t", "Bb5"), ("vat", "G4"), ("vct", "E3"))]; c.swell(("vn1t", "vn2t", "vat", "vct"), (0, 1), (14.5, 1), (15.8, .35), (17.2, .3), (18.4, .8)); c.mel("bn", Grid(16.4, bpm=84), "E3:.6 D#3:1.2", v=78); c.roll(17.5, 18.6, "E2", 20, 80)
  c.hit(18.7, "Em", 118, .5, crash=True); c.note("blk", 19.4, 72, .1, 80); c.note("blk", 19.8, 67, .1, 80)
  # God Rest Ye, with the clock ticking
  R = Grid(20.05, bpm=162); P = c.prog("Em:4 Em:2 C:1 D:1 C:2 Em:1 Am:1 B7:3", at=1); L = "E4:1 | E4 B4 B4 A4 | G4 F#4 E4 D4 | E4 F#4 G4 A4 | B4:3"
  c.mel(("vn1", "vn2"), R, L, tr=12, v=92, art=.55); c.mel(("va", "cl"), R, L, v=84, art=.55); c.oom(R, P, v=82, bass="cb", parts=("vn2p", "vap", "vcp")); c.drum(R, ["x...o..."], [76], reps=9, kit="ork", v=84); c.drum(R, ["..o...o."], [77], reps=9, kit="ork", v=70); c.mel(("hn", "tbn"), R, "B3+E4:4 B3+E4:2 C4+E4:1 D4+F#4 C4+E4:2 B3+E4:1 C4+E4 B3+D#4:3", at=1, v=74, art=.98); c.roll(24.6, 25.9, "B2", 40, 96)
  U = Grid(26.0, 27.45, 16); c.mel(("vn1", "vn2", "fl"), U, "B4:1 C5 C#5 D5 D#5 E5 F5 F#5 G5 G#5 A5 A#5 B5 C6 C#6 D6", v=94, art=.8); c.roll(26.0, 27.45, "B2", 60, 118); c.hit(27.5, "E5", 120, .22, crash=True)

@cue("chip", 40.2)
def chip(c):
  # inside the computer everything is made of square waves
  def eight(G, text, P, at=0, v=78, tr=0, drums=1, n=16):
    c.mel("sq", G, text, at=at, tr=tr, v=v, art=.8)
    for b, l, pcs, r in P:
      k = 0
      while k < l - 1e-6: c.note("tri", G(b + k), 36 + (r - 36) % 12 + (12 if k % 1 else 0), (G(b + .5) - G(b)) * .8, 96); k += .5
      t = sorted(x for x in range(60, 84) if x % 12 in pcs)[:4]; m = 0
      while m * .25 < l - 1e-6: c.note("sq2", G(b + m * .25), t[m % len(t)], (G(b + .25) - G(b)) * .7, 50); m += 1
    if drums: c.drum(G, ["x...x...", "..x...x.", "xoxoxoxo"], [36, 38, 42], at=at, reps=n // 2, kit="chipkit", v=66)
  A = Grid(.6, bpm=150); eight(A, DASH.split("| E4:1 C5")[0], c.prog("G:8 G:4 C:4"), tr=12)
  # three calls, three noes
  for k, t in enumerate((7.05, 9.85, 12.55)):
    B = Grid(t, bpm=150); r = ("G", "Ab", "A")[k]; c.mel("tri", B, f"{r}2:.5' r {r}2' r {r}2' r", v=88); c.mel("sq2", B, "D5:.5' r D5' r D5' r", tr=k, v=50); c.mel("sq", B, "B4:.25' D5' G5:.5'", at=1.0, tr=k, v=54); c.mel("tri", Grid(t + 2.05 + (.0 if k else .15), bpm=150), f"{r}2:.4 r:.1", v=80)
  D = Grid(15.35, bpm=150); c.mel("tri", D, "Bb2:.5' r Bb2' r", v=88); c.mel("sq2", D, "Eb5:.5' r Eb5' r", v=50); Y = Grid(16.65, bpm=150); c.mel("sq", Y, "G4:.25 B4 D5 G5 B5 D6 G6:1.4", v=84, art=.9); c.mel("tri", Y, "G2:.5 D3 G3 D3 G2:1", v=96)
  # searching, bargaining
  S = Grid(18.3, 23.4, 24, r=1.2)
  for i, (r, q) in enumerate((("E", "m"), ("F", "m"), ("F#", "m"), ("G", "m"), ("G#", "dim7"), ("A", "7"))):
    pcs, root = chord(r + q); w = sorted(x for x in range(64, 90) if x % 12 in pcs)
    for m in range(16): c.note("sq", S(i * 4 + m * .25), w[(m * 3) % len(w)], .05, 62 + 3 * i); c.note("sq2", S(i * 4 + m * .25 + .12), w[(m * 3 + 2) % len(w)], .05, 48)
    for m in range(8): c.note("tri", S(i * 4 + m * .5), 36 + (root - 36) % 12, .07, 92)
  for t in (20.1, 20.7, 21.3): c.note("chipkit", t, 38, .2, 110); c.note("chipkit", t, 36, .2, 110)
  c.roll(22.4, 23.45, 40, 50, 112, ins="chipkit", rate=18)
  # bought! joy to the world, with the real brass crashing in
  J = Grid(23.9, bpm=300); eight(J, JOY.split("A4:1 | B4:3")[0].replace("D4:3", "D4:4"), c.prog("D:4 D:3 G:1 D:2 A7:2 D:4"), tr=12, v=88, n=16); c.mel(("tpt", "vn1"), J, JOY.split("A4:1 | B4:3")[0].replace("D4:3", "D4:4"), v=96); c.pad(J, c.prog("D:4 D:3 G:1 D:2 A7:2 D:4"), parts=("hn", "tbn", "tbn"), lo=48, hi=67, v=80, bass="tuba", blo=34); c.note("ork", 23.9, 57, 2, 88); c.roll(23.9, 24.6, "D3", 90, 60); c.gliss("harp", 23.4, 23.9, "D4", "D7", key=2)
  E = Grid(27.15, bpm=150); eight(E, "D5:.5 r B4 G4 D5:1 E5:.5 D5 B4 r G4 r", c.prog("G:4 G:2 "), tr=0, v=58, drums=0); c.mel("sq", Grid(29.95, bpm=150), "G5:.25 A5 B5 C6 D6:.5' D6' ", v=66); c.note("cel", 30.5, "D7", 1, 80)
  # so sure he got it right; something is rumbling
  F = Grid(31.4, bpm=150); eight(F, "B4:1 B4 B4:2 B4:1 B4 B4:2 B4:1 D5 G4:1.5 A4:.5 B4:2.2", c.prog("G:12 G:2"), tr=12, v=70, n=12); c.mel("glock", F, "B5:1 B5 B5:2 B5:1 B5 B5:2 B5:1 D6 G5:1.5 A5:.5 B5:2", v=50)
  c.roll(35.5, 40.1, "E2", 8, 112); [c.note(i, 35.7, n, 4.4, 84) for i, n in (("cbt", "E2"), ("vct", "E3"), ("vat", "Bb3"))]; c.swell(("cbt", "vct", "vat"), (0, .05), (35.7, .08), (38, .4), (40, 1)); c.mel(("tuba", "bn"), Grid(37.4, bpm=76), "E2:1 F2 F#2 G2:.6", v=84, art=.9)

@cue("panic", 50.3)
def panic(c):
  c.drum(Grid(.1, bpm=132), ["x...x...x...x..."], [76], kit="ork", v=60); [c.note(i, .1, n, 1.9, 70) for i, n in (("vn1t", "F6"), ("vn2t", "E6"))]; c.swell(("vn1t", "vn2t"), (0, .2), (2.0, 1))
  c.hit(2.12, "Em", 126, .5, crash=True); c.hit(2.6, "Bbm", 118, .3); c.hit(3.0, "Em", 122, 1.4, crash=True); c.roll(2.2, 5.0, "E2", 112, 40)
  M = Grid(5.6, bpm=150); c.mel(("cb", "vc", "bn", "tuba"), M, "E2:.5 E2 F2 E2 Bb2 E2 F2 E2 E2:.5 E2 F2 E2", v=92, art=.6); c.roll(7.4, 9.4, "E2", 60, 118); c.pad(Grid(7.6, bpm=60), c.prog("E7:1.0 Bb7:.8"), parts=("tbn", "tbn", "hn"), lo=46, hi=64, v=92, bass="tuba")
  U = Grid(10.15, 10.78, 14); c.mel(("vn1", "fl", "cl"), U, "E5:1 F5 F#5 G5 G#5 A5 A#5 B5 C6 C#6 D6 D#6 E6 F6", v=96); c.hit(10.82, "Bb7", 118, .35, crash=True); c.gliss("glock", 11.05, 12.2, "E7", "E5", scale=(0, 2, 4, 6, 8, 10), v=60)
  c.mel("cl", Grid(12.85, bpm=108), "G4:.5' G4' F#4:.25' G4' A4:.5' G4:1", v=66); c.mel("pizz", Grid(12.85, bpm=108), "E3:1 B2 E3 r", v=60)
  # five days too late: hammer blows
  F = Grid(15.5, bpm=132); c.hit(15.5, "Em", 104, .2); L = "E4:1 | E4 B4 B4 A4 | G4 F#4 E4 D#4"; c.mel(("tpt", "vn1"), F, L, at=1, v=92, art=.7); c.mel(("tbn", "va", "vc"), F, L, at=1, tr=-12, v=92, art=.7); c.oom(F, c.prog("Em:8", at=2), v=88, bass="cb", parts=("hn", "vn2", "va"), art=.4); c.drum(F, ["X...x..."], [36], at=1, reps=5, kit="ork", v=80); c.hit(20.1, "B7", 116, .5, crash=True)
  # he blinks. oh.
  c.note("xyl", 21.8, "E6", .1, 86); c.note("xyl", 22.3, "D#6", .1, 80); c.note("pizz", 21.8, "E5", .1, 80); c.note("pizz", 22.3, "D#5", .1, 76)
  O = Grid(23.2, bpm=66); c.mel("cl", O, "B4:.5 A4:.5 G4:2 r:.5 B4:.5 A4 G4 F#4:1.2", v=62, art=1.0); c.pad(O, c.prog("Em:3 Am6:2 B7:.8"), v=48); c.swell(("vn2s", "vas", "vcs", "cbs"), (0, .4), (23, .5), (26, .8), (28.3, .4), (30, .4), (33, .6))
  Q = Grid(28.3, bpm=120); c.mel(("mar", "sq2"), Q, "E5:.25 G5 B4 E5 F#5 A4 " * 6, v=46); c.pad(Grid(28.6, bpm=60), c.prog("Em9:4.6"), v=40)
  # pacing up and down
  W = Grid(33.6, bpm=112); c.mel("cbp", W, "E2:1 B2 G2 B2 C3 A2 B2 B1 E2 r", v=84); c.mel("bn", W, "E3:.5' G3' F#3' E3' B3:1 G3' E3:.5' G3' F#3' A3' F#3:1 D#3' E3:1'", v=74); c.drum(W, ["x..."], [76], reps=9, kit="ork", v=54); c.mel("vap", W, "r:.5 G3+B3:.5' " * 4 + "r:.5 A3+E4:.5' r A3+E4' r A3+D#4' r A3+D#4'", v=52)
  # the light bulb
  c.pad(Grid(38.9, bpm=60), c.prog("B7:1.05"), parts=("vn1t", "vn2t", "vat"), lo=62, hi=86, v=70, bass=None); c.swell(("vn1t", "vn2t", "vat"), (2.2, 1), (38.9, .25), (39.9, 1)); c.gliss("harp", 39.5, 40.0, "B3", "G6", key=7, v=74); c.note("bells", 40.0, "G5", 2, 78); c.note("glock", 40.0, "G6", 1, 96); c.note("cel", 40.0, "B6", 1, 90)
  H = Grid(40.0, bpm=60); c.pad(H, c.prog("G:1.3 Eb:1.2 F:1.2"), parts=("vn1", "vn2", "va", "vc"), hi=86, v=80, bass="cb"); c.pad(H, c.prog("G:1.3 Eb:1.2 F:1.2"), parts=("hn", "hn"), lo=55, hi=70, v=80, bass=None); c.mel(("vn1", "hn"), Grid(40.0, bpm=100), "D5:2 Eb5:.5 F5 G5:1 A5:2", v=92); c.mel("pizz", Grid(43.85, bpm=132), "G3:.5' r B3' r D4' r F#4:.5' r", v=78); c.mel("bn", Grid(43.85, bpm=132), "G2:.5' r B2' r D3' r F#3:.5' r", v=70)
  # off he gallops
  T = Grid(46.35, bpm=166); L = "B4:.5 B4 | " + TELL; c.mel(("vn1", "tpt"), T, TELL, at=1, tr=3, v=96, art=.7); c.mel(("vn2", "va"), T, TELL, at=1, tr=-9, v=88, art=.7); c.oom(T, c.prog("E:2 E:1 B7:1 E:2 E:1 B7:.8", tr=3, at=1), v=92, bass="cb", parts=("hn", "tbn", "vap"), art=.4); c.drum(T, ["x.xxx.xx"], [38], at=1, reps=4, kit="ork", v=58); c.roll(46.4, 46.8, "D3", 60, 110); c.hit(46.78, "G", 112, .14, crash=True); c.hit(49.7, "G", 120, .3, crash=True)

@cue("sneak", 26.3)
def sneak(c):
  # the Sugar Plum Fairy, on the run at an airport
  A = Grid(.3, bpm=150); c.mel("pizz", A, "E3:.5' B3+E4+G4' " * 7, v=68); c.mel("cel", A, PLUM, tr=12, v=78, art=.8); c.gliss("xyl", 3.55, 4.4, "E6", "E4", key=7, v=70)
  B = Grid(4.75, bpm=132); c.mel("vcp", B, "E3:.5' r E3' r E3' r E3' r", v=58); c.mel(("cl",), B, "r:.5 G4:.25' E4' G4:.5' F#4' D#4' E4' r", v=60); c.mel("bn", Grid(8.1, bpm=100), "Bb2:.5 A2:1.2", v=92); c.note("tuba", 8.1, "Bb1", .25, 90); c.note("tuba", 8.4, "A1", .8, 90); c.note("cel", 9.7, "E7", .4, 70)
  C = Grid(10.35, bpm=116); c.mel("cel", C, PLUM, tr=12, v=74, art=.8); c.mel("bn", C, "r:3 r:.5 E3:.25 D3 C#3:.5 r:.5 E3:.25 D3 C#3:.5 r:.5 C3:.25 B2 A2:.5", v=62); c.oom(C, c.prog(PLUMC), v=62, every=1, off=.5, parts=("vn2p", "vap"), five=False); c.gliss("xyl", 13.55, 14.1, "E4", "E6", key=7, v=70)
  D = Grid(14.4, bpm=132); c.mel(("pizz", "cbp"), D, "E3:.5' r E3' r F3' r F3' r F#3' r F#3' r G3' G3' G#3' G#3'", v=70); c.roll(15.6, 17.9, "A2", 12, 100); [c.note(i, 16.2, n, 1.75, 76) for i, n in (("vn1t", "G5"), ("vn2t", "E5"), ("vat", "C#5"), ("vct", "A3"))]; c.swell(("vn1t", "vn2t", "vat", "vct"), (0, .1), (16.2, .15), (17.8, 1)); c.gliss("harp", 17.4, 17.95, "A3", "D7", key=2)
  # and away: Hark the Herald over the clouds
  H = Grid(17.95, bpm=125); c.mel(("vn1", "vn2", "fl"), H, HARK, tr=7, v=92, art=1.0); c.mel(("hn", "vc"), H, HARK, tr=-5, v=84, art=1.0); c.pad(H, c.prog(HARKC, tr=7), parts=("va", "hn", "tbn"), lo=50, hi=72, v=72, bass="cb"); c.arp("harp", H, c.prog(HARKC, tr=7), step=.25, lo=55, hi=86, v=56, shape="wave"); c.drum(H, ["x...o..."], [83], reps=8, kit="ork", v=48); c.note("ork", 17.95, 57, 2.5, 92); c.note("timp", 17.95, "D3", 1, 110); c.note("timp", 25.6, "D3", 1, 96); c.note("glock", 25.65, "D7", 1, 70)

@cue("heist", 26.9)
def heist(c):
  # We Three Kings in dark glasses. His toes land every .443 s, and so does the beat
  b = .443; G = Grid(5.0 - 10 * b, bpm=60 / b); c.drum(G, ["x.....x.x.....x."], [36], reps=5, kit="brush", v=44); c.drum(G, ["....x.......x..."], [37], reps=5, kit="brush", v=58); c.drum(G, ["o.x.o.xxo.x.o.x."], [61], reps=5, kit="ork", v=52); c.drum(G, ["x.oox.oox.oox.oo"], [51], reps=5, kit="brush", v=30)
  R = "E2:1.5 E2:.5 G2:1 F#2 E2:1.5 E2:.5 Bb2:1 B2"; c.mel(("bass", "cbp"), G, R + " " + R + " E2:1.5 E2:.5 G2:1 F#2", v=84); c.mel("vib", G, "r:1 D5+F#5+B5:3 r:1 C#5+F#5+A#5:3", v=56); c.mel("jgtr", G, "r:7.5 E4:.5' G4' B4:1.5", v=62)
  c.mel(("mute", "vib"), Grid(5.0, bpm=60 / b), KINGS.split("| E4:3 | B4:2")[0] + " | E4:2.6", v=80, art=.9)
  # the two most important boxes in the store
  H = Grid(10.25, bpm=60); P = c.prog("E:1.35 A/E:.6 E:.8"); c.pad(H, P, parts=("vn1s", "vn2s", "vas", "vcs"), hi=88, v=84); c.pad(H, P, parts=("choir", "choir", "choir", "choir"), lo=57, hi=82, v=96, bass=None); c.gliss("harp", 10.1, 10.8, "E3", "E7", key=4, v=74); c.arp("cel", H, c.prog("E:2.6"), step=.12, lo=76, hi=100, v=48); c.note("bells", 10.25, "E5", 3, 76); c.note("ork", 10.2, 84, 2, 80)
  S = Grid(13.15, bpm=60 / b); c.mel(("bass", "cbp"), S, "E2:1.5 E2:.5 G2:1 F#2 E2:1.5 E2:.5 Bb2:.6", v=80); c.drum(S, ["o.x.o.xxo.x.o."], [61], kit="ork", v=48); c.mel("vib", S, "r:1 D5+F#5+B5:2 r:1 Eb5+G5+C6:1.4", v=54)
  # alarm
  c.hit(16.4, "Em", 118, .3, crash=True); A = Grid(16.75, bpm=188); c.mel(("vn1", "tpt"), A, KINGS, v=90, art=.7); c.mel(("va", "hn"), A, KINGS, tr=-12, v=82, art=.8); c.oom(A, c.prog(KINGSC), meter=3, v=86, bass="cb", parts=("vn2", "vap", "tbn"), art=.35); c.drum(A, ["x.o.o."], [38], reps=6, kit="ork", v=56); c.drum(A, ["x.xxx.xxx.xx"], [61], reps=6, kit="ork", v=60); c.trim.update(tpt=-1)
  U = Grid(22.45, 24.05, 13); c.mel(("vn1", "cl", "xyl"), U, "E4:1 F4 F#4 G4 G#4 A4 A#4 B4 C5 C#5 D5 D#5 E5", v=86); c.roll(22.4, 24.05, "E2", 20, 90); c.note("pizz", 24.2, "F5", .1, 90); c.note("pizz", 24.55, "F5", .1, 74); c.note("pizz", 24.9, "F5", .1, 60); c.note("cbp", 25.5, "E1", .4, 104)
  c.mel("vib", Grid(25.75, bpm=135), "E5+G5+B5+D#6:2.2", v=76); c.mel("mute", Grid(25.75, bpm=135), "E5:.33 G5 B5 D#6:1", v=70); c.note("bass", 25.75, "E2", .8, 90)

@cue("chase", 37.4)
def chase(c):
  # the can-can
  def galop(G, at, n, v=88, tr=0, only=None):
    c.mel(("vn1", "picc"), G, CANCAN, at=at, tr=tr, v=v, art=.7, stop=only); c.mel(("vn2", "cl"), G, CANCAN, at=at, tr=tr - 12, v=v - 6, art=.7, stop=only); P = c.prog(CANCANC, at=at, tr=tr); c.oom(G, [p for p in P if only is None or G(p[0]) < only - .2], v=v - 4, every=1, off=.5, bass="cb", parts=("hn", "vap", "tbn"), art=.4, five=False); c.drum(G, ["x.oox.oo"], [38], at=at, reps=n, kit="ork", v=48); c.drum(G, ["x..."], [36], at=at, reps=n * 2, kit="ork", v=64)
  A = Grid(.45, bpm=164); galop(A, 0, 7, only=6.0); c.note("ork", .45, 57, 2, 86); c.roll(5.4, 6.0, "D3", 60, 110); c.hit(6.0, "Bb7", 116, .3, crash=True); c.mel(("bn", "tuba"), Grid(6.45, bpm=132), "Bb2:.5 A2 Ab2:.8", v=78)
  # a decoy out of thin air: the workshop, faster and faster
  B = Grid(8.0, 10.42, 20, r=1.5); c.mel(("xyl", "pizz"), B, "D4:.5 F#4 A4 F#4 D4 F#4 A4 F#4 Eb4 G4 Bb4 G4 Eb4 G4 Bb4 G4 E4 G#4 B4 G#4 E4 G#4 B4 G#4 F4 A4 C5 A4 F4 A4 C5 A4 F#4 A#4 C#5 A#4 G4 B4 D5 B4", v=74, art=.6); c.drum(B, ["x..ox..o"], [76], reps=5, step=.5, kit="ork", v=70); c.drum(B, ["..x...x."], [80], reps=5, step=.5, kit="ork", v=52); c.mel("cbp", B, "D2:2 A2 Eb2 Bb2 E2 B2 F2 C3 F#2 A2", v=80); c.roll(9.6, 10.42, "A2", 30, 100)
  F = Grid(10.5, bpm=132); c.mel(("tpt", "tpt", "hn"), F, "A4+D5+F#5:.5' A4+D5+F#5:.25' A4+D5+F#5' A4+D5+F#5:1.6", v=104); c.mel(("tbn", "tuba"), F, "D3:.5' D3:.25' D3' D3:1.6", v=94, tr=0); c.note("ork", 11.2, 57, 2, 96); c.roll(11.2, 12.2, "D3", 100, 30)
  # everyone runs left, and fades into the distance
  E = Grid(13.0, bpm=164); galop(E, 0, 8, v=90, only=18.75); fade = ((12.9, 1), (15.5, 1), (18.9, .12)); c.swell(("vn1", "picc", "vn2", "cl", "cb", "hn", "tbn"), (0, 1), *fade, (19.2, .12), (19.4, 1), (37, 1))
  # and Cornbot goes right, on tiptoe
  T = Grid(19.75, bpm=150); c.mel(("vcp", "bn"), T, "D3:1' F#3' A3' D4' B3' A3' G3' F#3' E3:.5' F#3' G3:1'", v=70, tr=0); c.drum(T, ["o..."], [81], reps=9, kit="ork", v=40); c.mel("vap", T, "r:.5 F#4:.5' " * 5, v=48)
  X = Grid(24.15, bpm=150); c.mel(("cl", "bass"), X, "D3:.5' r F3' r Ab3' r B3' r", v=70); c.mel("bass", X, "D2:1 r F2 r Ab2 r", v=70); c.drum(X, ["....x.......x..."], [39], reps=2, kit="kit", v=46); c.mel("mute", Grid(26.0, bpm=150), "A4:.33 Bb4 B4 C5:.9", v=66)
  # with panache: Jolly Old Saint Nicholas struts
  S = Grid(29.55, bpm=204); sw = .16; L = "B4:1' B4' B4' B4' A4' A4' A4:2 G4:1' G4' G4' G4' B4:2.4"; P = c.prog("G6:4 D9:4 Em7:4 D9:2 G6:2"); c.mel(("mute", "vib"), S, L, v=88, swing=sw); c.walk("bass", S, P, v=92); c.drum(S, ["x..x", "..x."], [51, 39], reps=8, step=.5, kit="jazz", v=52, swing=sw); c.drum(S, ["x..."], [42], at=1, reps=8, step=.5, kit="jazz", v=30)
  for x, ch in ((3.5, "G6"), (7.5, "D9"), (11.5, "Em7"), (14, "G6")): pcs, r = chord(ch); [c.note("brass", S(x + (sw if x % 1 else 0)), n, .14, 92) for n in c.voice(pcs, 58, 76, 3)]
  Z = Grid(34.35, bpm=60); c.pad(Z, c.prog("G6:1.2 Cmaj9:1.0 G6:1.2"), parts=("vn1s", "vn2s", "vas"), hi=84, v=60); c.arp("vib", Z, c.prog("Gmaj9:2.2"), step=.16, lo=67, hi=91, v=50); c.note("ork", 34.3, 59, 2, 50); c.note("glock", 36.7, "G6", .8, 60); c.note("cbp", 36.7, "G1", .5, 80)

@cue("wrap", 37.3)
def wrap(c):
  # home again: We Wish You, with great care, and then with far too much tape
  A = Grid(.45, bpm=176); c.mel("bn", A, "C3:1' E3:.5' F3' G3:1' C3' E3:.5' F3' G3:1'", v=70); c.oom(A, c.prog("C:4 G7:3"), v=60); c.note("cbp", 2.95, "C2", .4, 104); c.mel("pizz", Grid(3.55, bpm=150), "E4:.5' G4' C5' r E5'", v=66)
  B = Grid(5.0 - .38, bpm=60 / .38); L = " ".join(WISH.split("|")[:5]); c.mel("mbox", B, L, tr=17, v=72); c.mel("cel", B, L, tr=17, v=44); c.pad(B, c.prog("G:3 C:3 A7:3 D:3", at=1, tr=5), v=46, bass=None); c.mel("pizz", B, "G2:3 C3 A2 D3", at=1, tr=5, v=56)
  # tape
  T = Grid(9.85, 11.65, 14, r=1.3); run = "G5:.25 F#5 F5 E5 F5 E5 Eb5 D5 Eb5 D5 Db5 C5 Db5 C5 B4 Bb4 B4 C5 Db5 D5 Eb5 D5 Db5 C5 Db5 D5 Eb5 E5 F5 F#5 G5 Ab5 A5 Ab5 G5 F#5 G5 Ab5 A5 Bb5 B5 Bb5 A5 Ab5 A5 Bb5 B5 C6 Db6 C6 B5 C6 Db6 D6 Eb6 E6"; c.mel(("vn1", "vn2", "fl"), T, run, v=80, art=.8); c.mel("vap", T, "C4+E4:1' " * 14, v=66); c.mel("cbp", T, "C2:1 G2 " * 7, v=78)
  for t, n in ((11.62, "G5"), (12.2, "C6"), (12.26, "E6"), (12.6, "G6")): c.note("xyl", t, n, .1, 86); c.note("pizz", t, midi(n) - 12, .2, 86)
  # tucked under the tree, side by side
  W = Grid(15.0 - .6, bpm=100); c.mel(("vn1s", "cello"), W, AWAY.split("| C4 D4")[0], tr=0, v=70, art=1.03); c.mel("cel", W, AWAY.split("| C4 D4")[0], tr=12, v=52); c.pad(W, c.prog("F:3 F:3 Bb:3 F:3 C7:2.4", at=1), parts=("vn2s", "vas", "vcs"), v=56); c.arp("harp", W, c.prog("F:3 F:3 Bb:3 F:3", at=1), step=.5, lo=53, hi=79, v=46); c.gliss("harp", 23.3, 23.95, "C4", "C7", key=5, v=54)
  c.pad(Grid(24.0, bpm=60), c.prog("F6:1.6"), v=44); c.gliss("pizz", 25.75, 26.25, "C5", "C3", key=5, v=62); c.note("tuba", 26.35, "F1", .3, 92); c.note("cbp", 26.35, "F1", .5, 108); c.note("bn", 26.35, "F2", .25, 80)
  N = Grid(30.15, bpm=110); c.mel(("pizz", "bn"), N, "C3:.5' A2:.25' F2:.5'", v=78)
  # Brahms' lullaby
  U = Grid(31.5, bpm=132); c.mel("mbox", U, "A4:.5 A4 | C5:2 A4:.5 A4 | C5:2 A4:.5 C5 | F5:1 E5 D5 | C5:2.4", tr=12, v=62); c.pad(U, c.prog("F:3 F:3 Bb:3 F:2.4", at=1), v=40)

@cue("eve", 30.8)
def eve(c):
  # O Come All Ye Faithful: everybody is here
  G = Grid(.3 - .42, bpm=60 / .42); L = FAITH.split("| F#4:2 E4:1.5")[0]; c.mel(("vn1s", "hn"), G, "r:1 " + L[7:], v=78, art=1.02); c.mel("vn1", G, L, at=0, tr=12, v=54, art=1.0); P = c.prog("G:4 D:4 G:2 D/F#:1 Am:1 G:2 D:1 G:1 Em:2 D:1 A7:1 D:1 G:1 D:1 G:1", at=1); c.pad(G, P, parts=("vn2s", "vas", "vcs"), v=66); c.arp("harp", G, P, step=.5, lo=55, hi=79, v=44); c.drum(G, ["x.......o......."], [83], reps=5, kit="ork", v=40)
  c.roll(10.7, 11.3, "D3", 24, 70); c.hit(11.35, "D", 80, .2, timp=True); F = Grid(11.6, bpm=126); c.mel(("tpt", "hn"), F, "D4+F#4:.25' D4+F#4' G4+B4:1.5", v=86); c.note("glock", 11.85, "G6", 1, 76); c.note("cb", 11.85, "G2", .8, 80)
  # a tired hero at the door
  D = Grid(13.55, bpm=108); c.mel("bn", D, "B2:1' B2' B2:1.6 r:.4 B2:1' B2' B2:1.6 r:.4 B2:1' D3' G2:1.5 A2:.5 B2:1.4", v=64); c.oom(D, c.prog("G:12 G:1"), v=50); c.drum(D, ["x...o..."], [83], reps=7, kit="ork", v=42); c.mel("cl", D, "r:2 D4:.5' G4' r:3 D4:.5' G4' r:3 D4:.5' E4'", v=46)
  # shh. what could they be?
  T = Grid(21.6, bpm=60); [c.note(i, 21.6, n, 9.6, 58) for i, n in (("vn2t", "A4"), ("vat", "F#4"), ("vct", "D3"))]; c.note("vn1t", 23.6, "C5", 3.7, 58); c.note("vn1t", 27.2, "D5", 4.0, 62); c.swell(("vn1t", "vn2t", "vat", "vct"), (0, .3), (21.6, .2), (26.8, .5), (30.6, .95), (31.4, .3)); K = Grid(23.2, bpm=120); c.mel("cel", K, "D5:.5 F#5 A5 C6 A5 F#5 " * 5, v=46); c.mel("pizz", K, "D3:1' r " * 7, v=56); c.roll(29.6, 30.7, "D3", 10, 60)

@cue("unwrap", 24.0, loop=(8.0, 16.0))
def unwrap(c):
  # goes round until the ribbon is pulled
  G = Grid(0, bpm=120); c.mel("pizz", G, "D3:1' A3' C4' A3' D3' A3' D4' A3' " * 6, v=58); c.mel("cel", G, "D5:.5 F#5 A5 C6 A5 F#5 D5 F#5 D5 G5 B5 D6 B5 G5 D5 G5 " * 6, v=48); c.drum(G, ["x...o.o."], [81], reps=24, kit="ork", v=34)
  for k in range(6): t = k * 4.0; [c.note(i, t, n, 2.1, 50) for i, n in (("vn1t", "C5"), ("vn2t", "A4"), ("vat", "F#4"), ("vct", "D3"))]; [c.note(i, t + 2, n, 2.1, 50) for i, n in (("vn1t", "D5"), ("vn2t", "B4"), ("vat", "G4"), ("vct", "D3"))]

@cue("family", 48.4)
def family(c):
  t = lambda x: x - 43.98 # scene time
  A = Grid(.1, bpm=60); P = c.prog("F:.95 G7:.95 C:1.8"); c.pad(A, P, parts=("vn1s", "vn2s", "vas", "vcs"), hi=86, v=80); c.pad(A, P, parts=("hn", "hn"), lo=55, hi=69, v=66, bass=None); c.gliss("harp", .0, .9, "F3", "F6", key=5, v=60); c.arp("cel", A, P, step=.24, lo=72, hi=93, v=46); c.mel("solo", A, "A5:.95 G5:.5 F5:.45 E5:1.7", v=70, art=1.05); c.roll(3.0, 3.9, "G2", 20, 96)
  # Vito cheers, Commander jumps
  W = Grid(3.92 - .25, bpm=240); L = WISH; c.mel(("vn1", "tpt", "fl"), W, L, tr=5, v=92, art=.85); c.mel(("hn", "vn2"), W, L, tr=-7, v=80, art=.85); PW = c.prog(WISHC, at=1, tr=5); c.oom(W, PW[:-1] + [(PW[-1][0], 2.0, *PW[-1][2:])], meter=3, v=84, bass="cb", parts=("va", "vap", "tbn"), art=.5); [c.note("tuba", W(1 + 3 * k), n, .3, 82) for k, n in enumerate(("C2", "F2", "D2", "G2", "C2", "A1", "F2", "C2"))]; c.drum(W, ["x...o.o....."], [83], at=1, reps=8, kit="ork", v=58); c.note("ork", 3.92, 57, 2, 96); c.note("ork", 9.2, 57, 2, 70); c.note("timp", 9.2, "C3", .5, 96)
  # everyone, one by one
  D = Grid(10.1, bpm=60 / .3625); K = DECK + " " + DECKD; c.mel(("fl", "cl"), D, K, tr=12, v=76, art=.85); c.mel("vn1", D, K, at=0, tr=12, v=66, art=.85); PD = c.prog(DECKC + " " + DECKDC); c.oom(D, PD, v=74, parts=("vn2p", "vap", "vap")); c.pad(D, PD, v=46, bass=None); c.drum(D, ["x...o..."], [83], reps=16, kit="ork", v=46)
  for x, n in ((54.2, "F5"), (55.0, "A5"), (55.8, "C6"), (58.0, "F5"), (58.7, "A5"), (59.3, "C6"), (61.4, "E5"), (63.1, "G5"), (64.1, "Bb5")): c.note("glock", t(x), n, .6, 80)
  c.roll(20.6, 21.85, "A2", 30, 116); c.gliss("harp", 21.3, 21.9, "A3", "D7", key=2, v=80); c.pad(Grid(21.0, bpm=60), c.prog("A7:.85"), parts=("vn1t", "vn2t", "vat"), hi=84, v=80, bass=None)
  # the best Christmas they'd had: everything the orchestra has
  J = Grid(21.92, bpm=196); LJ = "D5:2 C#5:1.5 B4:.5 | A4:3 G4:1 | F#4:2 E4 | D4:3.6"; PJ = c.prog("D:4 D:3 G:1 D:2 A7:2 D:3.4"); c.mel(("vn1", "tpt"), J, LJ, v=104, tr=0); c.mel(("vn1s", "picc", "fl"), J, LJ, tr=12, v=92); c.mel(("vn2", "hn"), J, LJ, tr=-12, v=92); c.pad(J, PJ, parts=("va", "tbn", "tbn"), lo=48, hi=69, v=86, bass="tuba", blo=33); c.pad(J, PJ, parts=("choir",) * 4, lo=57, hi=81, v=84, bass="cb"); c.note("ork", 21.92, 57, 3, 104); c.note("ork", 21.92 + 12 * 60 / 196, 57, 3, 96); c.drum(J, ["x...o.o."], [83], reps=8, kit="ork", v=60); c.note("bells", 21.92, "D5", 3, 90); c.note("timp", 21.92, "D3", 1, 116); c.note("timp", 21.92 + 12 * 60 / 196, "D3", 1, 116)
  # tea, and soup that fits
  V = Grid(27.0 - .2, bpm=150); LT = TREE; c.mel(("cel", "cl"), V, LT, tr=12, v=58, art=.95); c.pad(V, c.prog(TREEC, at=.5), v=50, bass=None); c.oom(Grid(27.0, bpm=150), c.prog(TREEC), meter=3, v=50); c.arp("harp", V, c.prog("F:3 F:3", at=.5), step=.5, lo=60, hi=84, v=36)
  # the violinist has a go: silence, then a jig in G the band joins
  I = Grid(33.72, bpm=150); c.oom(I, c.prog("G:4 D7:2 G:1.6"), v=70, every=1, off=.5, five=False); c.drum(I, ["....x.......x..."], [39], reps=2, kit="kit", v=56); c.drum(I, ["x.xxx.xx"], [54], reps=4, kit="kit", v=36)
  # happily ever after
  S = Grid(37.15, bpm=60 / .43); LS = "C5:1 G4 E4 | G4:1.5 F4:.5 D4:1 | C4:4.2"; PS = c.prog("C/G:3 G7:3 C:4.4"); c.mel(("vn1s", "fl"), S, LS, tr=12, v=88, art=1.03); c.mel(("vn1", "hn"), S, LS, v=78, art=1.03); c.pad(S, PS, parts=("vn2s", "vas", "vcs"), v=78); c.pad(S, PS, parts=("choir",) * 4, lo=55, hi=79, v=84, bass=None); c.arp("harp", S, PS, step=.33, lo=55, hi=88, v=56, shape="wave"); c.note("bells", S(6), "C5", 4, 90); c.note("ork", S(6), 59, 3, 60); c.roll(S(5), S(6), "G2", 30, 90); c.note("timp", S(6), "C3", 1, 100); c.arp("cel", S, c.prog("C:4", at=6), step=.25, lo=84, hi=103, v=44)
  c.gliss("pizz", 41.3, 41.75, "C5", "C3", key=0, v=60); c.note("tuba", 41.85, "C2", .3, 90); c.note("cbp", 41.85, "C2", .4, 106); c.mel(("pizz", "bn"), Grid(42.35, bpm=110), "G3:.5' E3:.25' C3:.5'", v=70)
  Z = Grid(43.9, bpm=230); LZ = "G4:.5 G4 | A4:1 D5 B4 | C5:1.8"; c.mel(("vn1", "tpt", "glock"), Z, LZ, tr=0, v=92, art=.85); c.mel(("vn2", "hn"), Z, LZ, tr=-12, v=84, art=.85); c.pad(Z, c.prog("Dm:1 G7:2 C:1.6", at=1), parts=("va", "tbn", "tbn"), lo=48, hi=69, v=80, bass="cb"); c.drum(Z, ["x...x...x..."], [83], at=1, reps=2, kit="ork", v=60); c.note("ork", Z(4), 57, 2.5, 92); c.roll(Z(4), Z(4) + .9, "C3", 96, 60); c.hit(46.55, "C", 116, .25, crash=True)

@cue("bow", 54.6)
def bow(c):
  # the curtain call. The band plays at 200, a bar is 1.2 s, and somebody walks on every third bar
  b = lambda n: 2.5 + 1.2 * n; G = lambda n: Grid(b(n), bpm=200)
  # they are still tuning when the lights go down
  c.note("ob", .05, "A4", 1.15, 62); [c.note(i, .30 + .11 * k, n, 1.25 - .11 * k, 54) for k, (i, n) in enumerate((("vn1s", "A4"), ("vn1s", "E5"), ("vas", "D4"), ("vas", "A3"), ("vcs", "D3"), ("vcs", "A2")))]
  c.roll(1.25, 2.48, "G2", 24, 116); c.drum(Grid(1.25, bpm=60 / .30), ["o" * 16], [38], kit="ork", v=64); c.gliss("harp", 1.95, 2.48, "D4", "G6", key=7, v=76)
  c.hit(2.5, "G", 112, .5, crash=True); c.mel(("tpt", "hn"), G(0), "r:1 G4:.5' B4' D5:1 G5:1.5", v=94); c.pad(G(0), c.prog("G:4"), v=70); c.gliss("glock", 3.0, 3.6, "G5", "G6", key=7, v=50)
  # the cops, still looking: Rossini's galop
  T = "D4:.5' D4' D4:1' D4:.5' D4' D4:1' D4:.5' D4' G4:1' A4' B4' D4:.0" .rsplit(" ", 1)[0]; c.mel(("vn1", "cl", "xyl"), G(1), T, tr=12, v=84); c.mel(("vn2",), G(1), T, v=74); c.oom(G(1), c.prog("G:8"), v=74, bass="tuba", parts=("vn2p", "vap", "hn"), art=.35); c.drum(G(1), ["x.xxx.xxx.xxx.x.x...x...x...x..."], [38], kit="ork", v=52)
  c.mel(("vn1", "tpt", "xyl"), G(3), "B4:1> A4:.5' F#4' G4:1>", tr=12, v=92); c.mel(("tbn", "bn"), G(3), "D3:1 D3:.5 D3 G2:1", v=88); c.note("tuba", G(3)(2), "G1", .4, 100); c.note("timp", G(3)(2), "G2", .6, 100); c.mel("pizz", G(3), "r:3 D4:.5' D5:.5'", v=70)
  # dashing through the snow, on the smallest violin in the world
  c.mel("violin", G(4), "D5:1 B5 A5 G5 D5:3.4", v=88, art=1.02); c.bend("violin", (0, 0), (b(4) + 1.45, 0), (b(4) + 1.6, .25), (b(4) + 1.75, -.1), (b(4) + 1.9, .2), (b(4) + 2.1, 0), (b(4) + 2.4, 0), (60, 0))
  # and the band answers
  P1, P2 = c.prog(JINGC), c.prog(JINGEC); c.gliss("harp", b(6) - .32, b(6) - .02, "D4", "D6", key=7, v=70)
  c.mel(("fl", "glock"), G(6), JING, tr=12, v=82, art=.9); c.mel(("cl", "pizz"), G(6), JING, v=70, art=.8); c.oom(G(6), P1, v=72); c.drum(G(6), ["x...o..."], [83], reps=16, kit="ork", v=54); c.drum(G(6), ["....x.......x..."], [54], reps=8, kit="kit", v=40)
  c.mel(("vn1", "vn2"), Grid(b(9), bpm=200), " ".join(JING.split()[12:]), tr=0, v=76, art=.95); c.pad(Grid(b(12), bpm=200), c.prog("A7:4 D7:4"), parts=("vn2s", "vas", "vcs"), v=62, bass=None); c.mel("hn", Grid(b(10), bpm=200), "C4:4 B3:4 C#4:4 C4:2 D4", v=66); c.roll(b(13.4), b(14), "D3", 30, 96); c.gliss("harp", b(13.5), b(14) - .03, "D4", "D7", key=7, v=78)
  c.mel(("vn1", "tpt"), G(14), JINGE, v=88, art=.9); c.mel(("picc", "fl", "xyl"), G(14), JINGE, tr=12, v=74, art=.7); c.mel(("vn2", "hn"), G(14), JINGE, tr=-12, v=76, art=.9); c.oom(G(14), P2, v=80, bass="tuba", parts=("va", "vap", "tbn"), art=.4); c.note("ork", b(14), 57, 2, 82); c.drum(G(14), ["x...o..."], [83], reps=16, kit="ork", v=58); c.drum(G(14), ["....x.......x..."], [38], reps=8, kit="ork", v=50); c.drum(G(15), ["x.xxx.xx"], [77], reps=6, kit="ork", v=60)
  c.pad(G(18), c.prog("C:4 G:4 D7:4 G:4"), parts=("vn2s", "vas", "vcs"), hi=79, v=72); c.pad(G(18), c.prog("C:4 G:4 D7:4 G:4"), parts=("choir",) * 3, lo=55, hi=77, v=62, bass=None); c.arp("harp", G(18), c.prog("C:4 G:4 D7:4 G:2"), step=.5, lo=60, hi=90, v=62, shape="wave"); c.mel("vn1s", G(18), "C6:1 C6 C6:1.5 C6:.5 C6:1 B5 B5 B5:.5 B5 D6:1 D6 C6 A5 G6:3", v=74)
  # Justin's button
  c.mel(("vn1", "cl"), G(22), "D5:.5' E5' F#5' G5' A5:1' F#5:1' G5:1.6>", v=90); c.mel(("vc", "bn"), G(22), "D3:1' C3' B2' D3' G2:1.6>", v=86); c.oom(G(22), c.prog("D7:4"), v=74, every=1, off=.5, five=False); c.hit(b(23), "G", 104, .4); c.mel(("pizz",), G(23), "r:2 G3:.5' r D3:.5' r", v=70)
  # a suitcase, all by itself: the Sugar Plum Fairy again
  S = G(24); c.mel(("pizz", "vcp"), S, "E3:.5' r B3' r " * 6, v=70); c.mel("cel", Grid(b(24.5), bpm=200), PLUM, tr=12, v=80, art=.8, stop=b(27) - .1); c.mel("bn", S, "r:6 E3:.5 D3 C#3:1 r:2 E3:.5 D3 C#3:1", v=66); c.note("tuba", b(27) - .05, "B1", .25, 80)
  c.drum(Grid(34.60, bpm=60 / .28), ["ooooxxxxxxXX"], [38], kit="ork", v=70); c.roll(34.6, 35.44, "D3", 30, 116); c.gliss("picc", 35.5, 35.95, "G5", "G6", key=7, v=80, ring=.1); c.gliss("harp", 35.5, 35.98, "G4", "G7", key=7, v=84)
  c.hit(36.02, "G", 120, .35, crash=True); c.hit(36.32, "C", 112, .22); c.hit(36.62, "G", 120, .55); c.mel(("tuba", "bn"), Grid(37.95, bpm=200), "D2:.5' D2' G1:1'", v=84, tr=12); c.note("wood", 38.27, "C5", .1, 90)
  # who is left? You are
  c.roll(38.5, 39.68, "D3", 24, 122); c.drum(Grid(38.5, bpm=60 / .30), ["ooooooooxxxxxxXX"], [38], kit="ork", v=66); [c.note(i, 38.5, n, 1.18, 84) for i, n in (("vn1t", "C6"), ("vn1t", "F#5"), ("vn2t", "A5"), ("vat", "D5"), ("vct", "C4"), ("cbt", "D2"))]; c.swell(("vn1t", "vn2t", "vat", "vct", "cbt"), (0, .1), (38.5, .12), (39.65, 1)); c.gliss("harp", 39.15, 39.67, "D4", "D7", key=7, v=88)
  W = Grid(39.4, bpm=200); PW = c.prog(WISHC, at=1); c.mel(("vn1", "tpt"), W, WISH, tr=12, v=100, art=.95); c.mel(("fl", "picc", "glock"), W, WISH, tr=24, v=80, art=.9); c.mel(("vn2", "hn"), W, WISH, v=96, art=.95); c.oom(W, PW, meter=3, v=88, bass="tuba", parts=("va", "tbn", "tbn"), art=.5); c.pad(W, PW, parts=("choir",) * 4, lo=55, hi=81, v=84, bass="cb"); c.arp("harp", W, PW, step=.5, lo=60, hi=91, v=58, shape="wave"); c.note("ork", 39.7, 57, 2.5, 112); c.note("timp", 39.7, "G2", 1, 118)
  [c.note("bells", W(1 + 3 * k), n, 1.6, 84) for k, n in enumerate(("G4", "C5", "A4", "D5", "B4", "E5", "A4", "G4"))]; [c.note("timp", W(1 + 3 * k), n, .7, 88) for k, n in enumerate(("G2", "C3", "A2", "D3", "G2", "E3", "D3", "G2"))]; c.drum(W, ["x.o.o."], [83], at=1, reps=16, kit="ork", v=58); c.drum(W, ["..x.x."], [38], at=1, reps=16, kit="ork", v=52); c.note("ork", W(13), 57, 2, 92)
  # curtain
  E = Grid(46.9, bpm=200); c.hit(46.9, "C", 108, .3); c.hit(47.2, "G", 108, .25); c.hit(47.5, "D7", 112, .28); c.hit(47.8, "G", 122, .9, crash=True); c.pad(Grid(47.8, bpm=60), c.prog("G:1.1"), parts=("choir",) * 4, lo=59, hi=83, v=92, bass=None); c.roll(47.8, 48.45, "G2", 70, 118); c.gliss("glock", 47.85, 48.4, "G5", "G7", key=7, v=60); c.hit(48.55, "G", 124, .22, low=31); c.note("ork", 48.55, 36, .5, 118); void = E
  # shave and a haircut. He says the punch line, the cane says the rest
  c.mel(("pizz", "bn"), Grid(49.32, bpm=240), "G4:1' D4:.5' D4' E4:1' D4:1'", v=78); c.mel(("pizz", "tuba", "xyl"), Grid(52.72, bpm=200), "F#3:1' G3:1'", v=108); c.note("timp", 53.02, "G2", .6, 112); c.note("ork", 53.02, 36, .4, 96)

@cue("title", 12.0, lufs=-16.5)
def title(c):
  # after Play. The narrator says "For Ashley", and nineteen letters jump out of a present: one step up the scale each, .095 s apart; the last one is the downbeat
  c.gliss("harp", .02, .42, "D3", "D5", key=7, v=58); c.note("cbt", .50, "D2", .5, 78); c.note("timp", .50, "D2", .6, 84); c.pad(Grid(.5, bpm=60), c.prog("G/D:1.0"), parts=("vn1t", "vn2t", "vat"), lo=60, hi=81, v=40, bass=None)
  up = "G4 A4 B4 C5 D5 E5 F#5 G5 A5 B5 C6 D6 E6 F#6 G6 A6 B6 C7".split(); t = lambda i: 1.42 + .095 * i
  for i, n in enumerate(up): [c.note(k, t(i), n, .26, v + 2 * i) for k, v in (("glock", 52), ("xyl", 46), ("pizz", 52)) if i < 14 or k != "pizz"]
  c.pad(Grid(1.42, bpm=60), c.prog("D7:1.66"), parts=("vn1t", "vn2t", "vat", "vct"), lo=54, hi=84, v=74, bass="cbt"); [c.swell(k, (0, 70), (1.42, 34), (3.05, 120), (3.12, 127)) for k in ("vn1t", "vn2t", "vat", "vct", "cbt")]
  c.roll(1.42, 3.08, "D3", 26, 122); c.drum(Grid(2.37, bpm=60 / .19), ["o" * 15], [38], step=.25, kit="ork", v=66); c.gliss("harp", 2.45, 3.08, "D4", "D7", key=7, v=84); c.gliss("picc", 2.75, 3.10, "D5", "D6", key=7, v=80, ring=.05)
  # the title stands: Joy to the World, in G, for the whole orchestra
  J = Grid(3.13, bpm=172); L = "D5:2 C#5:1.5 B4:.5 | A4:3 G4:1 | F#4:2 E4 | D4:3.4"; P = c.prog("D:4 D:3 G:1 D:2 A7:2 D:3.4", tr=5); c.hit(3.13, "G", 122, .7, crash=True); c.note("bells", 3.13, "G4", 2.4, 96)
  c.mel(("tpt", "vn1"), J, L, tr=5, v=108, shape=0); c.mel(("vn1s", "fl", "picc"), J, L, tr=17, v=90); c.mel(("hn", "vn2"), J, L, tr=-7, v=100); c.pad(J, P, parts=("va", "tbn", "tbn"), lo=48, hi=69, v=88, bass="tuba", blo=31); c.pad(J, P, parts=("choir",) * 4, lo=55, hi=79, v=84, bass="cb"); c.arp("harp", J, P, step=.5, lo=55, hi=91, v=60, shape="wave")
  [c.note("timp", J(b), n, .8, v) for b, n, v in ((0, "G2", 118), (3.5, "D2", 84), (4, "G2", 104), (7, "C3", 88), (8, "D3", 98), (10, "D2", 100), (11, "D2", 92), (12, "G2", 108))]; c.note("ork", J(4), 57, 2.2, 84); c.note("bells", J(12), "G4", 2, 74)
  # down it goes, into the card
  c.gliss("harp", 6.62, 7.30, "G6", "G4", key=7, v=62); c.gliss("harp", 7.32, 8.0, "G4", "D7", key=7, v=60); c.gliss("glock", 6.7, 7.9, "D7", "D5", key=7, v=40)
  # and inside, very far away, the bells of the first scene
  S = Grid(8.05, bpm=160); c.mel("cel", S, bar(SHCH, 3), tr=12, v=60); c.mel("mbox", S, bar(SHCH, 3), v=42); c.pad(Grid(7.95, bpm=60), c.prog("Eb:1.3 D7:2.3"), parts=("vn1t", "vn2t", "vat", "vct"), lo=55, hi=82, v=60, bass="cbt"); c.pad(Grid(7.95, bpm=60), c.prog("Eb:1.3 D7:2.3"), parts=("ooh",) * 3, lo=58, hi=77, v=50, bass=None)
  [c.swell(k, (7.9, 44), (10.3, 104), (11.2, 60)) for k in ("vn1t", "vn2t", "vat", "vct", "cbt")]; c.roll(9.4, 10.95, "D2", 16, 74)

def render(name):
  f, dur, lufs, o = CUES[name]; c = Cue(name, dur, seed=sum(map(ord, name))); f(c); stems = {i: c.stem(i) for i in c.ev}; y = c.mix(stems, lufs, **{k: v for k, v in o.items() if k in ("tail",)}); np.save(f"/tmp/w/mus/{name}.npy", y) if os.path.isdir("/tmp/w/mus") else None
  if o.get("loop"):
    a, b = o["loop"]; y = y[int((a - .1) * SR):int((b + .3) * SR)]; save(y, f"{OUT}/{name}.mp3"); return name, [.1, .1 + b - a], sorted(stems)
  save(y, f"{OUT}/{name}.mp3"); return name, None, sorted(stems)

if __name__ == "__main__":
  names = sys.argv[1:] or list(CUES)
  with Pool(4) as p:
    for name, lp, ins in p.imap_unordered(render, names):
      print(name, f"{os.path.getsize(f'{OUT}/{name}.mp3') / 1024:.0f} KB", " ".join(ins), flush=True)
      if lp: L = json.load(open(f"{OUT}/loops.json")); L[name] = [round(x, 5) for x in lp]; json.dump(L, open(f"{OUT}/loops.json", "w"))
