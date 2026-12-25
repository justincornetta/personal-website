#!/usr/bin/env node
// Stands in for Claude Code in tests: same way of talking, but it does what the
// request spells out, such as "replace Snow with Rain in main.js". A request
// can hold several of these, with "then" between them.
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

if (process.argv[2] === "auth") { console.log(JSON.stringify({ loggedIn: !process.env.FAKE_SIGNED_OUT, loginExpiresAt: process.env.FAKE_UNTIL })); process.exit(process.env.FAKE_SIGNED_OUT ? 1 : 0); }
const resume = process.argv.indexOf("--resume"), id = resume > 0 ? process.argv[resume + 1] : `fake-${process.pid}`;
if (id === "lost") { console.error("No conversation found with session ID: lost"); process.exit(1); }
const out = (m) => process.stdout.write(JSON.stringify({ session_id: id, ...m }) + "\n"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let first = true;
for await (const line of createInterface({ input: process.stdin })) {
  const text = JSON.parse(line).message.content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
  if (process.env.FAKE_LOG) writeFileSync(process.env.FAKE_LOG, text);
  if (first) out({ type: "system", subtype: "init" });
  first = false;
  if (process.env.FAKE_SIGNED_OUT) { out({ type: "result", subtype: "success", is_error: true, result: "Not logged in · Please run /login" }); continue; }
  const said = (/They said: "([\s\S]*?)"\n/.exec(text) || [null, text])[1];
  for (const [, from, to, file] of said.matchAll(/replace \[(.*?)\] with \[([\s\S]*?)\] in ([\w./-]+)/g)) {
    out({ type: "assistant", message: { content: [{ type: "tool_use", name: "Edit", input: { file_path: file } }], usage: { input_tokens: 10, output_tokens: 5 } } });
    writeFileSync(file, readFileSync(file, "utf8").replace(from, () => to));
  }
  const slow = /take (\d+) ms/.exec(said); if (slow) await wait(Number(slow[1]));
  // Asked to fix something, it puts back whatever it was told is wrong
  if (/^(That can't load yet|.*crashed in the headset)/m.test(text) && process.env.FAKE_FIX) for (const [a, b, f] of JSON.parse(process.env.FAKE_FIX)) writeFileSync(f, readFileSync(f, "utf8").replace(a, () => b));
  if (/say limit/.test(said)) out({ type: "result", subtype: "success", is_error: true, result: "You've hit your limit · resets 5pm (UTC)" });
  else out({ type: "result", subtype: "success", is_error: false, result: (/answer \[(.*?)\]/.exec(said) || [null, "Done, it's different now."])[1], usage: {} });
}
