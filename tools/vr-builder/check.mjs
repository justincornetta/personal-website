// Reads every script of the game and looks for slips that would break it in the
// headset: bad syntax, names nobody defined, imports that aren't there. It only
// reads. Nothing in the game is ever run on the server.
import { analyze } from "eslint-scope";
import { parse } from "espree";
import globals from "globals";
import { posix } from "node:path";

const KNOWN = new Set(Object.keys({ ...globals.browser, ...globals.builtin, ...globals.audioWorklet }));
const seen = new Map(); // a script's text → what's in it, so each is only read once

function walk(node, visit) {
  if (Array.isArray(node)) { for (const n of node) walk(n, visit); return; }
  if (!node || typeof node.type !== "string") return;
  visit(node);
  for (const k of Object.keys(node)) if (k !== "loc" && k !== "range" && typeof node[k] === "object") walk(node[k], visit);
}
const nameOf = (n) => n.name ?? n.value; // import { a } or import { "a" }

function look(text) {
  let tree;
  try { tree = parse(text, { ecmaVersion: "latest", sourceType: "module", loc: true, range: true }); } catch (e) { return { slips: [{ line: e.lineNumber, what: e.message, fatal: true }] }; }
  const scopes = analyze(tree, { ecmaVersion: 2024, sourceType: "module" });
  const gives = new Set(), stars = [], takes = [], slips = [], spaces = new Map(), members = [], maybe = new Set();
  const take = (from, name, n) => takes.push({ from, name, line: n.loc.start.line });
  walk(tree, (n) => {
    if (n.type === "ImportDeclaration") {
      take(n.source.value, null, n);
      for (const s of n.specifiers) if (s.type === "ImportNamespaceSpecifier") spaces.set(s.local.name, n.source.value); else take(n.source.value, s.imported ? nameOf(s.imported) : "default", s);
    } else if (n.type === "ImportExpression" && typeof n.source.value === "string") take(n.source.value, null, n);
    else if (n.type === "ExportDefaultDeclaration") gives.add("default");
    else if (n.type === "ExportAllDeclaration") { take(n.source.value, null, n); if (n.exported) gives.add(nameOf(n.exported)); else stars.push(n.source.value); }
    else if (n.type === "ExportNamedDeclaration") {
      if (n.declaration) for (const v of scopes.getDeclaredVariables(n.declaration)) gives.add(v.name);
      for (const v of (n.declaration && n.declaration.declarations) || []) for (const d of scopes.getDeclaredVariables(v)) gives.add(d.name);
      for (const s of n.specifiers) { gives.add(nameOf(s.exported)); if (n.source) take(n.source.value, nameOf(s.local), s); }
    } else if (n.type === "MemberExpression" && !n.computed && n.object.type === "Identifier") members.push(n);
    else if (n.type === "UnaryExpression" && n.operator === "typeof") maybe.add(n.argument);
  });
  for (const m of members) if (spaces.has(m.object.name)) take(spaces.get(m.object.name), m.property.name, m);
  for (const { identifier: i } of scopes.globalScope.through) if (!KNOWN.has(i.name) && !maybe.has(i)) slips.push({ line: i.loc.start.line, what: `${i.name} isn't defined anywhere` });
  for (const s of scopes.scopes) for (const v of s.variables) if (v.defs.some((d) => d.parent && d.parent.kind === "const")) for (const r of v.references) if (r.isWrite() && !r.init) slips.push({ line: r.identifier.loc.start.line, what: `${v.name} is a const, so it can't be changed` });
  return { gives, stars, takes, slips };
}

// The names three.js exports, from the list at the end of its file
export const exportsOf = (min) => [...min.slice(min.lastIndexOf("export{") + 7, min.lastIndexOf("}")).split(",")].map((s) => s.trim().split(/\s+as\s+/).pop()).filter((s) => /^[\w$]+$/.test(s));

// files: path in the game's folder → text. Returns what's wrong, as
// [{ file, line, what, fatal }], and nothing at all if it should run. fatal: it
// surely won't load. The rest might only go wrong later.
export function check(files, game, three) {
  const mine = new Map(), out = [], lib = new Set(three);
  for (const [p, text] of files) {
    if (!p.endsWith(".js") || p.startsWith("vendor/")) continue;
    if (!seen.has(text)) { if (seen.size > 400) seen.clear(); seen.set(text, look(text)); }
    mine.set(p, seen.get(text));
  }
  const find = (from, p) => (from.startsWith(`/${game}/`) ? from.slice(game.length + 2) : from.startsWith(".") ? posix.join(posix.dirname(p), from) : null);
  const gives = (p, name, trail = []) => { // does this script export that name?
    const m = mine.get(p);
    return !m || !m.gives || m.gives.has(name) || (!trail.includes(p) && m.stars.some((s) => find(s, p) && gives(find(s, p), name, [...trail, p])));
  };
  for (const [p, m] of mine) {
    const say = (line, what) => out.push({ file: p, line, what, fatal: true });
    for (const s of m.slips) out.push({ file: p, ...s });
    for (const { from, name, line } of m.takes || []) {
      if (from === "three") { if (name && !lib.has(name)) say(line, `three.js has no ${name}`); continue; }
      const to = find(from, p);
      if (to === null || !files.has(to)) { if (!name) say(line, `it imports ${from}, which doesn't exist`); } else if (name && !gives(to, name)) say(line, `it uses ${name} from ${from}, which doesn't export that`);
    }
  }
  return out;
}
