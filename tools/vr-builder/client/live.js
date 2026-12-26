// Playing together, seen from this page. The line to the server stays open while
// versions of the game come and go: each one is introduced to the others as soon
// as it's on stage. What they tell each other is the game's own business
// (together.js there). A game without that plays on as if you were alone.
import { stage } from "./stage.js";

const FULL = 64e3; // bytes still waiting to go out; more than that and the game had better skip one
export const live = {
  line: null, me: null, host: "", peers: [], wishes: [], on: null, up: false, tries: 0, game: null, name: "",
  view() {}, answer() {}, news() {}, lost() {}, // what the server is up to (for guests), what became of a wish, that there are new ones, that it went quiet
  open(game, more) { Object.assign(this, { game }, more); this.dial(); },
  dial() {
    const line = (this.line = new WebSocket(`${location.origin.replace(/^http/, "ws")}/live`));
    line.onmessage = (e) => { if (line === this.line) this.hear(e.data); };
    line.onclose = () => { // it tries again until it works
      if (line !== this.line) return;
      if (this.up) { this.up = false; clearTimeout(this.wait); this.wait = setTimeout(() => this.lost(true), 4000); }
      this.leave(); this.me = null; this.peers = [];
      setTimeout(() => this.dial(), Math.min(8000, 700 * 1.6 ** this.tries++));
    };
  },
  say(m) { if (!this.line || this.line.readyState !== 1) return false; this.line.send(JSON.stringify(m)); return true; },
  hear(s) {
    if (s[0] === "p") { const g = this.town, i = s.indexOf("{"); if (g && this.on && i > 0) g.heard(s.slice(1, i), s.slice(i)); return; }
    const m = JSON.parse(s);
    if (m.you) { Object.assign(this, { me: m.you, host: m.you.host, up: true, tries: 0 }); clearTimeout(this.wait); this.lost(false); if (this.name) this.say({ do: "name", name: this.name }); this.join(); }
    if (m.peers) this.crowd(m.peers);
    if (m.view) this.view(m.view);
    if (m.wish) this.answer(m.wish);
    if (m.wishes) { const had = this.wishes; this.wishes = m.wishes; this.news(m.wishes.filter((w) => !had.some((q) => q.id === w.id))); }
    if (m.all && this.town) this.town.refresh();
  },
  // The part of the game that knows about others, if it has one
  get town() { const v = stage.now; return v && !v.gone && this.game.together ? this.game.together(v.win) : null; },
  get company() { return !!this.on && this.peers.length > 0; },
  crowd(peers) {
    const t = this.on && this.town, was = this.peers, same = (a, b) => a.id === b.id && a.name === b.name;
    this.peers = peers;
    if (!t) return;
    for (const p of was) if (!peers.some((q) => same(p, q))) t.part(p.id);
    for (const p of peers) if (!was.some((q) => same(p, q))) t.meet(p.id, p);
  },
  join() {
    const v = stage.now, t = this.town;
    this.on = null;
    if (!v || !t || !this.me) return;
    this.on = v;
    t.join({ id: this.me.id, owner: this.me.owner, v: v.id, send: (s) => { const l = this.line; if (l.readyState !== 1 || l.bufferedAmount > FULL) return false; l.send(`p${s}`); return true; } });
    for (const p of this.peers) t.meet(p.id, p);
  },
  leave() { const t = this.on && this.town; if (t) t.leave(); this.on = null; },
  // Every frame: is there another version on stage?
  update() { if (this.up && stage.now && stage.now !== this.on && this.town) this.join(); },
};
