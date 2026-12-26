// The front door, with a stand-in for the sandbox it guards
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { makeDoor, setupLink } from "../door/door.mjs";
import { good, print } from "../pass.mjs";

const SECRET = "s".repeat(40), HOME = "https://door.example", AT = "https://sb-1.vercel.run", MIN = 60e3, PHRASE = "seven ducks in a row";
function stand({ tags = {}, status = "stopped", most = 45 * MIN } = {}) {
  const box = {
    tags, status, timeout: 45 * MIN, snapshotExpiration: 7, expiresAt: null, log: [], key: null, began: 0,
    domain: () => AT,
    async update(o) { box.log.push(`update ${Object.keys(o)}`); Object.assign(box, o); },
    async runCommand(c) { box.log.push("run"); if (box.status !== "running") { box.status = "running"; box.began = Date.now(); box.expiresAt = new Date(Date.now() + box.timeout); } box.key = c.env.BUILDER_KEY; },
    async stop() { box.log.push("stop"); box.status = "stopped"; box.key = null; box.expiresAt = null; },
    async extendTimeout(ms) { const to = box.expiresAt.getTime() + ms; if (to > box.began + most) throw new Error("max reached"); box.expiresAt = new Date(to); },
  };
  let cookie = "";
  const door = makeDoor({ find: async () => box, secret: SECRET, home: HOME, wait: async () => {}, look: async () => { if (!box.key) throw new Error("nobody there"); return new Response(print(box.key)); } });
  const ask = async (act, body = {}, headers = {}) => {
    const r = await door(new Request(`${HOME}/api/door`, { method: "POST", headers: { origin: HOME, cookie, ...headers }, body: JSON.stringify({ do: act, ...body }) })), set = r.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: r.status, head: r.headers, ...(await r.json()) };
  };
  const setup = () => setupLink(HOME, SECRET).split("=")[1];
  return { box, door, ask, setup, forget: () => (cookie = "") };
}

describe("the front door", () => {
  test("only the right link can choose the passphrase, and only once", async () => {
    const s = stand(), code = s.setup();
    assert.deepEqual([(await s.ask("state")).set, (await s.ask("set", { phrase: PHRASE })).status, (await s.ask("set", { phrase: PHRASE, code: "set.9999999999.x" })).status], [false, 403, 403]);
    assert.equal((await s.ask("set", { phrase: "short", code })).status, 400);
    assert.equal((await s.ask("set", { phrase: PHRASE, code })).status, 200);
    assert.deepEqual([(await s.ask("state")).in, (await s.ask("set", { phrase: "somebody else's words", code })).status], [true, 403]);
    assert.ok(!JSON.stringify(s.box.tags).includes("ducks"));
  });
  test("the passphrase lets you in, and nothing else does", async () => {
    const s = stand(); await s.ask("set", { phrase: PHRASE, code: s.setup() }); s.forget();
    assert.deepEqual([(await s.ask("state")).in, (await s.ask("wake")).status, (await s.ask("link")).status], [false, 401, 401]);
    assert.equal((await s.ask("in", { phrase: "seven ducks in a cow" })).status, 403);
    assert.equal((await s.ask("in", {})).status, 403);
    assert.equal((await s.ask("in", { phrase: ` ${PHRASE} ` })).status, 200);
    assert.equal((await s.ask("state")).in, true);
  });
  test("ten wrong tries shut it, but not for you", async () => {
    const s = stand(); await s.ask("set", { phrase: PHRASE, code: s.setup() });
    for (let i = 0; i < 10; i++) assert.equal((await s.ask("in", { phrase: `wrong number ${i}` }, { cookie: "" })).status, 403);
    assert.equal((await s.ask("in", { phrase: PHRASE }, { cookie: "" })).status, 429);
    assert.equal((await s.ask("wake")).status, 200); // still signed in from before
    s.box.tags.wrong = `10.${Date.now() - 61 * MIN}`;
    assert.equal((await s.ask("in", { phrase: PHRASE }, { cookie: "" })).status, 200);
  });
  test("waking starts the server once and gives a way in that it accepts", async () => {
    const s = stand(); await s.ask("set", { phrase: PHRASE, code: s.setup() });
    const { go } = await s.ask("wake"), u = new URL(go);
    assert.equal(u.origin, AT); assert.ok(good(s.box.key, "enter", u.searchParams.get("t")));
    await s.ask("wake"); assert.equal(s.box.log.filter((l) => l === "run").length, 1);
  });
  test("the headset's link signs it in", async () => {
    const s = stand(); await s.ask("set", { phrase: PHRASE, code: s.setup() });
    const { link } = await s.ask("link"); s.forget();
    assert.equal((await s.ask("in", { link: `${link.split("=")[1]}x` })).status, 403);
    assert.equal((await s.ask("in", { link: link.split("=")[1] })).status, 200);
    assert.equal((await s.ask("state")).in, true);
  });
  test("a new passphrase signs everyone out and stops the server", async () => {
    const s = stand(); await s.ask("set", { phrase: PHRASE, code: s.setup() }); await s.ask("wake");
    const old = s.box.key, at = s.box.tags.lock.split("."); s.box.tags.lock = `${at[0]}.${at[1]}.${Number(at[2]) - 5000}`; // as if it had been set a while ago
    s.forget(); assert.equal((await s.ask("set", { phrase: "a different set of words", code: s.setup() })).status, 200);
    assert.equal(s.box.status, "stopped"); await s.ask("wake"); assert.notEqual(s.box.key, old);
  });
  test("while you play it stays up, and it's swapped only when its time is nearly up", async () => {
    const s = stand(); await s.ask("set", { phrase: PHRASE, code: s.setup() }); await s.ask("wake");
    const { pass } = await import("../pass.mjs"), me = { origin: AT, authorization: `Bearer ${pass(s.box.key, "keep", 60)}` };
    assert.equal((await s.ask("keep", {}, { origin: AT })).status, 401);
    assert.equal((await s.ask("keep", {}, { ...me, origin: "https://sb-2.vercel.run" })).status, 401);
    assert.equal((await s.ask("wake", {}, me)).status, 404); // from there, only a sign of life
    s.box.expiresAt = new Date(Date.now() + 5 * MIN); s.box.began = Date.now() - 10 * MIN;
    const k = await s.ask("keep", {}, me); assert.ok(k.left > 11 * MIN); assert.equal(k.head.get("access-control-allow-origin"), AT);
    await s.ask("renew", {}, me); assert.ok(!s.box.log.includes("stop"));
    s.box.began = Date.now() - 41 * MIN; s.box.expiresAt = new Date(Date.now() + 4 * MIN);
    assert.ok((await s.ask("renew", {}, me)).left > 11 * MIN); assert.ok(s.box.log.includes("stop"));
  });
  test("a server that has stopped, or stopped answering, is started again", async () => {
    const s = stand(); await s.ask("set", { phrase: PHRASE, code: s.setup() }); await s.ask("wake");
    const { pass } = await import("../pass.mjs"), key = s.box.key, me = { origin: AT, authorization: `Bearer ${pass(key, "keep", 60)}` }, runs = () => s.box.log.filter((l) => l === "run").length;
    s.box.key = null; await s.ask("keep", {}, me); assert.equal(runs(), 1); // nobody noticed yet
    await s.ask("keep", { lost: true }, me); assert.deepEqual([runs(), s.box.key], [2, key]);
    await s.ask("keep", { lost: true }, me); assert.equal(runs(), 2); // it's the headset's connection, not the server
    await s.box.stop(); await s.ask("keep", {}, me); assert.deepEqual([runs(), s.box.key], [3, key]);
  });
  test("a guest can play while you're there, and that's all", async () => {
    const s = stand(); await s.ask("set", { phrase: PHRASE, code: s.setup() }); const { link } = await s.ask("invite"), token = link.split("=")[1]; s.forget();
    assert.equal((await s.ask("invite")).status, 401); assert.equal((await s.ask("visit")).status, 401); assert.equal((await s.ask("join", { link: `${token}x` })).status, 403);
    for (const act of ["in", "set"]) assert.equal((await s.ask(act, { link: token, code: token, phrase: "a guest's own words" })).status, 403);
    assert.equal((await s.ask("join", { link: token })).status, 200); const me = await s.ask("state"); assert.deepEqual([me.in, me.guest], [false, true]);
    for (const act of ["wake", "link", "invite", "second"]) assert.equal((await s.ask(act)).status, 401, act);
    assert.deepEqual([(await s.ask("visit")).wait, s.box.status], [true, "stopped"]); // it doesn't wake the server
    await s.box.runCommand({ env: { BUILDER_KEY: "x".repeat(40) } }); assert.equal((await s.ask("visit")).wait, true); await s.box.stop();
    const mine = stand(); mine.box.tags = s.box.tags; await mine.ask("in", { phrase: PHRASE }); await mine.ask("wake"); await s.box.runCommand({ env: { BUILDER_KEY: mine.box.key } });
    const u = new URL((await s.ask("visit")).go), t = u.searchParams.get("t"); assert.ok(good(s.box.key, "visit", t)); assert.ok(!good(s.box.key, "enter", t));
    assert.ok(good(mine.box.key, "visit", new URL((await mine.ask("second")).go).searchParams.get("t")));
  });
  test("nobody else's page can use it", async () => {
    const s = stand(); await s.ask("set", { phrase: PHRASE, code: s.setup() });
    assert.equal((await s.ask("wake", {}, { origin: "https://evil.example" })).status, 403);
    assert.equal((await s.door(new Request(`${HOME}/api/door`, { headers: { origin: HOME } }))).status, 405);
    assert.equal((await s.door(new Request(`${HOME}/api/door`, { method: "OPTIONS", headers: { origin: "https://evil.example" } }))).headers.get("access-control-allow-origin"), null);
  });
});
