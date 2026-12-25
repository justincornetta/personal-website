// Every change is a commit in the development copy, so undo and redo are just
// "put the folder back to how it was then". Nothing outside the game's folder
// is ever touched, and nothing is pushed anywhere.
//
// A version is known by git's id for the folder's contents. Undo a change and
// you're back at the same id, which the headset still has the files for.
import { spawn } from "node:child_process";
import { readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

const KEEP = 60; // steps you can go back

export class History {
  // repo: the development copy. folder: the game inside it, such as public/my-game.
  // file: where to remember the steps
  constructor(repo, folder, file) {
    Object.assign(this, { repo, folder, file, list: [], at: 0, blobs: new Map(), recent: new Map() });
  }
  git(args, input) {
    return new Promise((ok, no) => {
      const p = spawn("git", ["-c", "core.hooksPath=/dev/null", "-c", "commit.gpgsign=false", "-c", "user.name=VR builder", "-c", "user.email=vr-builder@localhost", ...args], { cwd: this.repo, stdio: ["pipe", "pipe", "pipe"] }), out = [], err = [];
      p.stdout.on("data", (d) => out.push(d)); p.stderr.on("data", (d) => err.push(d)); p.stdin.on("error", () => {});
      p.on("error", no); p.on("close", (code) => (code ? no(new Error(`git ${args[0]} failed: ${Buffer.concat(err)}`)) : ok(Buffer.concat(out))));
      p.stdin.end(input);
    });
  }
  async say(...args) { return String(await this.git(args)).trim(); }
  head() { return this.say("rev-parse", "HEAD"); }
  idOf(sha) { return this.say("rev-parse", `${sha}:${this.folder}`); }
  async dirty() { return (await this.say("status", "--porcelain", "--", this.folder)) !== ""; }

  async open() {
    try { Object.assign(this, JSON.parse(await readFile(this.file, "utf8"))); } catch { /* first time here */ }
    const sha = await this.head(), id = await this.idOf(sha);
    // Someone else has moved this copy on since last time: start afresh from there.
    if (!this.list.length || this.now.id !== id) { this.list = [{ id, sha, say: "Where you started" }]; this.at = 0; }
    await this.save();
  }
  get now() { return this.list[this.at]; }
  get canUndo() { return this.at > 0; }
  get canRedo() { return this.at < this.list.length - 1; }
  async save() { await writeFile(`${this.file}.new`, JSON.stringify({ list: this.list, at: this.at })); await rename(`${this.file}.new`, this.file); }

  async commit(message) {
    await this.git(["add", "-A", "--", this.folder]);
    await this.git(["commit", "--quiet", "--no-verify", "-m", message, "--", this.folder]);
    return this.head();
  }
  // Keep what Claude just did. Returns false if no file is different.
  async keep(say, reply) {
    if (!(await this.dirty())) return false;
    const sha = await this.commit(`In VR: ${say.replace(/\s+/g, " ").slice(0, 100)}`), id = await this.idOf(sha);
    if (id === this.now.id) return false;
    this.list = [...this.list.slice(0, this.at + 1), { id, sha, say, reply }].slice(-KEEP);
    this.at = this.list.length - 1;
    await this.save();
    return true;
  }
  // Forget whatever hasn't been kept
  async discard() {
    await this.git(["restore", "--source=HEAD", "--staged", "--worktree", "--", this.folder]);
    await this.git(["clean", "-fdq", "--", this.folder]);
  }
  async go(step) {
    const there = this.list[this.at + step];
    if (!there) return false;
    await this.discard();
    // (restore leaves files alone that the other version didn't have, so clear out first)
    await this.git(["rm", "-rq", "--cached", "--", this.folder]);
    await this.git(["clean", "-fdqx", "--", this.folder]);
    await this.git(["restore", `--source=${there.sha}`, "--staged", "--worktree", "--", this.folder]);
    // Going back is a commit too, so nothing is ever lost.
    if (await this.dirty()) await this.commit(`In VR: ${step < 0 ? "undo" : "redo"}`);
    this.at += step;
    await this.save();
    return true;
  }

  // Every file of a version: path inside the game's folder → contents
  files(id) {
    if (!this.recent.has(id)) {
      const p = this.readAll(id);
      this.recent.set(id, p); p.catch(() => this.recent.delete(id));
      if (this.recent.size > 8) this.recent.delete(this.recent.keys().next().value);
    }
    return this.recent.get(id);
  }
  async readAll(id) {
    const names = String(await this.git(["ls-tree", "-r", "-z", id])).split("\0").filter(Boolean).map((l) => { const [, type, sha, path] = /^\d+ (\w+) (\w+)\t([\s\S]+)$/.exec(l); return { type, sha, path }; }).filter((f) => f.type === "blob");
    const want = [...new Set(names.map((f) => f.sha))].filter((s) => !this.blobs.has(s));
    if (this.blobs.size + want.length > 900) { this.blobs.clear(); return this.readAll(id); }
    if (want.length) {
      const all = await this.git(["cat-file", "--batch"], want.join("\n") + "\n");
      for (let at = 0; at < all.length;) { const end = all.indexOf(10, at), [sha, , size] = String(all.subarray(at, end)).split(" "), n = Number(size); this.blobs.set(sha, all.subarray(end + 1, end + 1 + n)); at = end + 2 + n; }
    }
    return new Map(names.map((f) => [f.path, this.blobs.get(f.sha)]));
  }
  // The scripts and pages as they are on disk right now, with Claude's unfinished
  // edits in them
  async draft() {
    const root = join(this.repo, this.folder), out = new Map();
    for (const e of await readdir(root, { recursive: true, withFileTypes: true })) {
      if (!e.isFile()) continue;
      const full = join(e.parentPath, e.name), path = full.slice(root.length + 1);
      out.set(path, /\.(js|html)$/.test(path) && !path.startsWith("vendor/") ? await readFile(full, "utf8") : "");
    }
    return out;
  }
}
