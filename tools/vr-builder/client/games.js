// What builder mode has to know about each game: when it's up and running, how
// to put you back where you were, and what things are called. A game without an
// entry still works, but starts from its beginning after every change.
const f2 = (n) => n.toFixed(2);
const gretchen = {
  ready: () => window.GW,
  // In the middle of a round? Then a new version waits until you ask for it.
  busy() { const c = GW.host.cur; return !!c && c !== GW.host.hall && !c.over; },
  save() {
    const { g, host, rig, look } = GW, c = host.cur, hall = c === host.hall;
    return {
      in: !document.getElementById("hud").hidden, at: rig.position.toArray(), turn: rig.rotation.y, look: { ...look }, night: g.nightGoal, met: [...g.met], done: g.done, menorah: g.menorahLit, sound: GW.Sound.on,
      town: !c, game: c && !hall ? ["survival", "boxing"].concat(g.pals.map((p) => p.id)).find((id) => { try { return GW.game(id) === c; } catch { return false; } }) : null, hall,
    };
  },
  restore(s, vr) {
    if (!s || !s.in) return;
    const { g, host, rig, look } = GW;
    g.begun = true; document.getElementById("card").hidden = true; document.getElementById("hud").hidden = false;
    GW.begin(vr, false); GW.setFlat(!vr); GW.Sound.inXR = vr;
    if (!s.sound) { GW.Sound.toggle(); document.getElementById("sound").textContent = "Sound: off"; }
    for (const id of s.met) g.met.add(id);
    g.done = s.done; if (s.menorah) g.lightMenorah();
    if (g.board) g.board.paint();
    g.dusk(s.night);
    Object.assign(look, s.look);
    if (s.town) { rig.position.fromArray(s.at); rig.rotation.y = s.turn; } else host.enter(s.game || undefined);
  },
  where() {
    const { g, host } = GW, c = host.cur, h = g.head;
    const spot = !c ? "the friendly town" : c === host.hall ? "the hall where you choose a game" : `in the middle of ${this.save().game || "a game"}`;
    return `${spot}, ${g.night > 0.5 ? "at night" : "by day"}, standing at x ${f2(h.x)}, z ${f2(h.z)}, eyes ${f2(h.y)} m up, facing x ${f2(g.gaze.x)}, z ${f2(g.gaze.z)}`;
  },
  roots: () => [GW.g, GW.host.cur, GW.host.cur === GW.host.hall ? null : GW.host.hall],
};
const plain = { ready: () => true, busy: () => false, save: () => null, restore() {}, where: () => "the game", roots: () => [] };
export const adapter = (name) => ({ "gretchens-world-vr": gretchen })[name] || plain;

// Names for the objects in the scene, found by looking through the game's own
// lists: anything with a name or an id that holds on to an object is that thing.
const DULL = /^(scene|root|m|mesh|body|parent|rig|village|world|camera|marker|grip|ray|p|k|c|parts)$/i;
export function names(roots) {
  const by = new Map(), seen = new Set(), todo = roots.filter(Boolean).map((r) => [r, 0]);
  while (todo.length && seen.size < 9000) {
    const [o, deep] = todo.shift();
    if (seen.has(o)) continue;
    seen.add(o);
    const label = typeof o.name === "string" && o.name ? o.name : typeof o.id === "string" && o.id ? o.id : null;
    const full = label && typeof o.id === "string" && o.id !== label ? `${label} (id "${o.id}")` : label;
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (!v || typeof v !== "object" || ArrayBuffer.isView(v)) continue;
      if (v.isObject3D) { if (full) by.set(v, { name: full, sure: true }); else if (!DULL.test(k) && !/^\d+$/.test(k) && !by.has(v)) by.set(v, { name: k }); continue; }
      if (v.isMaterial || v.isBufferGeometry || v.isTexture || v instanceof Node || deep > 4) continue;
      if (v instanceof Map || v instanceof Set) { for (const q of v.values()) if (q && typeof q === "object") todo.push([q, deep + 1]); } else todo.push([v, deep + 1]);
    }
  }
  return by;
}
