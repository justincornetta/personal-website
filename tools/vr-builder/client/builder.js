// Builder mode: hold a button, point, talk, and the game around you changes.
// This is where it comes together: which version is on stage, what your hands
// are doing, and what you're told about it.
import { Quaternion, Vector3 } from "three";
import { cue, wake } from "./cue.js";
import { flat } from "./flat.js";
import { adapter } from "./games.js";
import { link } from "./link.js";
import { live } from "./live.js";
import { mic } from "./mic.js";
import { Pointing } from "./point.js";
import { stage, Version } from "./stage.js";
import { stay } from "./stay.js";
import { caption, hand, look, panel, pointer, veil } from "./ui.js";

const boot = JSON.parse(document.getElementById("boot").textContent), game = adapter(boot.game);
const TAP = 0.28; // let go sooner than this and you wanted the panel, not to talk
const GUEST = !!boot.guest; // somebody's guest: you can play and ask, but they decide what goes to Claude
let mode = "play"; // or talk (the button is down), panel, or swap (a new version is coming in)

/* ---------------------------------------------------------------- telling you things */
const say = (title, text, secs) => (stage.vr ? caption : flat).say(title, text, secs);
let sending = false, lost = false, waits = false, hint = 0, began = 0, last = { n: boot.state.n, heard: boot.state.heard, busy: false };
function status() {
  const s = link.state, button = stage.vr ? "Y" : "B";
  if (mode === "talk") return held() < TAP ? [""] : mic.on ? ["Talk, then let go", "listen"] : ["The microphone is off", "plain"];
  if (mode === "swap" || mode === "panel") return [""];
  if (lost) return ["No connection, trying again", "work"];
  if (sending) return ["Sending", "work"];
  if (stage.vr && live.wishes.length) return [`Tap Y: ${live.wishes[0].name} would like something`, "plain"];
  if (s.phase === "hearing" || s.phase === "working") { const secs = Math.round((performance.now() - began) / 1000); return [`${s.text}${secs > 4 ? `, ${secs} s` : ""}${s.waiting ? ` (${s.waiting} more waiting)` : ""}`, "work"]; }
  if (waits) return [`Ready after this. ${stage.vr ? "Tap Y" : "Press N"} to load it now`, "plain"];
  return hint > 0 || !stage.vr ? [`Hold ${button} to ${GUEST ? "ask for a change" : "change something"}${stage.vr ? "" : ", N for more"}`, "plain"] : [""];
}
function heard(s) {
  const busy = s.phase === "hearing" || s.phase === "working";
  if (busy && !last.busy) began = performance.now();
  if (s.heard && s.heard !== last.heard) say("You said", s.heard, 5);
  if (s.n !== last.n && s.phase === "said") { cue("ready"); say("Claude", s.text, 10); }
  if (s.n !== last.n && s.phase === "failed") { cue("sorry"); say("That didn't work", s.text, 10); }
  last = { n: s.n, heard: s.heard, busy };
  steer();
}

// Claude's sign-in on the server lasts about four weeks
function signIn(vr) {
  const { login } = link.state, days = Math.ceil((login.until - Date.now()) / 86400e3), how = vr ? "Open builder mode on your computer to see how to sign in again." : `To sign in again, type this in your computer's terminal: ${boot.signIn}`;
  if (!login.in) return ["Claude isn't signed in on the server any more", how];
  if (login.until && days <= 5) return [`Claude's sign-in here runs out ${days <= 1 ? "today" : `in ${days} days`}`, how];
  return null;
}

/* ---------------------------------------------------------------- the right version */
const bad = new Set(), known = new Set(), errors = [];
let next = null, worked = [], hurry = false, tries = 0;
const attempt = (fn, or = null) => { try { return fn(); } catch (e) { console.warn("Builder mode:", e); return or; } };
// Errors as Claude needs them: file and line, without where it came from
const plain = (e) => String((e && e.stack) || e).split("\n").filter((l) => !/\/builder\/|\/vendor\//.test(l)).join("\n").replace(/https?:\/\/[^\s()]*\/v\/[0-9a-f]{40}\/[^/]+\//g, "");
const on = {
  // Something went wrong in the game, but it goes on. If it's new, Claude ought to know
  error(v, e) {
    const text = plain(e), key = text.split("\n")[0], { now, before } = link.state;
    if (known.has(key)) return;
    known.add(key); errors.push(text.slice(0, 700)); errors.splice(0, errors.length - 3);
    if (v === stage.now && v.id === now.id && before && worked.length > 1) link.send("broke", { id: v.id, error: text, fatal: false });
  },
  touch() { wake(); mic.wake(); stay.here(); },
  move: flat.move,
  key(e) {
    stay.here();
    if (e.code !== "KeyB" && e.code !== "KeyN") return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat || stage.vr) return;
    if (e.code === "KeyB") { if (e.type === "keydown") down(); else up(); } else if (e.type === "keydown") { if (mode === "panel") play(); else if (mode === "play") open(); }
  },
};
addEventListener("keydown", (e) => { if (e.target === document.body) on.key(e); }); addEventListener("keyup", (e) => { if (e.target === document.body) on.key(e); });
stage.crashed = (v, e) => {
  if (v.falls === 1) on.error(v, e);
  if (v.falls === 5) { bad.add(v.id); link.send("broke", { id: v.id, error: plain(e), fatal: true }); say("That change crashed", "Back to the version before it. I'm fixing it now.", 7); steer(); }
};
// The version you should be playing: the newest, unless it doesn't work
function goal() { const { now, before } = link.state, fine = (id) => !bad.has(id); return fine(now.id) ? now.id : worked.findLast(fine) || (before && fine(before.id) ? before.id : null); }
async function steer() {
  const id = goal(), have = stage.now;
  if (mode === "swap") return;
  if (!id || (have && have.id === id)) { if (next) { next.remove(); next = null; } waits = false; return; }
  if (!next || next.id !== id) { if (next) next.remove(); next = new Version(id, game, on); }
  const v = next;
  try { await v.fetched; } catch (e) {
    if (v !== next) return;
    next = null; v.remove();
    if (!link.up || tries++ < 3) setTimeout(steer, 1500 + 1000 * tries); else { tries = 0; fail(v, e); } // (a server that's away for a moment says nothing about the version)
    return;
  }
  if (v !== next || mode !== "play") return;
  tries = 0; waits = !!have && !hurry && attempt(() => game.busy(have.win), false);
  if (!waits) swap();
}
async function swap() {
  const v = next, old = stage.now;
  next = null; mode = "swap"; hurry = false;
  if (old) { veil.say(worked.includes(v.id) ? "One moment" : "Loading your change"); stage.freeze(true); await veil.to(1, 0.22); }
  const keep = old && attempt(() => game.save(old.win));
  stage.dark = true;
  try {
    await v.start();
    v.enter(); stage.frozen = false;
    await game.restore(v.win, keep, stage.vr);
    await stage.settle(8);
    if (old) old.remove();
    worked = [...worked.filter((id) => id !== v.id), v.id].slice(-20);
    if (old && v.id === link.state.now.id) { cue("ready"); say("Done", link.state.phase === "done" ? link.state.text : link.state.now.reply || "It's in.", 8); }
  } catch (e) { stage.frozen = false; if (old) { old.enter(); old.hush(false); } fail(v, e); }
  stage.dark = false; mode = "play"; veil.to(0, 0.4);
  steer();
}
function fail(v, e) {
  console.warn("This version doesn't work:", e);
  v.remove(); bad.add(v.id);
  link.send("broke", { id: v.id, error: plain(e), fatal: true });
  if (stage.now) { cue("sorry"); say("That change crashed", "You're still on the version before it. I'm fixing it now.", 7); }
}

/* ---------------------------------------------------------------- your hands */
const o = new Vector3(), d = new Vector3(), q = new Quaternion();
let since = 0, closes = false, pointing = null, which = "right", pressed = false, poll = 0;
const held = () => (performance.now() - since) / 1000, ray = () => (stage.vr ? stage.aim(which, o, d, q) : flat.ray(o, d));
const point = (dt) => { pointing ||= new Pointing(game.roots(stage.now.win), GUEST); return ray() ? pointing.update(dt, o, d, stage.vr ? stage.hands : []) : null; };

function down() {
  if (!stage.now || mode === "swap" || mode === "talk") return;
  closes = mode === "panel"; if (closes) shut(); // a tap while it's open closes it
  mode = "talk"; since = performance.now(); pointing = null; hint = 0;
  pause(true); caption.hush(); flat.hush(); flat.catch(!stage.vr);
  if (mic.on) mic.begin();
}
function up() {
  if (mode !== "talk") return;
  if (held() >= TAP) { if (mic.on) ask(); else { play(); say("The microphone is off", `${stage.vr ? "Tap Y" : "Press N"} to type instead.`, 6); } return; }
  mic.cancel();
  if (closes) play(); else open();
}
function shut() { panel.down(); flat.down(); pointer.hide(); flat.catch(false); }
function play() { shut(); pointing = null; wish = null; mode = "play"; pause(false); steer(); }
// By yourself, the world stands still while you point and talk. With somebody
// else in it, it goes on, and only your hands are out of the game.
function pause(on) { if (!on) { stage.freeze(false); stage.hold(false); } else if (live.company) stage.hold(true); else if (!stage.held) stage.freeze(true); }
function open() {
  shut(); mode = "panel"; pause(true); cue("open");
  wish = (stage.vr && live.wishes[0]) || null; // one that's waiting comes first
  attempt(() => point(0)); // what you were pointing at, in case you want to type about it
  if (stage.vr) panel.up(); else flat.up();
}
let armed = null;
stage.press = (i, what) => {
  if (what === "select" && armed && mode === "panel") armed();
  armed = null;
  if (what !== "selectstart" && what !== "pinchstart") return;
  which = stage.hand(i) || which;
  if (mode === "panel") { const k = menu().keys[panel.over]; if (k && !k.off) { cue("mark"); stage.buzz(which, 0.5, 30); if (k.after) armed = k.run; else k.run(); } }
  if (mode === "talk" && pointing && pointing.pick()) { cue("mark"); stage.buzz(which, 0.6, 40); }
};
document.getElementById("catch").addEventListener("pointerdown", () => { if (mode === "talk" && pointing && pointing.pick()) cue("mark"); });

// Off it goes: what you said or typed, with what you pointed at
async function ask(text = "") {
  if (GUEST) return hope(text);
  const p = pointing || new Pointing([]), where = attempt(() => game.where(stage.now.win), ""), what = p.done(); // (the pictures are taken now, while everything stands still)
  sending = true; play();
  try {
    const audio = text ? "" : await mic.end();
    if (!text && !audio) { cue("sorry"); say("I didn't hear anything", "Hold the button while you talk.", 5); return; }
    cue("send");
    const { marks, images, names } = await what;
    if (!(await link.send("ask", { id: crypto.randomUUID(), text, audio, where, marks, images, names, errors: errors.splice(0).join("\n") }))) say("That didn't arrive", "I can't reach the server. Try again in a moment.", 7);
  } catch (e) { console.warn(e); say("That didn't work", "Something went wrong here. Try once more.", 6); } finally { sending = false; }
}
// The same for a guest. It goes to whoever invited you, who sends it on or doesn't
async function hope(text) {
  const marks = pointing ? attempt(() => pointing.plain(), []) : [];
  sending = true; play();
  try {
    const audio = text ? "" : await mic.end();
    if (!text && !audio) { cue("sorry"); say("I didn't hear anything", "Hold the button while you talk.", 5); return; }
    cue("send");
    if (!live.say({ do: "wish", id: crypto.randomUUID(), text, audio, marks })) say("That didn't arrive", "I can't reach the server. Try again in a moment.", 7);
  } catch (e) { console.warn(e); say("That didn't work", "Something went wrong here. Try once more.", 6); } finally { sending = false; }
}
function answered({ what, text }) {
  const who = live.host, quote = `“${text}”`;
  const [title, words] = { waiting: [`${who} has to say yes first`, quote], sent: [`${who} sent it to Claude`, quote], skipped: [`${who} left this one out`, quote], full: ["One moment", `${who} still has a few to look at. Ask again after that.`], long: ["That's a bit long", "Say it in a sentence or two."], unheard: ["I didn't catch that", "Hold the button while you talk."] }[what] || [];
  if (title) { cue(what === "sent" ? "ready" : what === "waiting" ? "mark" : "sorry"); say(title, words, 7); }
}

/* ---------------------------------------------------------------- what your guest would like */
let wish = null; // the one on the panel
const about = (w) => { const on = w.marks.map((m) => m.name || "a spot in the world"); return `“${w.text}”${on.length ? ` (pointing at ${on.join(", ")})` : ""}`; };
const settle = (w, yes) => { link.send(yes ? "grant" : "dismiss", { id: w.id }); live.wishes = live.wishes.filter((q) => q.id !== w.id); flat.wish(live.wishes[0], about, settle); if (mode === "panel") play(); };
function wished(fresh) {
  flat.wish(live.wishes[0], about, settle);
  if (wish && !live.wishes.some((q) => q.id === wish.id) && mode === "panel") play(); // it was dealt with on another screen
  if (fresh.length) { cue("open"); if (stage.vr) say(`${fresh[0].name} would like this. Tap Y to answer`, about(fresh[0]), 12); }
}
async function type() { const text = await flat.type(); if (mode === "panel" && text) ask(text); }
flat.send = () => { const text = flat.take(); if (text) ask(text); }; flat.shut = play;

/* ---------------------------------------------------------------- the panel */
function menu() {
  if (wish) return { title: `${wish.name} would like this`, text: about(wish), most: 9, list: [], keys: [{ label: "Send to Claude", go: true, run: () => settle(wish, true) }, { label: "Not this one", run: () => settle(wish, false) }, { label: "Decide later", wide: true, run: () => { wish = null; } }] };
  const s = link.state, on = pointing && pointing.on, thing = on && on.name ? `About: ${on.name}` : "", act = (what) => () => { link.send(what); play(); }, quote = (t) => (t ? `“${t}”` : ""), xr = stage.xr;
  const keys = GUEST ? [] : [
    { label: "Undo", sub: s.before ? quote(s.now.say) : "Nothing to undo", off: !s.before || s.busy, run: act("undo") },
    { label: "Redo", sub: s.after ? quote(s.after.say) : "Nothing to redo", off: !s.after || s.busy, run: act("redo") },
  ];
  if (!stage.vr) keys.unshift({ label: "Send", sub: thing, wide: true, go: true, run: flat.send });
  else if (xr && xr.isSystemKeyboardSupported) keys.push({ label: "Type it", sub: thing || "With the keyboard", after: true, run: type }); // (a keyboard only comes up once you've let go of the trigger)
  if (GUEST) { /* what's going on there isn't yours to stop */ } else if (s.busy) keys.push({ label: "Stop", sub: quote(s.heard), run: act("stop") });
  if (waits && (GUEST || !s.busy)) keys.push({ label: "Load it now", sub: quote(s.now.say), run: () => { hurry = true; play(); } });
  else if (s.retry && !s.busy) keys.push({ label: "Try again", sub: quote(s.heard), run: act("retry") });
  keys.push({ label: "Back to the game", wide: true, run: play });
  const login = signIn(stage.vr), text = GUEST ? `Hold ${stage.vr ? "Y" : "B"}, point at something and say what you'd like to change. ${live.host || "The other player"} sees it first and sends it to Claude.` : login ? login.join(". ") : s.busy ? `${s.text}: ${quote(s.heard)}` : s.phase === "failed" || s.phase === "said" ? s.text : s.now.reply || `Hold ${stage.vr ? "Y" : "B"}, point at something and say what you'd like to change.`;
  return { title: "Builder mode", note: s.waiting ? `${s.waiting} more waiting` : "", text, keys, list: s.recent };
}

/* ---------------------------------------------------------------- every frame */
stage.each = (dt) => {
  look(); live.update();
  const left = stage.source("left"), y = !!(left && left.gamepad && left.gamepad.buttons[5] && left.gamepad.buttons[5].pressed);
  if (y !== pressed) { pressed = y; if (y) down(); else up(); }
  if (mode === "talk" && held() > 0.12) {
    if (attempt(() => point(dt))) { cue("mark"); stage.buzz(which, 0.25, 25); }
    if (pointing) { pointer.ray(o, d, pointing.on && pointing.on.point); pointer.show(pointing.on, pointing.marks); }
  }
  if (mode === "panel") {
    const what = menu();
    if (stage.vr) { const hit = ray() && panel.at(o, d), was = panel.over; panel.over = hit && hit.i >= 0 ? hit.i : null; if (panel.over !== null && panel.over !== was) stage.buzz(which, 0.2, 15); pointer.ray(o, d, hit && hit.p, 1.6); panel.fill(what); } else flat.fill(what);
  }
  if (mode === "play" && (poll -= dt) <= 0) { poll = 0.5; if (waits) steer(); }
  hint = Math.max(0, hint - dt);
  const [text, kind] = status();
  if (stage.vr) { hand.show(text, kind); flat.status(""); } else { hand.show(""); flat.status(text, kind, mic.level); }
  caption.update(dt); hand.update(dt, mic.level); veil.update(dt);
  if (stage.vr) stay.here();
  // Work that has only just begun starts over by itself, so between two requests is a good moment too
  const { busy, waiting, hearing } = link.state;
  stay.update(mode === "play" && !sending && (busy ? performance.now() - began < 4000 : !waiting), lost, hearing > 0);
};
stage.session = (vr) => {
  if (mode === "panel" || mode === "talk") { mic.cancel(); play(); }
  caption.hush(); flat.hush();
  if (vr) { hint = 14; const login = signIn(true); if (login) say(...login, 12); }
};

/* ---------------------------------------------------------------- off we go */
stay.open(boot);
link.open(boot.state, heard, (gone) => { lost = gone; }, GUEST);
live.open(game, GUEST ? { view: (v) => link.tell(v), answer: answered, lost: (gone) => { lost = gone; } } : { news: wished });
if (boot.door && navigator.serviceWorker) navigator.serviceWorker.register("/sw.js").catch(() => {});
steer();
const first = () => flat.first(() => mic.start());
if (GUEST) flat.guest((name) => { live.name = name; live.say({ do: "name", name }); }).then(first);
else mic.allowed().then((yes) => (yes ? mic.start().catch(first) : first()));
addEventListener("pointerdown", on.touch, true);
window.builder = { stage, link, live, mic, open, next: () => next, hurry() { hurry = true; steer(); }, peek: () => ({ mode, on: pointing && pointing.on && pointing.on.name, marks: pointing && pointing.marks.map((m) => [m.name, m.sure, +m.held.toFixed(2)]), over: panel.over, id: stage.now && stage.now.id.slice(0, 7), waits, sending }) };
