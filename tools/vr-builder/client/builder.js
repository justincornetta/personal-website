// Builder mode, in the headset: keeps the right version of the game on stage.
import { adapter } from "./games.js";
import { link } from "./link.js";
import { stage, Version } from "./stage.js";

const boot = JSON.parse(document.getElementById("boot").textContent), game = adapter(boot.game);
let next = null, busy = false, good = null, hurry = false;
const broken = new Set();
const next_ = () => next;

/* ---------------------------------------------------------------- the right version */
const on = { error(v, e) { console.warn("error in", v.id.slice(0, 7), e); }, key() {}, touch() {} };
stage.crashed = (v, e) => { console.warn("crashed", e); };
// The version you should be playing: the newest, unless it doesn't work
function goal() { const { now, before } = link.state; return !broken.has(now.id) ? now.id : good && good !== now.id ? good : before && !broken.has(before.id) ? before.id : null; }
async function steer() {
  const id = goal(), have = stage.now;
  if (busy) return;
  if (!id || (have && have.id === id)) { if (next) { next.remove(); next = null; } return; }
  if (!next || next.id !== id) { if (next) next.remove(); next = new Version(id, game, on); }
  const v = next;
  try { await v.fetched; } catch (e) { fail(v, e); return; }
  if (v !== next || busy) return;
  if (have && game.busy(have.win) && !hurry) return;
  swap();
}
async function swap() {
  const v = next, old = stage.now;
  next = null; busy = true; hurry = false;
  const keep = old ? game.save(old.win) : null, t0 = performance.now();
  if (old) { stage.freeze(true); stage.dark = true; }
  try {
    await v.start();
    const t1 = performance.now();
    v.enter(); stage.frozen = false;
    await game.restore(v.win, keep, stage.vr);
    await stage.settle(8);
    if (old) old.remove();
    good = v.id;
    window.vrbTimes = [...(window.vrbTimes || []), [t1 - t0, performance.now() - t1]];
  } catch (e) { stage.frozen = false; if (old) { old.enter(); old.hush(false); } fail(v, e); }
  stage.dark = false; busy = false;
  steer();
}
function fail(v, e) {
  console.warn("This version doesn't work:", e);
  if (v === next) next = null;
  v.remove(); broken.add(v.id);
  link.send("broke", { id: v.id, error: String((e && e.stack) || e), fatal: true });
  if (!busy) steer();
}
link.open(boot.state, steer, () => {});
steer();
window.builder = { stage, link, next: next_, steer, hurry() { hurry = true; steer(); } };
