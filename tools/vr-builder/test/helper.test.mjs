// The helper on the server: versions, checks, requests, and who may come in.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { check, exportsOf } from "../check.mjs";
import { Claude } from "../claude.mjs";
import { History } from "../history.mjs";
import { page, starts } from "../page.mjs";
import { good, pass } from "../pass.mjs";
import { Workshop } from "../work.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = "gretchens-world-vr", FOLDER = `public/${GAME}`, REAL = resolve(HERE, "../../..", FOLDER), FAKE = join(HERE, "fake-claude.mjs");
const dirs = [], ends = [], three = exportsOf(readFileSync(join(REAL, "vendor/three.module.min.js"), "utf8"));
function copy() { // a development copy of its own for each test
  const repo = mkdtempSync(join(tmpdir(), "vrb-")); dirs.push(repo);
  mkdirSync(join(repo, "public")); cpSync(REAL, join(repo, FOLDER), { recursive: true });
  for (const a of [["init", "-q"], ["add", "-A"], ["-c", "user.name=t", "-c", "user.email=t@localhost", "commit", "-qm", "start"]]) execFileSync("git", a, { cwd: repo });
  return repo;
}
after(async () => { for (const e of ends) await e(); for (const d of dirs) rmSync(d, { recursive: true, force: true }); });
async function shop(env = {}, hear = null) {
  const repo = copy(), history = new History(repo, FOLDER, join(repo, "history.json"));
  Object.assign(process.env, { FAKE_FIX: "", FAKE_SIGNED_OUT: "", FAKE_LOG: join(repo, "asked.txt") }, env);
  await history.open();
  const claude = new Claude({ bin: FAKE, cwd: join(repo, FOLDER), prompt: "x", model: "sonnet", effort: "low" }), seen = [];
  const work = new Workshop({ history, claude, hear, game: GAME, three, file: join(repo, "work.json"), changed() { seen.push(work.view()); wake(); } });
  let wake = () => {};
  ends.push(() => { claude.quit(); return work.saving; });
  await work.open();
  const until = async (ok) => { for (const end = Date.now() + 15000; !ok(work.view()); ) { assert.ok(Date.now() < end, `still ${JSON.stringify(work.view())}`); await new Promise((r) => { wake = r; setTimeout(r, 200); }); } return work.view(); };
  return { repo, history, claude, work, seen, until, idle: async () => { await work.speech; return until((v) => !v.busy && !v.waiting); }, read: (f) => readFileSync(join(repo, FOLDER, f), "utf8"), asked: () => readFileSync(join(repo, "asked.txt"), "utf8") };
}
let n = 0; const ask = (text, more = {}) => ({ id: `r${++n}`, text, where: "the friendly town", marks: [], images: [], ...more });

describe("the check", () => {
  const files = new Map(); before(async () => { const repo = copy(), h = new History(repo, FOLDER, join(repo, "h.json")); await h.open(); for (const [p, t] of await h.draft()) files.set(p, t); });
  const broken = (f, a, b) => { const s = files.get(f); assert.ok(s.includes(a), `${f} has ${a}`); return check(new Map(files).set(f, s.replace(a, b)), GAME, three); };
  test("finds nothing wrong with the game as it is", () => assert.deepEqual(check(files, GAME, three), []));
  test("finds bad syntax, with the line", () => { const [s] = broken("main.js", "const scene = ", "const scene = = "); assert.equal(s.file, "main.js"); assert.ok(s.line > 5 && s.fatal); });
  test("finds a name nobody defined", () => assert.match(broken("main.js", "scene.add(rig)", "scene.add(rigg)")[0].what, /rigg isn't defined/));
  test("finds an import that isn't there", () => assert.match(broken("pals.js", "import { Sound } from", "import { Sound, Nope } from")[0].what, /Nope/));
  test("finds a file that isn't there", () => assert.match(broken("main.js", "./gate.js", "./gates.js")[0].what, /doesn't exist/));
  test("finds something three.js hasn't got", () => assert.match(broken("main.js", "new THREE.Scene", "new THREE.Scenery")[0].what, /three.js has no Scenery/));
});

describe("versions", () => {
  test("undo and redo come back to the very same version", async () => {
    const s = await shop(), start = s.history.now.id;
    s.work.ask(ask("replace [Gretchen's World] with [Snow World] in index.html")); await s.idle();
    const changed = s.history.now.id;
    assert.notEqual(changed, start); assert.match(s.read("index.html"), /Snow World/);
    await s.work.undo(); assert.equal(s.history.now.id, start); assert.doesNotMatch(s.read("index.html"), /Snow World/);
    await s.work.redo(); assert.equal(s.history.now.id, changed);
    assert.match(String((await s.history.files(changed)).get("index.html")), /Snow World/);
    assert.doesNotMatch(String((await s.history.files(start)).get("index.html")), /Snow World/);
   
  });
  test("remembers the steps after a restart", async () => {
    const s = await shop(); s.work.ask(ask("replace [Gretchen's World] with [Snow World] in index.html")); await s.idle();
    const again = new History(s.repo, FOLDER, join(s.repo, "history.json")); await again.open();
    assert.equal(again.list.length, 2); assert.ok(again.canUndo); assert.equal(again.now.id, s.history.now.id);
  });
  test("undo takes out files that a change added", async () => {
    const s = await shop(); s.work.ask(ask("replace [./gate.js] with [./gate.js] in main.js")); await s.idle();
    execFileSync("sh", ["-c", `echo 'export const a = 1;' > ${join(s.repo, FOLDER, "extra.js")}`]);
    assert.ok(await s.history.keep("add a file", "Added.")); await s.history.go(-1);
    assert.throws(() => s.read("extra.js")); await s.history.go(1); assert.match(s.read("extra.js"), /a = 1/);
  });
});

describe("requests", () => {
  test("a change becomes a version, with what was said and answered", async () => {
    const s = await shop(); s.work.ask(ask("replace [68, 1,] with [70, 1,] in main.js answer [Wider now.]", { marks: [{ name: "Yeti", held: 1.2, facts: ["Made at pals.js:22"] }], names: ["Yeti", "Earl"] }));
    const v = await s.idle(); assert.equal(v.phase, "done"); assert.equal(v.text, "Wider now."); assert.match(v.now.say, /70/);
    assert.match(s.asked(), /Pointed at 1: Yeti \(for 1\.2 s\)\n- Made at pals\.js:22/); assert.match(s.asked(), /- main\.js \(\d+ lines\)/); assert.match(s.asked(), /Yeti, Earl/);
  });
  test("an answer without a change leaves the version alone", async () => { const s = await shop(), id = s.history.now.id; s.work.ask(ask("answer [Which one?]")); const v = await s.idle(); assert.equal(v.phase, "said"); assert.equal(v.now.id, id); });
  test("the same request sent twice counts once", async () => { const s = await shop(), r = ask("replace [68, 1,] with [70, 1,] in main.js"); s.work.ask(r); s.work.ask(r); await s.idle(); assert.equal(s.history.list.length, 2); });
  test("Claude can go on editing after an undo", async () => {
    const s = await shop(); s.work.ask(ask("replace [68, 1,] with [70, 1,] in main.js")); await s.idle(); await s.work.undo();
    s.work.ask(ask("replace [68, 1,] with [72, 1,] in main.js")); const v = await s.idle();
    assert.equal(v.phase, "done", v.text); assert.match(s.read("main.js"), /72, 1,/);
  });
  test("two requests in a row become two versions", async () => { const s = await shop(); s.work.ask(ask("replace [68, 1,] with [70, 1,] in main.js")); s.work.ask(ask("replace [70, 1,] with [72, 1,] in main.js")); await s.until((v) => v.now.say.includes("[72") && !v.busy); assert.equal(s.history.list.length, 3); });
  test("broken code goes back to Claude before you see it", async () => {
    const s = await shop({ FAKE_FIX: JSON.stringify([["scene.add(rigg)", "scene.add(rig)"]].map((q) => [...q, "main.js"])) });
    s.work.ask(ask("replace [scene.add(rig)] with [scene.add(rigg)] in main.js then replace [68, 1,] with [70, 1,] in main.js")); const v = await s.idle();
    assert.equal(v.phase, "done"); assert.match(s.asked(), /main\.js:\d+ rigg isn't defined/); assert.match(s.read("main.js"), /scene\.add\(rig\)/); assert.ok(s.seen.some((q) => q.text === "Fixing a slip"));
  });
  test("code that stays broken is dropped", async () => { const s = await shop(), id = s.history.now.id; s.work.ask(ask("replace [const scene = ] with [const scene = = ] in main.js")); const v = await s.idle(); assert.equal(v.phase, "failed"); assert.equal(v.now.id, id); assert.ok(v.retry); assert.equal(await s.history.dirty(), false); });
  test("a crash in the headset gets fixed", async () => {
    const s = await shop({ FAKE_FIX: JSON.stringify([["null.boom", "1"]].map((q) => [...q, "main.js"])) });
    s.work.ask(ask("replace [68, 1,] with [null.boom, 1,] in main.js")); const v = await s.idle(); assert.equal(v.phase, "done");
    await s.work.broke({ id: v.now.id, error: "TypeError: nope\n at main.js:25", fatal: true }); const w = await s.idle();
    assert.equal(w.phase, "done"); assert.notEqual(w.now.id, v.now.id); assert.match(s.asked(), /TypeError: nope/);
  });
  test("a crash that can't be fixed is taken out", async () => { const s = await shop(), id = s.history.now.id; s.work.ask(ask("replace [68, 1,] with [null.boom, 1,] in main.js")); const v = await s.idle(); await s.work.broke({ id: v.now.id, error: "TypeError", fatal: true }); const w = await s.idle(); assert.equal(w.phase, "failed"); assert.equal(w.now.id, id); });
  test("stop leaves nothing behind", async () => { const s = await shop(), id = s.history.now.id; s.work.ask(ask("replace [68, 1,] with [70, 1,] in main.js take 5000 ms")); await s.until((v) => v.text === "Making the change"); await s.work.stop(); const v = await s.idle(); assert.equal(v.now.id, id); assert.equal(await s.history.dirty(), false); assert.match(v.text, /Stopped/); s.work.ask(ask("replace [68, 1,] with [71, 1,] in main.js")); assert.equal((await s.idle()).phase, "done"); });
  test("a request survives a restart of the server", async () => {
    const s = await shop(); s.work.ask(ask("replace [68, 1,] with [70, 1,] in main.js take 1500 ms")); await s.until((v) => v.text === "Making the change"); const old = s.claude.child; s.claude.child = null; s.work.current = {}; old.kill(); // as if the power went
    const h = new History(s.repo, FOLDER, join(s.repo, "history.json")); await h.open();
    const c = new Claude({ bin: FAKE, cwd: join(s.repo, FOLDER), prompt: "x", model: "sonnet", effort: "low", session: { id: "lost", tokens: 1, at: Date.now(), by: "sonnet low" } }), w = new Workshop({ history: h, claude: c, hear: null, game: GAME, three, file: join(s.repo, "work.json"), changed() {} });
    ends.push(() => { c.quit(); return w.saving; }); await w.open(); for (let i = 0; i < 100 && (w.current || w.queue.length); i++) await new Promise((r) => setTimeout(r, 100));
    assert.equal(w.view().phase, "done"); assert.equal(h.list.length, 2);
  });
  test("another model or effort starts a new conversation", () => {
    const was = { id: "a", tokens: 1, at: Date.now(), by: "sonnet low" }, open = (model, effort) => new Claude({ bin: FAKE, cwd: HERE, prompt: "x", model, effort, session: was });
    assert.equal(open("sonnet", "low").session, was); assert.equal(open("sonnet", "low").fresh, false);
    for (const c of [open("opus", "low"), open("sonnet", "medium")]) { assert.equal(c.session.id, null); assert.ok(c.fresh); }
  });
  test("another folder can be looked at, but not changed", () => {
    const args = (look) => new Claude({ bin: FAKE, cwd: HERE, prompt: "x", model: "sonnet", effort: "low", look }).args, some = args("/srv/also"), no = some.slice(some.indexOf("--disallowedTools") + 1, some.indexOf("--model"));
    assert.equal(some[some.indexOf("--add-dir") + 1], "/srv/also"); assert.deepEqual(no, ["Edit(vendor/**)", "Write(vendor/**)", "Edit(//srv/also/**)", "Write(//srv/also/**)"]);
    assert.ok(!args().includes("--add-dir")); assert.ok(args().includes("Edit(vendor/**)"));
  });
  test("says plainly when Claude's limit is reached, and can try again", async () => { const s = await shop(); s.work.ask(ask("say limit")); const v = await s.idle(); assert.match(v.text, /plan's limit for now\. It resets 5pm/); assert.ok(v.retry); });
  test("notices when nobody is signed in", async () => { const s = await shop({ FAKE_SIGNED_OUT: "1" }); assert.equal(s.work.view().login.in, false); s.work.ask(ask("hello")); const v = await s.idle(); assert.match(v.text, /isn't signed in/); });
  test("a recording becomes words", async () => { const s = await shop({}, async (wav) => `answer [${wav.length} bytes]`); s.work.ask({ id: "a", audio: Buffer.alloc(100).toString("base64"), marks: [], images: [] }); assert.equal(s.work.view().hearing, 1); const v = await s.until((w) => w.phase === "said"); assert.equal(v.text, "100 bytes"); assert.equal(v.hearing, 0); });
});

describe("who may come in", () => {
  const key = "k".repeat(40);
  test("a pass can't be changed, used for something else, or used late", () => { const p = pass(key, "in", 60); assert.ok(good(key, "in", p)); assert.ok(!good(key, "enter", p)); assert.ok(!good("x".repeat(40), "in", p)); assert.ok(!good(key, "in", p.replace(/\d+/, (n) => Number(n) + 9999))); assert.ok(!good(key, "in", pass(key, "in", -1))); assert.ok(!good(key, "in", undefined)); });
  test("the server only answers someone with a pass", async () => {
    const repo = copy(), port = 20000 + (process.pid % 20000), at = `http://127.0.0.1:${port}`;
    const p = spawn(process.execPath, [join(HERE, "../server.mjs"), "--repo", repo, "--port", String(port), "--claude", FAKE], { env: { ...process.env, FAKE_SIGNED_OUT: "", BUILDER_KEY: key, BUILDER_DOOR: "https://door.example" }, stdio: ["ignore", "pipe", "inherit"] });
    await new Promise((r) => p.stdout.once("data", r));
    try {
      const get = (path, o = {}) => fetch(at + path, { redirect: "manual", ...o });
      assert.equal((await get("/up")).status, 200);
      for (const path of ["/events", "/builder/three.js", `/${GAME}/main.js`]) assert.equal((await get(path)).status, 401, path);
      const home = await get("/"); assert.equal(home.status, 303); assert.equal(home.headers.get("location"), "https://door.example");
      assert.equal((await get("/enter?t=nope")).headers.get("set-cookie"), null);
      const cookie = (await get(`/enter?t=${pass(key, "enter", 60)}`)).headers.get("set-cookie").split(";")[0], ok = { headers: { cookie } };
      const html = await (await get("/", ok)).text(), id = JSON.parse(/type="application\/json">(.*?)<\/script>/.exec(html)[1]).state.now.id;
      const game = await (await get(`/v/${id}/`, ok)).text(); assert.match(game, /parent\.vrb\.boot/); assert.match(game, /"three":"\/builder\/three\.js"/); assert.doesNotMatch(game, /<script type="module" src/);
      assert.match(await (await get(`/v/${id}/${GAME}/main.js`, ok)).text(), /Gretchen's World VR/);
      assert.match(await (await get("/builder/three.js", ok)).text(), /WebGLRenderer.*parent\.vrb\.three/s);
      assert.equal((await get(`/v/${"0".repeat(40)}/`, ok)).status, 404); assert.equal((await get("/../package.json", ok)).status, 404);
      const post = (origin) => get("/api/undo", { method: "POST", body: "{}", headers: { cookie, ...(origin ? { origin } : {}) } });
      assert.equal((await post()).status, 403); assert.equal((await post("https://evil.example")).status, 403); assert.equal((await post(`https://127.0.0.1:${port}`)).status, 200);
    } finally { p.kill(); }
  });
  test("a page that lost its script or import map doesn't count", () => { const html = readFileSync(join(REAL, "index.html"), "utf8"); assert.ok(starts(html)); assert.ok(!starts(html.replace('type="module" src', 'type="module" data-src'))); assert.match(page(html, { id: "1".repeat(40), game: GAME, files: new Map([["main.js", ""], ["vendor/three.module.min.js", ""]]) }), /\/v\/1{40}\/gretchens-world-vr\/main\.js/); });
});
