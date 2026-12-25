// The front door. The server that builder mode runs on sleeps when nobody's
// there, so something small has to be up all the time: it checks that it's you,
// wakes the server and sends you in.
//
// You choose a passphrase the first time, with a link that only you were given.
// It isn't kept anywhere. What's kept, as a tag on the sandbox, is a scrypt hash
// of it, and that's no use without DOOR_SECRET. Every key here comes from those
// two together, so a new passphrase signs everyone out.
import { createHmac, randomBytes, scrypt as scryptLater, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { good, pass, print } from "../pass.mjs";

const scrypt = promisify(scryptLater), MIN = 60e3, DAY = 86400;
const PORT = 8080, WEEK = 7 * DAY, WRONG = 10, SHUT = 60 * MIN; // after ten wrong guesses it's shut for an hour
const SHORT = 15 * MIN, ENOUGH = 12 * MIN; // how long the server stays up by itself, and what a sign of life gets it
const hash = async (secret, phrase, salt) => (await scrypt(createHmac("sha256", secret).update(phrase.normalize("NFKC").trim()).digest(), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64e6 })).toString("base64url");
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
class No extends Error { constructor(status, say) { super(say); this.status = status; } }

// The link for choosing a passphrase. It works once, within a week
export const setupLink = (home, secret) => `${home}/#set=${pass(secret, "set", WEEK)}`;

// find: gets the sandbox, without waking it. secret: DOOR_SECRET. home: this
// page's own address. signIn: how to sign in to Claude Code on the server, shown
// when that has run out. look: fetch, or a stand-in for tests
export function makeDoor({ find, secret, home, signIn = "", look = fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  if (!secret || secret.length < 32) throw new Error("DOOR_SECRET is missing or too short.");
  const lock = (box) => (box.tags || {}).lock || "", keyOf = (box, what) => createHmac("sha256", secret).update(`${what}:${lock(box)}`).digest("hex");
  const inside = (box, cookie) => !!lock(box) && !!good(keyOf(box, "door"), "in", (/(?:^|;\s*)__Host-door=([\w.-]+)/.exec(cookie) || [])[1]);
  const letIn = (box) => `__Host-door=${pass(keyOf(box, "door"), "in", 180 * DAY)}; Path=/; Max-Age=${180 * DAY}; HttpOnly; Secure; SameSite=Lax`;
  // Somebody you invited. They can go in and play while you're there, and that's all
  const invited = (box, cookie) => !!lock(box) && !!good(keyOf(box, "door"), "guest", (/(?:^|;\s*)__Host-guest=([\w.-]+)/.exec(cookie) || [])[1]);
  const seat = (box) => `${box.domain(PORT)}/enter?t=${pass(keyOf(box, "server"), "visit", 120)}`;
  const up = async (at, key) => { try { const r = await look(`${at}/up`, { signal: AbortSignal.timeout(4000) }); return r.ok && (await r.text()) === print(key); } catch { return false; } };

  // Wake the server, if it isn't up already, and wait until it answers
  async function wake(box) {
    const key = keyOf(box, "server"), at = box.domain(PORT);
    if (box.status !== "running" || !((await up(at, key)) || (await up(at, key)))) {
      if (box.timeout !== SHORT || box.snapshotExpiration !== 0) await box.update({ timeout: SHORT, snapshotExpiration: 0 });
      await box.runCommand({ cmd: "sh", args: ["builder/tools/vr-builder/start.sh"], env: { BUILDER_KEY: key, BUILDER_DOOR: home, BUILDER_SIGN_IN: signIn }, detached: true });
      for (let i = 0; !(await up(at, key)); i++) { if (i > 80) throw new No(504, "The server didn't start. Try again in a minute."); await wait(400); }
    }
    await stay(box);
    return `${at}/enter?t=${pass(key, "enter", 120)}`;
  }
  // Give it more time, as far as the plan allows. Returns how much is left
  async function stay(box) {
    const left = () => (box.expiresAt ? box.expiresAt.getTime() - Date.now() : 0);
    if (left() < ENOUGH) await box.extendTimeout(ENOUGH - left()).catch(() => {}); // it's had all it can get
    return Math.max(0, left());
  }
  async function guess(box, right) {
    const [n, since] = ((box.tags || {}).wrong || "0.0").split(".").map(Number), late = Date.now() - since > SHUT;
    if (n >= WRONG && !late) throw new No(429, "Too many wrong tries. Wait an hour, then try again.");
    if (await right()) { if (n) await box.update({ tags: { lock: lock(box) } }); return; }
    await box.update({ tags: { lock: lock(box), wrong: `${late ? 1 : n + 1}.${late || !n ? Date.now() : since}` } });
    await wait(600);
    throw new No(403, "That isn't it. Try again.");
  }

  const ACTIONS = {
    state: async (box, b, me) => ({ set: !!lock(box), in: me.in, guest: me.guest }),
    // Choose the passphrase. A link made before the last time doesn't work again
    async set(box, { code, phrase }) {
      const until = good(secret, "set", code), [, , at] = lock(box).split(".");
      if (!until || (until - WEEK) * 1000 <= Number(at || 0)) throw new No(403, "This link has been used or is too old. Ask Claude for a new one.");
      if (typeof phrase !== "string" || phrase.trim().length < 12 || phrase.length > 200) throw new No(400, "Make it at least 12 characters. A few words in a row work well.");
      const salt = randomBytes(16).toString("base64url");
      await box.update({ tags: { lock: `${salt}.${await hash(secret, phrase, salt)}.${Date.now()}` } });
      if (box.status === "running") await box.stop(); // whoever was in there isn't any more
      const now = await find();
      return { cookie: letIn(now) };
    },
    async in(box, { phrase, link }) {
      if (!lock(box)) throw new No(409, "There's no passphrase yet. Use the link Claude gave you.");
      if (link) { if (!good(keyOf(box, "door"), "link", link)) throw new No(403, "That link is too old. Send it again."); return { cookie: letIn(box) }; }
      const [salt, was] = lock(box).split(".");
      await guess(box, async () => typeof phrase === "string" && phrase.length <= 200 && same(await hash(secret, phrase, salt), was));
      return { cookie: letIn(box) };
    },
    // A way in for the headset, so you needn't type there. It works for ten minutes
    link: async (box, b, me) => { me.must(); return { link: `${home}/#in=${pass(keyOf(box, "door"), "link", 600)}` }; },
    wake: async (box, b, me) => { me.must(); return { go: await wake(box) }; },
    // An invitation for somebody to play with you. It works for a week, any number of times
    invite: async (box, b, me) => { me.must(); return { link: `${home}/#join=${pass(keyOf(box, "door"), "join", WEEK)}` }; },
    async join(box, { link }) {
      const until = !!lock(box) && good(keyOf(box, "door"), "join", link), secs = Math.floor(until - Date.now() / 1000);
      if (!until) throw new No(403, "This invitation is too old. Ask for a new one.");
      return { cookie: `__Host-guest=${pass(keyOf(box, "door"), "guest", secs)}; Path=/; Max-Age=${secs}; HttpOnly; Secure; SameSite=Lax` };
    },
    // A guest doesn't wake the server. It has to be up already, because you're playing
    async visit(box, b, me) { if (!me.guest) throw new No(401, "You need an invitation for this. Ask for a new link."); return box.status === "running" && (await up(box.domain(PORT), keyOf(box, "server"))) ? { go: seat(box) } : { wait: true }; },
    // The second player, on a computer where you're signed in
    second: async (box, b, me) => { me.must(); await wake(box); return { go: seat(box) }; },
    // From builder mode's page while you play: a sign of life. If the server has
    // gone to sleep after all, or doesn't answer that page, this gets it going again
    async keep(box, b, me) { me.pass(); if (box.status !== "running" || b.lost) await wake(box); return { left: await stay(box) }; },
    // The free plan stops a server after 45 minutes. So stop it at a quiet
    // moment, which saves everything, and start it again straight away
    async renew(box, b, me) { me.pass(); if (box.status === "running" && (await stay(box)) < ENOUGH - MIN) { await box.stop(); box = await find(); } await wake(box); return { left: await stay(box) }; },
  };
  return async function door(req) {
    const from = req.headers.get("origin") || "", guest = /^https:\/\/[\w-]+\.vercel\.run$/.test(from), head = { "content-type": "application/json", "cache-control": "no-store", ...(guest ? { "access-control-allow-origin": from, "access-control-allow-headers": "authorization, content-type", "access-control-max-age": "86400", vary: "origin" } : {}) };
    const out = (status, body, more = {}) => new Response(JSON.stringify(body), { status, headers: { ...head, ...more } });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: head });
    try {
      if (req.method !== "POST") throw new No(405, "No.");
      if (!guest && from !== home) throw new No(403, "Not from here.");
      const b = await req.json().catch(() => ({})), act = Object.hasOwn(ACTIONS, b.do) && ACTIONS[b.do];
      if (!act || (guest && b.do !== "keep" && b.do !== "renew")) throw new No(404, "There's no such thing.");
      const box = await find(), here = !guest && inside(box, req.headers.get("cookie") || "");
      const me = {
        in: here, guest: !guest && invited(box, req.headers.get("cookie") || ""),
        must() { if (!here) throw new No(401, "Sign in first."); },
        pass() { if (from !== box.domain(PORT) || !lock(box) || !good(keyOf(box, "server"), "keep", (req.headers.get("authorization") || "").replace(/^Bearer /, ""))) throw new No(401, "Come in through the front door again."); },
      };
      const { cookie, ...answer } = await act(box, b, me);
      return out(200, answer, cookie ? { "set-cookie": cookie } : {});
    } catch (e) {
      if (e instanceof No) return out(e.status, { error: e.message });
      console.error(e);
      const why = String((e && e.message) || e), spent = /quota|limit|exceed|402/i.test(why);
      return out(spent ? 402 : 500, { error: spent ? "This month's free server time may be used up. It starts again next month." : "The server couldn't be reached. Try again in a minute." });
    }
  };
}
