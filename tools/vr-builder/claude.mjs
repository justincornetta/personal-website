// One long-lived Claude Code process. It stays warm between requests, so it
// remembers what "it" was in "now make it bigger", and small edits are quick.
//
// This is the ordinary, unmodified Claude Code, signed in by you with its own
// `claude auth login`. This file never sees that sign-in: it only starts the
// program and talks to it. Claude Code can read and edit files in the game's
// folder, look at one other folder if there is one, and nothing else: no shell,
// no web, no connectors.
import { execFile, spawn } from "node:child_process";
import { createInterface } from "node:readline";

const TOOLS = "Read,Edit,Write,Glob,Grep";
const LONG = 70000; // tokens; past this a fresh start is quicker and cheaper than carrying on
const IDLE = 3600e3;

export class Claude {
  // session: { id, tokens, at, by } from last time, kept by whoever owns this.
  // Another model, or the same one at another effort, starts a new conversation
  // look: another folder it may look at, but not change
  constructor({ bin, cwd, prompt, model, effort, session, look = "", onStep = () => {}, onSession = () => {} }) {
    Object.assign(this, { bin, cwd, prompt, model, effort, look, onStep, onSession, child: null, turn: null, heard: false });
    this.session = session && session.by === this.none.by ? session : this.none;
  }
  get none() { return { id: null, tokens: 0, at: 0, by: `${this.model} ${this.effort}` }; }
  get env() { return Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("BUILDER_"))); }
  // Is somebody signed in to Claude Code here, and until when?
  login() {
    return new Promise((done) => execFile(this.bin, ["auth", "status"], { env: this.env, timeout: 20000 }, (e, out) => { try { const s = JSON.parse(out); done({ in: !!s.loggedIn, until: Date.parse(s.loginExpiresAt) || 0 }); } catch { done({ in: false, until: 0 }); } }));
  }
  get args() {
    const leave = ["vendor/**", ...(this.look ? [`/${this.look}/**`] : [])].flatMap((f) => [`Edit(${f})`, `Write(${f})`]); // (two slashes: from the top of the disk)
    return ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--restricted", "--strict-mcp-config", "--disable-slash-commands", "--tools", TOOLS, "--permission-mode", "acceptEdits", "--permission-prompts", "none", ...(this.look ? ["--add-dir", this.look] : []), "--disallowedTools", ...leave, "--model", this.model, "--effort", this.effort, "--append-system-prompt", this.prompt, ...(this.session.id ? ["--resume", this.session.id] : [])];
  }
  start() {
    if (this.child) return;
    const child = (this.child = spawn(this.bin, this.args, { cwd: this.cwd, env: this.env, stdio: ["pipe", "pipe", "pipe"] }));
    let err = "";
    this.heard = false;
    child.stderr.on("data", (d) => { err = (err + d).slice(-2000); });
    child.stdin.on("error", () => {});
    createInterface({ input: child.stdout }).on("line", (line) => { if (child === this.child) { let m; try { m = JSON.parse(line); } catch { return; } this.hear(m); } });
    const gone = (why) => {
      if (child !== this.child) return;
      this.child = null;
      this.finish({ error: why || err.trim().split("\n").pop() || "Claude Code stopped unexpectedly.", early: !this.heard });
    };
    child.on("error", (e) => gone(e.message));
    child.on("close", () => gone());
  }
  hear(m) {
    if (m.type === "system" && m.subtype === "init") { this.heard = true; if (m.session_id !== this.session.id) this.session.id = m.session_id; }
    if (!this.turn) return;
    if (m.type === "assistant") {
      const u = m.message.usage;
      if (u) this.session.tokens = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0);
      for (const c of m.message.content) if (c.type === "tool_use") this.onStep(c.name, c.input || {});
    }
    if (m.type === "result") {
      this.session.at = Date.now(); this.onSession(this.session);
      this.finish(m.is_error || m.subtype !== "success" ? { error: String(m.result || m.subtype) } : { text: String(m.result || "").trim() });
    }
  }
  finish(out) { const t = this.turn; this.turn = null; if (t) t(out); }
  // True if the next request should start a new conversation, so say what matters again
  get fresh() { return !this.session.id || this.session.tokens > LONG || Date.now() - this.session.at > IDLE; }
  forget() { this.quit(); this.session = this.none; this.onSession(this.session); }
  quit() { const c = this.child; this.child = null; if (c) c.kill("SIGTERM"); }

  // content: what to say, as Claude API content blocks. Resolves to { text },
  // { error } or { stopped }
  async ask(content) {
    const was = this.session.id, out = await this.say(content);
    // A conversation it can't find any more is no reason to fail
    if (out.error && out.early && was) { this.forget(); return this.say(content); }
    return out;
  }
  say(content) {
    this.start();
    return new Promise((done) => {
      this.turn = done;
      this.child.stdin.write(JSON.stringify({ type: "user", message: { role: "user", content } }) + "\n");
    });
  }
  stop() { this.quit(); this.finish({ stopped: true }); }
}
