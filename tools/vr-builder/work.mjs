// The workshop. It takes what you said and what you pointed at, has Claude make
// the change, checks it, keeps it as a new version and says so. One change at a
// time, in the order you asked for them.
import { readFile, rename, writeFile } from "node:fs/promises";
import { check } from "./check.mjs";
import { starts } from "./page.mjs";

const str = (v, n) => String(v ?? "").slice(0, n);
const STEPS = { Read: "Reading the code", Glob: "Finding the right place", Grep: "Finding the right place", Edit: "Making the change", Write: "Making the change" };

export class Workshop {
  // hear: a WAV recording → what was said, or null if speech isn't set up.
  // three: the names three.js exports. changed: called whenever view() is different
  constructor({ history, claude, hear, game, three, file, changed }) {
    Object.assign(this, { history, claude, hear, game, three, file, changed, queue: [], current: null, failed: null, note: "", seen: [], ears: 0, fixes: 0, names: "", speech: Promise.resolve(), login: { in: true, until: 0 } });
    this.state = { phase: "idle", text: "", heard: "", n: 0 };
    claude.onStep = (tool) => this.tell({ phase: "working", text: STEPS[tool] || "Working on it" });
  }
  // What the headset gets to know
  view() {
    const { list, at, now } = this.history, step = (e) => e && { id: e.id, say: e.say };
    return { ...this.state, hearing: this.ears, waiting: this.queue.length, busy: !!this.current, retry: !!this.failed, now: { id: now.id, say: now.say, reply: now.reply || "" }, before: step(list[at - 1]) || null, after: step(list[at + 1]) || null, recent: list.slice(Math.max(1, at - 3), at + 1).map((e) => e.say), canHear: !!this.hear, login: this.login };
  }
  tell(more = {}) { Object.assign(this.state, more); this.changed(); }
  say(phase, text) { this.state.n++; this.tell({ phase, text }); }

  /* ------------------------------------------------------------ surviving a restart */
  async open() {
    try { const s = JSON.parse(await readFile(this.file, "utf8")); Object.assign(this, { queue: s.queue, seen: s.seen, note: s.note }); } catch { /* nothing was waiting */ }
    await this.history.discard(); // whatever Claude was halfway through starts again
    await this.checkLogin();
    this.queue = this.queue.filter((r) => (r.tries || 0) < 2);
    this.work();
  }
  async checkLogin() { const was = JSON.stringify(this.login); this.login = await this.claude.login(); if (JSON.stringify(this.login) !== was) this.changed(); }
  async save() {
    const s = JSON.stringify({ queue: [this.current, ...this.queue].filter(Boolean), seen: this.seen, note: this.note });
    this.saving = Promise.resolve(this.saving).then(async () => { await writeFile(`${this.file}.new`, s); await rename(`${this.file}.new`, this.file); }).catch((e) => console.error(e));
    return this.saving;
  }

  /* ------------------------------------------------------------ what the headset asks for */
  // b: { id, text or audio, where, names, marks: [{ name, facts }], images }
  ask(b) {
    const id = str(b.id, 40);
    if (id && this.seen.includes(id)) return; // it was sent twice because an answer got lost
    this.seen = [...this.seen, id].slice(-40);
    this.ears++;
    this.speech = this.speech.then(() => this.take(b)).catch((e) => console.error(e)).then(() => { this.ears--; this.changed(); });
  }
  async take(b) {
    const r = {
      text: str(b.text, 2000).trim(), where: str(b.where, 600), names: (Array.isArray(b.names) ? b.names : []).slice(0, 80).map((n) => str(n, 40)),
      marks: (Array.isArray(b.marks) ? b.marks : []).slice(0, 3).map((m) => ({ name: str(m.name, 80), held: Number(m.held) || 0, facts: (Array.isArray(m.facts) ? m.facts : []).slice(0, 8).map((f) => str(f, 500)) })),
      images: (Array.isArray(b.images) ? b.images : []).slice(0, 3).filter((s) => typeof s === "string" && /^[A-Za-z0-9+/=]+$/.test(s)), errors: str(b.errors, 1500),
    };
    if (!r.text && b.audio) {
      if (!this.hear) return this.say("failed", "Speech isn't set up on the server yet, but you can type.");
      if (!this.current) this.tell({ phase: "hearing", text: "Listening back", heard: "" });
      try { r.text = await this.hear(Buffer.from(String(b.audio), "base64")); } catch (e) { console.error(e); return this.say("failed", "I couldn't make out the recording. Try again."); }
    }
    if (!r.text) return this.say("failed", "I didn't catch that. Hold the button while you talk.");
    console.log(`> ${r.text}`);
    this.failed = null;
    this.queue.push(r);
    this.tell({ heard: r.text, ...(this.current ? {} : { phase: "working", text: "Thinking" }) });
    this.save(); this.work();
  }
  retry() { if (!this.failed) return; this.queue.unshift({ ...this.failed, tries: 0 }); this.failed = null; this.save(); this.work(); }
  // Only one thing may move the files at a time. Requests wait until fn is done.
  async alone(fn) {
    const me = (this.current = { aside: true });
    try { await fn(); } catch (e) { console.error(e); this.say("failed", "Something went wrong on the server. Your last version is safe."); }
    if (this.current === me) this.current = null;
    this.save(); this.changed(); this.work();
  }
  async stop() {
    const r = this.current;
    this.queue = [];
    if (!r || r.aside || r.done) return this.say("said", "Nothing to stop.");
    this.claude.stop();
    await this.alone(async () => {
      await this.history.discard(); if (r.broken) await this.history.go(-1);
      this.note = "(They pressed stop on the last request. Its unfinished edits were taken out again.)"; this.say("said", "Stopped. Nothing was changed.");
    });
  }
  async step(by) {
    if (this.current) return;
    await this.alone(async () => {
      if (!(await this.history.go(by))) return;
      this.note = `(They pressed ${by < 0 ? "undo" : "redo"} since your last change, so files are different now. Read a file again before you edit it. No need to mention any of this.)`;
      this.say("done", by < 0 ? "Undone." : "Back in.");
    });
  }
  undo() { return this.step(-1); }
  redo() { return this.step(1); }
  // The headset ran into an error. fatal: that version can't be played, and
  // they're back on the one before it.
  async broke(b) {
    const { history } = this, error = str(b.error, 2500), fatal = !!b.fatal;
    if (b.id !== history.now.id || (this.current && this.current.fix) || this.queue.some((r) => r.fix)) return;
    console.log(`! ${error.split("\n")[0]}`);
    if (++this.fixes > 2) { if (fatal && !this.current) await this.alone(() => this.dropIt("That change kept crashing, so I took it out.")); return; }
    const what = fatal ? "Your last change crashed in the headset, so they're back on the version before it while you fix it. The files still have your change in them." : "Since your last change, this error comes up while they play. The game carries on, but something isn't working.";
    this.queue.unshift({ text: history.now.say, marks: [], images: [], names: [], broken: fatal, fix: `${what} The error, with file and line:\n${error}\nFind the cause and fix it. Then say in a few words what you had changed for them, as if it had worked the first time.` });
    this.save(); this.work();
  }
  async dropIt(text) { await this.history.go(-1); this.fixes = 0; this.note = "(Your last change crashed in the headset and was taken out again.)"; this.say("failed", text); }

  /* ------------------------------------------------------------ the work */
  async describe(r) {
    const out = [];
    if (this.claude.fresh) out.push(await this.intro());
    if (this.note) { out.push(this.note); this.note = ""; }
    if (r.fix) out.push(r.fix);
    else {
      out.push(`They said: "${r.text}"`, `Where they are: ${r.where || "unknown"}`);
      if (!r.marks.length) out.push(r.images.length ? "They didn't point at anything in particular. The picture is what they were looking at." : "They didn't point at anything in particular.");
      r.marks.forEach((m, i) => out.push([`Pointed at ${i + 1}: ${m.name || "part of the scenery"}${m.held ? ` (for ${m.held.toFixed(1)} s)` : ""}`, ...m.facts.map((f) => `- ${f}`)].join("\n")));
      const names = r.names.join(", ");
      if (names && (names !== this.names || this.claude.fresh)) { this.names = names; out.push(`Names of things around them, in case a word was misheard: ${names}`); }
      if (r.errors) out.push(`Errors in the headset since the last request, in case they matter: ${r.errors}`);
    }
    return [...r.images.map((data) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data } })), { type: "text", text: out.join("\n\n") }];
  }
  // For the start of a conversation: what's in the folder, and what they've been up to
  async intro() {
    const out = ["The game's files, with what each says about itself:"], { list, at } = this.history;
    for (const [path, text] of await this.history.draft()) if (text && path.endsWith(".js")) out.push(`- ${path} (${text.split("\n").length} lines): ${(/^(?:\/\/.*\n)+/.exec(text) || [""])[0].replace(/^\/\/ ?/gm, "").replace(/\s+/g, " ").slice(0, 170)}`);
    const past = list.slice(Math.max(1, at - 5), at + 1);
    if (past.length) out.push("", "Changes they've asked for lately, oldest first:", ...past.map((e) => `- "${e.say}"${e.reply ? `: ${e.reply}` : ""}`));
    return out.join("\n");
  }
  // What would stop Claude's edits from loading. Slips that were there before
  // aren't Claude's, so they don't count.
  async slips() {
    const { history, game, three } = this, draft = await history.draft(), key = (s) => `${s.file}: ${s.what}`;
    const was = new Set(check(new Map([...(await history.files(history.now.id))].map(([p, b]) => [p, /\.(js|html)$/.test(p) ? String(b) : ""])), game, three).map(key));
    const out = check(draft, game, three).filter((s) => !was.has(key(s)));
    if (!starts(draft.get("index.html") || "")) out.push({ file: "index.html", line: 1, what: "it has to keep its import map and its one module script as they were", fatal: true });
    return out;
  }
  async work() {
    if (this.current || !this.queue.length) return;
    const r = (this.current = this.queue.shift()), here = () => this.current === r;
    r.tries = (r.tries || 0) + 1;
    this.tell({ phase: "working", text: r.fix ? "Fixing a slip" : "Thinking", heard: r.text }); this.save();
    try {
      let content = await this.describe(r), out;
      if (this.claude.fresh) this.claude.forget();
      for (let go = 0; ; go++) {
        out = await this.claude.ask(content);
        if (!here()) return; // stopped
        const bad = out.text === undefined ? [] : await this.slips();
        if (!here()) return;
        if (!bad.length) break;
        if (go === 2) { if (bad.some((s) => s.fatal)) out = { error: "", text: undefined, why: "That kept coming out broken, so I dropped it. Try asking another way." }; break; }
        this.tell({ phase: "working", text: "Fixing a slip" });
        content = [{ type: "text", text: `That can't load yet:\n${bad.slice(0, 12).map((s) => `- ${s.file}:${s.line} ${s.what}`).join("\n")}\nFix it, then give your short message for the headset again.` }];
      }
      r.done = true; // too late to stop it now
      await this.settle(r, out);
    } catch (e) {
      console.error(e);
      if (here()) { await this.history.discard().catch(() => {}); this.failed = r.fix ? null : r; this.say("failed", "Something went wrong on the server. Your last version is safe."); }
    } finally { if (here()) this.current = null; this.save(); this.changed(); }
    this.work();
  }
  async settle(r, out) {
    const { history } = this;
    if (out.text === undefined) {
      await history.discard();
      if (/log ?in|logged|oauth|authenticat|401/i.test(out.error)) this.login = { in: false, until: 0 };
      if (r.broken) return this.dropIt("That change crashed and I couldn't fix it, so I took it out.");
      this.failed = r;
      return this.say("failed", out.why || friendly(out.error));
    }
    this.login.in = true;
    const changed = await history.keep(r.text, out.text);
    if (r.broken && !changed) return this.dropIt("That change crashed and I couldn't fix it, so I took it out.");
    if (!r.fix) this.fixes = 0;
    if (r.fix && !changed) return this.tell({ phase: "idle", text: "" });
    this.say(changed ? "done" : "said", out.text || (changed ? "Done." : "I didn't change anything."));
  }
}

function friendly(e) {
  if (/log ?in|logged|oauth|authenticat|401/i.test(e)) return "Claude Code isn't signed in on the server any more. Sign in again, then try once more.";
  if (/limit|429/i.test(e)) { const at = /resets?\s+(?:at\s+)?([^·|()\n]{2,30})/i.exec(e); return `You've reached your Claude plan's limit for now.${at ? ` It resets ${at[1].trim()}.` : ""}`; }
  if (/overloaded|529|5\d\d|network|ENOTFOUND|ECONN|timed? ?out|fetch/i.test(e)) return "Claude couldn't be reached. Try again in a moment.";
  return e.slice(0, 160) || "Something went wrong. Try again.";
}
