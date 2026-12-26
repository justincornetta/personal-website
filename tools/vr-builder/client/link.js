// The line to the server: what it's doing comes in as it happens, and what you
// ask for goes out, again and again until it has arrived.
export const link = {
  up: true, state: null, heard() {}, lost() {},
  // guest: you're somebody's guest, so there's nothing to ask here. What you get to know comes in with live.js
  open(first, heard, lost, guest = false) { Object.assign(this, { state: first, heard, lost, guest }); if (!guest) this.listen(); },
  tell(state) { this.state = state; this.heard(state); },
  listen() {
    const line = new EventSource("/events");
    line.onmessage = (e) => { this.state = JSON.parse(e.data); this.sound(true); this.heard(this.state); };
    // It tries again by itself, unless somebody else answered in the server's place
    line.onerror = () => { this.sound(false); if (line.readyState === EventSource.CLOSED) setTimeout(() => this.listen(), 1500); };
  },
  sound(up) { if (up === this.up) return; this.up = up; clearTimeout(this.wait); if (up) this.lost(false); else this.wait = setTimeout(() => this.lost(true), 4000); },
  async send(what, body = {}) {
    if (this.guest) return false;
    for (let go = 0; ; go++) {
      try {
        const r = await fetch(`/api/${what}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        if (r.ok) return true;
        if (r.status < 500 && r.headers.has("x-builder")) return false; // it did arrive, and the answer is no
      } catch { /* it'll be back */ }
      if (go > 9) return false;
      await new Promise((ok) => setTimeout(ok, Math.min(8000, 500 * 2 ** go)));
    }
  },
};
