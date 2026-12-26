// Playing together. Everybody in the game holds a line to this server, and what
// each of them says about where they are and what's going on is passed on to the
// others as it comes. The game makes sense of it (together.js).
//
// There are two kinds of people. You came in with your passphrase. A guest came
// in with an invitation, and can play, and ask for changes, but nothing a guest
// asks for goes to Claude by itself: it's shown to you, word for word, and is
// only sent if you press the button. It's your Claude account, so it has to be
// you who decides (code.claude.com/docs/en/legal-and-compliance).
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { WebSocketServer } from "ws";

const MOST = 4, WAITING = 6, LONG = 300; // players, wishes waiting for you, letters in a wish
const BIG = 128e3, BEHIND = 256e3; // bytes: the longest message about the game, and how far somebody may fall behind before we stop piling more on
// Letters that can be seen, and nothing hiding between them, so that what you read is all there is
const clean = (s, n) => String(s ?? "").replace(/[\p{C}\p{Default_Ignorable_Code_Point}\s]+/gu, " ").trim().slice(0, n);
export const nick = (s) => clean(clean(s, 200).replace(/[^\p{L}\p{N} .'’-]/gu, ""), 16);
const triple = (a) => (Array.isArray(a) && a.length === 3 && a.every((n) => Number.isFinite(n) && Math.abs(n) < 1e4) ? a.map((n) => n.toFixed(2)) : null);

// What a guest pointed at. Only names, places and lines of code get through, put
// into words here, so a guest can't slip Claude anything you haven't seen.
export function mark(m, files) {
  const said = clean(m.name, 41), name = /^[\p{L}\p{N} .,'’&-]{1,40}$/u.test(said) ? said : "", spot = triple(m.spot), size = triple(m.size), facts = [];
  const lines = (Array.isArray(m.lines) ? m.lines : []).slice(0, 8).map((s) => /^([\w-]+\.js):(\d{1,5})$/.exec(s)).filter((q) => q && files.has(q[1])).map((q) => q[0]);
  if (lines.length) facts.push(`Made at: ${lines.join(" < ")}`);
  if (spot) facts.push(`The exact spot: x ${spot[0]}, y ${spot[1]}, z ${spot[2]}`);
  if (size) facts.push(`Its size: ${size[0]} wide, ${size[1]} high, ${size[2]} deep`);
  return facts.length ? { name, held: 0, facts } : null;
}

export class Live {
  // server: the HTTP server. who: a request → "owner", "guest" or null, if it may
  // come in at all. view: what the server is up to. files: the names of the
  // game's files. hear: a recording → words, or null. ask: gives a request to
  // Claude. file: where wishes are kept. host: what to call you
  constructor({ server, who, view, files, hear, ask, file, host }) {
    Object.assign(this, { view, files, hear, ask, file, host: nick(host) || "Player 1", people: new Map(), wishes: [], ears: Promise.resolve() });
    try { this.wishes = JSON.parse(readFileSync(file, "utf8")); } catch { /* nobody asked for anything */ }
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 2.6e6 }); // (a recording of 45 seconds)
    server.on("upgrade", (req, socket, head) => {
      const role = req.url === "/live" ? who(req) : null;
      socket.on("error", () => {});
      if (!role || this.people.size >= MOST) return socket.end(`HTTP/1.1 ${role ? "503 Service Unavailable" : "401 Unauthorized"}\r\nConnection: close\r\n\r\n`);
      this.wss.handleUpgrade(req, socket, head, (ws) => this.enter(ws, role));
    });
    this.beat = setInterval(() => { for (const p of this.people.values()) { if (!p.alive) { p.ws.terminate(); continue; } p.alive = false; p.ws.ping(); } }, 10e3);
    this.beat.unref();
  }
  enter(ws, role) {
    let slot = 0;
    while ([...this.people.values()].some((p) => p.slot === slot)) slot++;
    const p = { ws, id: randomUUID().slice(0, 8), owner: role === "owner", slot, name: "", alive: true, late: null, asking: false, n: 0, since: Date.now() };
    p.name = p.owner ? this.host : `Player ${slot + 1}`;
    this.people.set(p.id, p);
    ws.on("pong", () => { p.alive = true; });
    ws.on("error", () => {});
    ws.on("close", () => { this.people.delete(p.id); this.crowd(); });
    ws.on("message", (data, binary) => {
      p.alive = true;
      if (Date.now() - p.since > 1000) { p.since = Date.now(); p.n = 0; }
      if (binary || ++p.n > 90) return; // (the game sends 15 a second)
      if (data[0] === 112) { if (data.length < BIG) this.pass(p, data); return; } // p: about the game
      let m; try { m = JSON.parse(data); } catch { return; }
      if (m && typeof m === "object") this.take(p, m).catch((e) => console.error(e));
    });
    this.tell(p, { you: { id: p.id, owner: p.owner, name: p.name, host: this.host } });
    this.crowd();
    if (p.owner) this.tell(p, { wishes: this.wishes }); else this.tell(p, { view: this.brief() });
  }
  tell(p, m) { if (p.ws.readyState === 1) p.ws.send(JSON.stringify(m)); }
  crowd() { const peers = [...this.people.values()].map(({ id, owner, slot, name }) => ({ id, owner, slot, name })); for (const p of this.people.values()) this.tell(p, { peers: peers.filter((q) => q.id !== p.id) }); }
  // The busiest road of all: what one player's game says goes to the others as it is
  pass(from, data) {
    const line = `p${from.id}${data.toString("utf8", 1)}`;
    for (const p of this.people.values()) {
      if (p === from || p.ws.readyState !== 1) continue;
      if (p.ws.bufferedAmount > BEHIND) { p.late = true; continue; }
      if (p.late) { p.late = false; for (const q of this.people.values()) if (q !== p) this.tell(q, { all: true }); } // they missed something, so say everything once more
      p.ws.send(line);
    }
  }
  // What guests get to know about the work: that something's coming, not what was said
  brief() {
    const v = this.view(), id = (e) => e && { id: e.id }, busy = v.phase === "working" || v.phase === "hearing";
    return { phase: busy ? "working" : "idle", text: busy ? "A change is on its way" : "", heard: "", n: 0, waiting: 0, hearing: 0, busy, retry: false, now: { id: v.now.id, say: "", reply: "" }, before: id(v.before), after: id(v.after), recent: [], canHear: v.canHear, login: { in: true, until: 0 } };
  }
  changed() { const s = JSON.stringify({ view: this.brief() }); if (s === this.was) return; this.was = s; for (const p of this.people.values()) if (!p.owner && p.ws.readyState === 1) p.ws.send(s); }

  /* ------------------------------------------------------------ what guests would like */
  async take(p, m) {
    if (m.do === "name" && !p.owner) { p.name = nick(m.name) || p.name; this.crowd(); }
    if (m.do === "wish" && !p.owner) {
      const id = clean(m.id, 40), say = (what, text = "") => this.tell(p, { wish: { id, what, text } });
      if (!/^[\w-]{8,40}$/.test(id) || this.wishes.some((w) => w.id === id)) return;
      if (p.asking || this.wishes.length >= WAITING) return say("full");
      p.asking = true;
      try {
        let text = typeof m.text === "string" ? m.text : "";
        if (!text && typeof m.audio === "string" && this.hear) { const turn = this.ears.then(() => this.hear(Buffer.from(m.audio, "base64"))); this.ears = turn.catch(() => {}); text = await turn; }
        text = clean(text, LONG + 1);
        if (!text) return say("unheard");
        if (text.length > LONG) return say("long");
        const files = await this.files();
        this.wishes.push({ id, by: p.id, name: p.name, text, marks: (Array.isArray(m.marks) ? m.marks : []).slice(0, 3).map((q) => q && mark(q, files)).filter(Boolean) });
        this.save(); say("waiting", text);
      } catch (e) { console.error(e); say("unheard"); } finally { p.asking = false; }
    }
  }
  save() { try { writeFileSync(this.file, JSON.stringify(this.wishes)); } catch (e) { console.error(e); } for (const p of this.people.values()) if (p.owner) this.tell(p, { wishes: this.wishes }); }
  // You pressed a button about one: send it as your own request, or leave it
  settle(id, yes) {
    const i = this.wishes.findIndex((w) => w.id === id);
    if (i < 0) return;
    const [w] = this.wishes.splice(i, 1);
    if (yes) this.ask({ id: w.id, text: w.text, where: "", marks: w.marks, names: [], images: [] });
    this.save();
    for (const p of this.people.values()) if (!p.owner) this.tell(p, { wish: { id, what: yes ? "sent" : "skipped", text: w.text } });
  }
}
