// The line to the server: what it's doing comes in as it happens, and what you
// ask for goes out, again and again until it has arrived.
export const link = {
  up: true, state: null, heard() {}, lost() {},
  open(first, heard, lost) {
    Object.assign(this, { state: first, heard, lost });
    const line = new EventSource("/events");
    line.onmessage = (e) => { this.state = JSON.parse(e.data); this.sound(true); this.heard(this.state); };
    line.onerror = () => this.sound(false);
  },
  sound(up) { if (up === this.up) return; this.up = up; clearTimeout(this.wait); if (up) this.lost(false); else this.wait = setTimeout(() => this.lost(true), 4000); },
  async send(what, body = {}) {
    for (let go = 0; ; go++) {
      try {
        const r = await fetch(`/api/${what}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        if (r.ok) return true;
        if (r.status < 500) return false;
      } catch { /* it'll be back */ }
      if (go > 6) return false;
      await new Promise((ok) => setTimeout(ok, 500 * 2 ** go));
    }
  },
};
