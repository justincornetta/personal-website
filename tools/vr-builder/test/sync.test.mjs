// What's changed in VR gets into the game's own branch, and the other way round.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { History } from "../history.mjs";

const SYNC = resolve(dirname(fileURLToPath(import.meta.url)), "../sync.sh"), FOLDER = "public/my-game";
const home = mkdtempSync(join(tmpdir(), "vrs-")), main = join(home, "main"), game = join(home, "game");
after(() => rmSync(home, { recursive: true, force: true }));
const git = (cwd, args, input) => String(execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@localhost", ...args], { cwd, input, stdio: ["pipe", "pipe", "ignore"] })).trim();
const put = (repo, file, text) => writeFileSync(join(repo, FOLDER, file), text), read = (repo, file) => readFileSync(join(repo, FOLDER, file), "utf8");
const commit = (text) => { git(main, ["add", "-A"]); git(main, ["commit", "-qm", text]); };
const sync = (...more) => String(execFileSync("sh", [SYNC, "town", ...more], { env: { ...process.env, HOME: home }, stdio: ["ignore", "pipe", "inherit"] }));
const lines = (from, to) => Array.from({ length: to - from }, (_, i) => `const v${from + i} = ${from + i};\n`).join("");
// What somebody does with what it prints
function bringIn(said) {
  const [head, packed] = said.split("\n---\n"), at = /on top of commit (\w+):/.exec(head)[1];
  git(main, ["checkout", "-q", "-B", "vr", at]); git(main, ["apply", "--index"], gunzipSync(Buffer.from(packed, "base64"))); git(main, ["commit", "-qm", "Made in VR"]);
  return at;
}

test("changes made in VR and new things in the branch find each other", async () => {
  mkdirSync(join(main, FOLDER), { recursive: true }); git(main, ["init", "-q", "-b", "town"]);
  put(main, "town.js", lines(0, 30)); put(main, "yeti.js", "export const fur = 1;\n"); commit("start");
  git(home, ["clone", "-q", main, "game"]); git(game, ["checkout", "-q", "-b", "play"]);
  const vr = new History(game, FOLDER, join(home, "history.json")); await vr.open();
  const say = async (text, file, now) => { put(game, file, now); assert.ok(await vr.keep(text, "Done.")); };

  assert.match(sync(), /everything that's in town[\s\S]*nothing here that isn't in town/);

  await say("Give the yeti a hat", "yeti.js", "export const fur = 1, hat = true;\n"); await say("And a scarf", "scarf.js", "export const red = 1;\n");
  put(main, "town.js", lines(0, 30) + "const pond = 1;\n"); commit("A pond"); put(game, "scarf.js", "half finished");
  const said = sync();
  assert.match(said, /- Give the yeti a hat\n- And a scarf\n---/); assert.match(read(game, "town.js"), /pond/); assert.equal(read(game, "scarf.js"), "export const red = 1;\n");
  assert.equal(bringIn(said), git(main, ["rev-parse", "town"])); assert.equal(git(main, ["rev-parse", "vr^{tree}"]), git(game, ["rev-parse", "HEAD^{tree}"]));
  git(main, ["checkout", "-q", "town"]); git(main, ["merge", "-q", "vr"]);
  assert.match(sync(), /nothing here that isn't in town/);
  await vr.open(); assert.equal(vr.list.length, 1); // undo starts afresh from there
});

test("changes that don't fit together any more are said so, and nothing is lost", async () => {
  const vr = new History(game, FOLDER, join(home, "history.json")); await vr.open();
  put(game, "yeti.js", "export const fur = 2, hat = true;\n"); await vr.keep("Make him fluffier", "Done.");
  put(main, "yeti.js", "export const fur = 9, hat = true;\n"); commit("A very fluffy yeti");
  const said = sync(); assert.match(said, /doesn't fit/); assert.match(said, /commit \w+:\n- Make him fluffier\n---/); assert.match(read(game, "yeti.js"), /fur = 2/); assert.equal(git(game, ["status", "--porcelain"]), "");
  bringIn(said); assert.match(read(main, "yeti.js"), /fur = 2/);
  git(main, ["checkout", "-q", "town"]); put(main, "yeti.js", "export const fur = 11, hat = true;\n"); commit("Both");
  const same = sync("--same"), tag = /under the tag (\S+)\./.exec(same)[1]; assert.match(same, /nothing here/); assert.match(read(game, "yeti.js"), /fur = 11/);
  assert.match(git(game, ["show", `${tag}:${FOLDER}/yeti.js`]), /fur = 2/);
});
