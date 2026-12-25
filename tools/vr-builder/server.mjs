#!/usr/bin/env node
// Builder mode: play the game in the headset and change it while you're in it.
//
// This runs on a small server of your own (see README.md). It serves a
// development copy of the game, passes what you say and point at to Claude
// Code, and hands each new version back to the headset. Nothing it does reaches
// the public site.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { exportsOf } from "./check.mjs";
import { Claude } from "./claude.mjs";
import { History } from "./history.mjs";
import { Live } from "./live.mjs";
import { page } from "./page.mjs";
import { good, pass, print } from "./pass.mjs";
import { Workshop } from "./work.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), text = { type: "string" };
const { values: opt } = parseArgs({ options: { game: { ...text, default: "gretchens-world-vr" }, repo: { ...text, default: resolve(HERE, "../..") }, data: text, port: { ...text, default: "8080" }, model: { ...text, default: "claude-opus-5-6" }, effort: { ...text, default: "medium" }, claude: { ...text, default: "claude" }, speech: text, look: text } });
if (!/^[a-z0-9-]+$/.test(opt.game)) throw new Error("--game is the name of a folder in public/");
const GAME = opt.game, FOLDER = `public/${GAME}`, REPO = resolve(opt.repo), DATA = resolve(opt.data || join(REPO, ".vr-builder"));
if (!existsSync(join(REPO, FOLDER, "index.html"))) throw new Error(`There's no game at ${join(REPO, FOLDER)}`);
mkdirSync(DATA, { recursive: true, mode: 0o700 });
const LOOK = opt.look && existsSync(opt.look) ? resolve(opt.look) : ""; // other things of yours that Claude may look at

/* ------------------------------------------------------------- who may come in */
// The front door (door/) checks that it's you, then sends you here with a pass
// signed with a key that only the two of them know. Without a key, this only
// listens to its own computer.
const KEY = process.env.BUILDER_KEY || "", DOOR = process.env.BUILDER_DOOR || "", SIGN_IN = process.env.BUILDER_SIGN_IN || "claude auth login"; // SIGN_IN: what to type to sign in to Claude Code here
if (KEY && KEY.length < 32) throw new Error("BUILDER_KEY is too short to be safe.");
// Somebody you invited has a pass of another kind. It opens the game and nothing
// else. With both, you're a guest: that's what this computer was last used for.
const cookie = (req, name) => (new RegExp(`(?:^|;\\s*)${name}=([\\w.-]+)`).exec(req.headers.cookie || "") || [])[1];
const role = (req) => (KEY ? (good(KEY, "guest", cookie(req, "__Host-guest")) ? "guest" : good(KEY, "in", cookie(req, "__Host-builder")) ? "owner" : null) : cookie(req, "guest") ? "guest" : "owner");
const origin = (req) => (KEY ? `https://${req.headers.host}` : `http://${req.headers.host}`);

/* ------------------------------------------------------------- the work */
const keep = (name) => join(DATA, `${name}-${GAME}.json`), read = (f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };
const history = new History(REPO, FOLDER, keep("history"));
await history.open();
const threeFile = (await history.files(history.now.id)).get("vendor/three.module.min.js");
if (!threeFile) throw new Error("The game has no vendor/three.module.min.js");
const three = exportsOf(String(threeFile));
let hear = null;
if (opt.speech) hear = await (await import(opt.speech.endsWith(".mjs") ? pathToFileURL(resolve(opt.speech)).href : "./speech.mjs")).open(resolve(opt.speech)).catch((e) => { console.error("Speech didn't start:", e.message); return null; });
const brief = [readFileSync(join(HERE, "prompt.md"), "utf8"), LOOK && readFileSync(join(HERE, "also.md"), "utf8").replaceAll("LOOK", () => LOOK)].filter(Boolean).join("\n");
const claude = new Claude({ bin: opt.claude, cwd: join(REPO, FOLDER), prompt: brief, look: LOOK, model: opt.model, effort: opt.effort, session: read(keep("claude")), onSession: (s) => writeFileSync(keep("claude"), JSON.stringify(s)) });
const watchers = new Set();
let checked = Date.now(); // when we last looked if Claude Code is signed in
const work = new Workshop({ history, claude, hear, game: GAME, three, file: keep("work"), changed() { const line = `data: ${JSON.stringify(work.view())}\n\n`; for (const w of watchers) w.write(line); live.changed(); } });
const ACTIONS = { ask: (b) => work.ask(b), retry: () => work.retry(), stop: () => work.stop(), undo: () => work.undo(), redo: () => work.redo(), broke: (b) => work.broke(b), grant: (b) => live.settle(b.id, true), dismiss: (b) => live.settle(b.id, false) };

/* ------------------------------------------------------------- pages and files */
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".ttf": "font/ttf", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".ogg": "audio/ogg", ".wasm": "application/wasm", ".glb": "model/gltf-binary" };
const ZIP = /^(text|image\/svg|application\/json|font\/ttf)/, zips = new Map();
// The page may only load from, and talk to, this server and the front door. So
// nothing in the game can fetch from or send to anywhere else.
const SAFE = { "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "SAMEORIGIN", "x-builder": "1", "x-robots-tag": "noindex", "content-security-policy": `default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' ${DOOR}; frame-ancestors 'self'; form-action 'self'; base-uri 'none'` };
const FOREVER = { "cache-control": "private, max-age=31536000, immutable" }, FRESH = { "cache-control": "no-cache" };
function send(req, res, code, body, type = "text/plain; charset=utf-8", head = {}) {
  let data = Buffer.from(body);
  const all = { ...SAFE, "cache-control": "no-store", "content-type": type, ...head };
  if (code === 200 && all["cache-control"] !== "no-store") {
    const tag = createHash("sha1").update(data).digest("base64url");
    all.etag = `"${tag}"`;
    if (req.headers["if-none-match"] === all.etag) { delete all["content-type"]; res.writeHead(304, all); return res.end(); }
    if (ZIP.test(type) && data.length > 600 && /\bgzip\b/.test(req.headers["accept-encoding"] || "")) { if (zips.size > 400) zips.clear(); if (!zips.has(tag)) zips.set(tag, gzipSync(data)); data = zips.get(tag); all["content-encoding"] = "gzip"; all.vary = "accept-encoding"; }
  }
  all["content-length"] = data.length;
  res.writeHead(code, all); res.end(req.method === "HEAD" ? undefined : data);
}
const body = (req, max) => new Promise((ok, no) => { const parts = []; let n = 0; req.on("data", (d) => { n += d.length; if (n > max) { no(new Error("That's too big.")); req.destroy(); } else parts.push(d); }); req.on("end", () => ok(Buffer.concat(parts).toString("utf8"))); req.on("error", no); });
const own = (name) => readFileSync(join(HERE, "client", name));

async function answer(req, res) {
  const url = new URL(req.url, "http://x"), path = decodeURIComponent(url.pathname), out = (...a) => send(req, res, ...a);
  if (path === "/up") return out(200, KEY ? print(KEY) : "ok");
  if (path === "/sw.js") return out(200, own("sw.js").toString().replace("DOOR", () => JSON.stringify(DOOR)), TYPES[".js"], FRESH);
  if (path === "/enter") {
    const t = url.searchParams.get("t"), safe = "Path=/; HttpOnly; Secure; SameSite=Lax", days = 3 * 86400;
    if (!KEY) return out(303, "", undefined, { location: "/", "set-cookie": `guest=${url.searchParams.has("guest") ? "1; Path=/" : "; Path=/; Max-Age=0"}` }); // to try it out by yourself: /enter?guest
    const as = good(KEY, "enter", t) ? ["builder", "in", "guest"] : good(KEY, "visit", t) ? ["guest", "guest", "builder"] : null;
    if (!as) return out(303, "", undefined, { location: DOOR || "/" });
    return out(303, "", undefined, { location: "/", "set-cookie": [`__Host-${as[0]}=${pass(KEY, as[1], days)}; Max-Age=${days}; ${safe}`, `__Host-${as[2]}=; Max-Age=0; ${safe}`] });
  }
  const who = role(req), guest = who === "guest";
  if (!who) return path === "/" && DOOR ? out(303, "", undefined, { location: DOOR }) : out(401, "You need to come in through the front door.");
  if (req.method === "POST") {
    if (guest || req.headers.origin !== origin(req)) return out(403, "Not from here.");
    const act = path.startsWith("/api/") && Object.hasOwn(ACTIONS, path.slice(5)) ? ACTIONS[path.slice(5)] : null;
    if (!act) return out(404, "There's no such thing.");
    await act(JSON.parse((await body(req, 12e6)) || "{}"));
    return out(200, "{}", TYPES[".json"]);
  }
  if (req.method !== "GET" && req.method !== "HEAD") return out(405, "No.");

  if (path === "/") {
    const boot = JSON.stringify(guest ? { game: GAME, guest, door: "", pass: "", signIn: "", state: live.brief() } : { game: GAME, door: DOOR, pass: KEY ? pass(KEY, "keep", 86400) : "", signIn: SIGN_IN, state: work.view() }).replace(/</g, "\\u003c");
    return out(200, own("index.html").toString().replaceAll("GAME", GAME).replace("BOOT", () => boot), TYPES[".html"]);
  }
  if (path === "/events") {
    if (guest) return out(403, "Not for guests.");
    res.writeHead(200, { ...SAFE, "content-type": "text/event-stream", "cache-control": "no-store", "x-accel-buffering": "no" });
    res.write(`retry: 1000\ndata: ${JSON.stringify(work.view())}\n\n`);
    watchers.add(res);
    const beat = setInterval(() => res.write(":\n\n"), 15000);
    res.on("close", () => { clearInterval(beat); watchers.delete(res); });
    return;
  }
  // What each version gets when it imports three.js: names from the shared copy
  if (path === "/builder/three.js") return out(200, `export const { ${three.join(", ")} } = parent.vrb.three(window);\n`, TYPES[".js"], FRESH);
  const mine = /^\/builder\/([a-z]+\.(?:js|css))$/.exec(path);
  if (mine && existsSync(join(HERE, "client", mine[1]))) return out(200, own(mine[1]), TYPES[extname(mine[1])], FRESH);
  // Scripts come from an exact version. Fonts, pictures and the like, from the latest.
  const v = /^\/v\/([0-9a-f]{40})\/(.*)$/.exec(path), file = v ? v[2] : path.slice(1), id = v ? v[1] : history.now.id;
  const files = await history.files(id).catch(() => null);
  if (!files) return out(404, "There's no such version.");
  if (v && !file) return out(200, page(String(files.get("index.html")), { id, game: GAME, files }), TYPES[".html"]);
  const data = file.startsWith(`${GAME}/`) && files.get(file.slice(GAME.length + 1));
  if (!data) return out(404, "Not found.");
  return out(200, data, TYPES[extname(file)] || "application/octet-stream", v || /\/(vendor|fonts)\//.test(file) ? FOREVER : FRESH);
}

const server = createServer((req, res) => answer(req, res).catch((e) => { console.error(e); if (res.headersSent) res.end(); else send(req, res, 500, "Something went wrong."); }));
// What you're called above your head: the first line of a file called "name", if there is one
const host = (() => { try { return readFileSync(join(DATA, "name"), "utf8").split("\n")[0]; } catch { return ""; } })();
const live = new Live({ server, who: (req) => (req.headers.origin === origin(req) ? role(req) : null), view: () => work.view(), files: async () => new Set((await history.files(history.now.id)).keys()), hear, ask: (b) => work.ask(b), file: keep("wishes"), host });
server.listen(Number(opt.port), KEY ? "0.0.0.0" : "127.0.0.1", () => console.log(`Builder mode is on, port ${server.address().port}. Speech: ${hear ? "yes" : "no"}.`));
await work.open();
setInterval(() => { if (watchers.size && (!work.login.in || Date.now() - checked > 1800e3)) { checked = Date.now(); work.checkLogin(); } }, 15000);
const quit = () => { claude.quit(); process.exit(0); };
process.on("SIGINT", quit); process.on("SIGTERM", quit);
