// The server sleeps when nobody's there, and never runs for more than 45
// minutes at a stretch. This tells the front door that you're still playing,
// and has the server started afresh at a quiet moment. You play on meanwhile.
const SOON = 8 * 60e3, NOW = 100e3, AWAY = 10 * 60e3; // time left, in ms: swap when it's quiet, or whatever is going on
export const stay = {
  door: "", pass: "", seen: 0, until: Infinity, next: 5000, busy: false,
  open({ door, pass }) { Object.assign(this, { door, pass, seen: performance.now() }); },
  here() { this.seen = performance.now(); },
  // quiet: nothing is being worked on. lost: the server doesn't answer
  update(quiet, lost) {
    const t = performance.now(), left = this.until - t;
    if (!this.door || this.busy || t - this.seen > AWAY) return;
    if (left < NOW || (left < SOON && quiet)) this.tell("renew"); else if (t > this.next || (lost && t > this.next - 200e3)) this.tell("keep");
  },
  async tell(what) {
    this.busy = true;
    try {
      const r = await fetch(`${this.door}/api/door`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${this.pass}` }, body: JSON.stringify({ do: what }) });
      const t = performance.now();
      if (r.ok) { this.until = t + (await r.json()).left; this.next = t + 240e3; } else this.next = t + (r.status === 401 ? Infinity : 30e3);
    } catch { this.next = performance.now() + 20e3; }
    this.busy = false;
  },
};
