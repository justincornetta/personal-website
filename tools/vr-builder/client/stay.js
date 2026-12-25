// The server sleeps when nobody's there, and never runs for more than 45
// minutes at a stretch. This tells the front door that you're still playing,
// and has the server started afresh at a quiet moment. You play on meanwhile.
const SOON = 8 * 60e3, NOW = 100e3, AWAY = 10 * 60e3; // time left, in ms: swap when it's quiet, or whatever is going on
export const stay = {
  // until: when the server stops. next: when to give the next sign of life. rest: not again before this
  door: "", pass: "", seen: 0, until: Infinity, next: 5000, rest: 0, busy: false,
  open({ door, pass }) { Object.assign(this, { door, pass, seen: performance.now() }); },
  here() { this.seen = performance.now(); },
  // quiet: a restart would cost nothing now. lost: the server doesn't answer.
  // hearing: it's making out what you said, which a restart would lose
  update(quiet, lost, hearing) {
    const t = performance.now(), left = this.until - t;
    if (!this.door || this.busy || t < this.rest || t - this.seen > AWAY) return;
    if (!hearing && (left < NOW || (left < SOON && quiet))) this.tell("renew"); else if (t > this.next || lost) this.tell("keep", lost);
  },
  async tell(what, lost = false) {
    this.busy = true;
    try {
      const r = await fetch(`${this.door}/api/door`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${this.pass}` }, body: JSON.stringify({ do: what, lost }) });
      const t = performance.now();
      this.rest = t + (r.ok ? 10e3 : r.status === 401 ? Infinity : 30e3);
      if (r.ok) { this.until = t + (await r.json()).left; this.next = t + 240e3; }
    } catch { this.rest = performance.now() + 15e3; }
    this.busy = false;
  },
};
