// What builder mode has to know about each game: when it's up and running, how
// to put you back where you were after a change, and what things are called. A
// game without an entry still works, but starts from its beginning every time.
const n2 = (n) => n.toFixed(2);
const attempt = (fn, or) => { try { return fn(); } catch (e) { console.warn("Builder mode couldn't put something back:", e); return or; } };

/* ---------------------------------------------------------------- Gretchen's World */
// A fight goes on at the same wave, with the same people left
const survival = {
  save: (b) => ({ told: b.told && !b.brief, wave: b.rest > 0 ? b.wave + 1 : b.wave, hp: b.hp, bombs: b.bombs, time: b.time, gun: b.arms.i, dead: b.foes.filter((f) => b.used.has(f) && (f.out || f.dead)).map((f) => f.id), here: b.foes.filter((f) => f.live).map((f) => f.id) }),
  ready(b, s) { b.told = s.told; },
  restore(b, s) {
    if (s.wave < 1 && !s.dead.length && !s.here.length) return;
    b.used = new b.used.constructor(b.foes.filter((f) => s.dead.includes(f.id)));
    Object.assign(b, { hp: Math.max(30, s.hp), bombs: s.bombs, time: s.time, left: b.total - b.used.size, kills: b.used.size, rest: 0, brief: false });
    b.begin(s.wave);
    for (const id of s.here) if (!b.queue.some(([q]) => q === id)) b.queue.unshift([id, 0]);
    b.arms.pickGun(s.gun); b.hud();
  },
};
// A match goes on at the same round, with the same health
const boxing = {
  save: (b) => { const id = (q) => q && q.id, bout = ["intro", "fight", "count", "resume", "rest"].includes(b.phase); return { taught: b.taught, page: b.last, sel: id(b.sel), a: id(b.a), b: id(b.b), bout: bout && { red: b.playing ? null : id(b.red0), gold: id(b.gold), round: Math.max(1, b.round + (b.phase === "rest" ? 1 : 0)), hp: [b.red0.hp / b.red0.max, b.gold.hp / b.gold.max] } }; },
  ready(b, s) { b.greeted = true; b.taught = s.taught || !!s.bout; b.last = s.page; },
  restore(b, s) {
    const by = (id) => b.boxers.find((q) => q.id === id);
    b.sel = by(s.sel); b.a = by(s.a); b.b = by(s.b); b.menu(s.page || "fight");
    if (!s.bout || !by(s.bout.gold)) return;
    b.bout(s.bout.red ? by(s.bout.red) : b.you, by(s.bout.gold));
    b.round = s.bout.round - 1; b.introT = 1.2; b.red0.hp = b.red0.max * Math.max(0.15, s.bout.hp[0]); b.gold.hp = b.gold.max * Math.max(0.1, s.bout.hp[1]);
  },
};
const FIGHTS = { survival, boxing };
const which = (GW) => { const c = GW.host.cur; return !c ? "town" : c === GW.host.hall ? "hall" : Object.keys(FIGHTS).find((id) => attempt(() => GW.game(id) === c)) || "game"; };

const gretchen = {
  name: "Gretchen's World",
  // Once the world is built, main.js puts everything on window.GW
  async ready(win) { while (!win.GW) await new Promise((r) => setTimeout(r, 20)); },
  // In the middle of a fight? Then a new version waits until it's over, or until you ask for it.
  busy({ GW }) { const c = GW.host.cur, at = which(GW); return at !== "town" && at !== "hall" && !c.over && !(at === "boxing" && c.phase === "menu"); },
  save(win) {
    const { GW, document } = win, { g, host, rig, look } = GW, at = which(GW);
    return {
      in: !document.getElementById("hud").hidden, at, spot: rig.position.toArray(), turn: rig.rotation.y, look: { ...look }, night: g.nightGoal, met: [...g.met], done: g.done, menorah: g.menorahLit, sound: GW.Sound.on,
      over: !!(host.cur && host.cur.over), fight: FIGHTS[at] ? attempt(() => FIGHTS[at].save(host.cur)) : null,
      pals: [...g.pals, ...g.glims].map((p) => ({ id: p.id, home: `${p.home}`, x: p.x, z: p.z, a: p.a, gone: p.gone })),
    };
  },
  async restore(win, s, vr) {
    if (!s || !s.in) return;
    const { GW, document } = win, { g, host, rig, look } = GW, here = () => { rig.position.fromArray(s.spot); rig.rotation.y = s.turn; Object.assign(look, s.look); };
    g.begun = true; document.getElementById("card").hidden = true; document.getElementById("hud").hidden = false;
    GW.begin(vr, false); GW.setFlat(!vr); GW.Sound.inXR = vr;
    if (!s.sound) { GW.Sound.toggle(); document.getElementById("sound").textContent = "Sound: off"; }
    attempt(() => { for (const id of s.met) g.met.add(id); g.done = s.done; if (s.menorah) g.lightMenorah(); g.board.paint(); g.dusk(s.night); });
    // Everyone goes back to where they stood, unless the change moved their home
    if (s.at === "town") attempt(() => { for (const q of s.pals) { const p = [...g.pals, ...g.glims].find((o) => o.id === q.id); if (p && !q.gone && `${p.home}` === q.home) { p.x = q.x; p.z = q.z; p.a = p.ta = q.a; p.place(); } } });
    here();
    if (s.at === "town") return;
    const fight = FIGHTS[s.at];
    if (fight && !s.over && (await host.load(s.at).catch(() => null))) {
      const b = GW.game(s.at);
      if (s.fight) attempt(() => fight.ready(b, s.fight));
      host.run(b);
      if (s.fight) attempt(() => fight.restore(b, s.fight));
      if (s.at === "survival") here();
    } else { host.run(host.hall); if (s.at === "hall") here(); }
  },
  // While builder mode has your hands, the game's own pointers are put away
  hush(win, on) { const { GW } = win; if (!GW) return; if (on) { this.was = [GW.g.marker, ...GW.hands.flatMap((h) => [h.beam, h.dot])].filter((m) => m.visible); for (const m of this.was) m.visible = false; } else if (this.was) { for (const m of this.was) m.visible = true; this.was = null; } },
  where({ GW }) {
    const { g } = GW, h = g.head, spot = { town: "the friendly town", hall: "the hall where you choose a game", survival: "in the survival game (survival.js, battle.js)", boxing: "in the boxing game (boxing.js, cage.js)", game: "in a game" }[which(GW)];
    return `${spot}, ${g.night > 0.5 ? "at night" : "by day"}, standing at x ${n2(h.x)}, z ${n2(h.z)}, eyes ${n2(h.y)} m up, facing x ${n2(g.gaze.x)}, z ${n2(g.gaze.z)}`;
  },
  roots: ({ GW }) => [GW.host.cur, GW.g, GW.host.hall],
  together: ({ GW }) => (GW && GW.g && GW.g.together) || null, // (versions from before there was such a thing haven't got it)
};
const plain = { name: "The game", ready: async () => {}, busy: () => false, save: () => null, async restore() {}, where: () => "the game", roots: () => [] };
export const adapter = (id) => ({ "gretchens-world-vr": gretchen })[id] || plain;

/* ---------------------------------------------------------------- what things are called */
// Found by looking through the game's own lists: anything with a name or an id
// that holds on to an object in the scene is that thing. Failing that, the name
// it's kept under will do.
const DULL = /^(scene|root|m|mm|bm|mesh|body|parent|rig|village|world|camera|marker|grip|ray|p|k|c|v|q|parts|part|eyes|matrix.*|material|mat|geometry|geo|userData|kit|cur|hall|hands|input|src|tex|children|_.*)$/i;
const plainly = (k) => k.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
export function names(roots) {
  const by = new Map(), seen = new Set(), todo = roots.filter(Boolean).map((r) => [r, 0]);
  for (let i = 0; i < todo.length && seen.size < 9000; i++) {
    const [o, deep] = todo[i];
    if (seen.has(o)) continue;
    seen.add(o);
    const label = [o.name, o.id].find((s) => typeof s === "string" && /[a-z]/i.test(s)) || null, id = typeof o.id === "string" && o.id !== label ? o.id : null;
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (!v || typeof v !== "object" || ArrayBuffer.isView(v)) continue;
      if (v.isObject3D) { if (label) by.set(v, { name: label, id, sure: true }); else if (!DULL.test(k) && !/^\d+$/.test(k) && !by.has(v)) by.set(v, { name: plainly(k) }); continue; }
      if (v.isMaterial || v.isBufferGeometry || v.isTexture || v.nodeType || v.window === v || deep > 4) continue;
      const many = /Map|Set/.test(Object.prototype.toString.call(v));
      if (many) { for (const q of v.values()) if (q && typeof q === "object" && !q.isObject3D) todo.push([q, deep + 1]); } else todo.push([v, deep + 1]);
    }
  }
  return by;
}
