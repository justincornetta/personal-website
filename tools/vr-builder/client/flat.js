// Builder mode on an ordinary screen: the same thing with a mouse, a keyboard
// and a text box. It's also what you see before you put the headset on.
import { stage } from "./stage.js";

const $ = (id) => document.getElementById(id);
let x = innerWidth / 2, y = innerHeight / 2, gone = 0;
const move = (e) => { if (e.view.document.pointerLockElement) { x = innerWidth / 2; y = innerHeight / 2; } else { x = e.clientX; y = e.clientY; } };
addEventListener("pointermove", move);

export const flat = {
  move, run: [], seen: "",
  // From your eyes through the mouse
  ray(o, d) { const cam = stage.view[1]; o.setFromMatrixPosition(cam.matrixWorld); d.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(cam).sub(o).normalize(); return true; },
  catch(on) { $("catch").hidden = !on; },
  status(text, kind, loud) { const p = $("pill"); p.hidden = !text; if (!text) return; p.dataset.kind = kind; p.style.setProperty("--loud", Math.min(1, loud * 9).toFixed(2)); const s = p.lastElementChild; if (s.textContent !== text) s.textContent = text; },
  say(title, text, secs) { const t = $("toast"); t.firstElementChild.textContent = title; t.lastElementChild.textContent = text; t.hidden = false; clearTimeout(gone); gone = setTimeout(() => (t.hidden = true), secs * 1000); },
  hush() { $("toast").hidden = true; },
  up() { this.seen = ""; $("sheet").hidden = false; $("say").focus(); },
  down() { $("sheet").hidden = true; if (stage.now) stage.now.frame.contentWindow.focus(); },
  fill(what) {
    const look = JSON.stringify(what);
    if (look === this.seen) return;
    this.seen = look; this.run = what.keys.map((k) => k.run); $("news").textContent = what.text;
    $("keys").replaceChildren(...what.keys.map((k, i) => { const b = document.createElement("button"); b.type = "button"; b.disabled = !!k.off; b.className = `${k.wide ? "wide" : ""} ${k.go ? "go" : ""}`; b.textContent = k.label; if (k.sub) { const s = document.createElement("small"); s.textContent = k.sub; b.append(s); } b.addEventListener("click", () => this.run[i]()); return b; }));
    $("lately").replaceChildren(...what.list.slice(-3).reverse().map((s) => { const l = document.createElement("li"); l.textContent = s; return l; }));
  },
  // What's in the box, which is empty after that
  take() { const t = $("say").value.trim(); $("say").value = ""; return t; },
  // Something your guest would like, for as long as it takes you to decide
  wish(w, about, settle) {
    $("wish").hidden = !w;
    if (!w) return;
    $("who").textContent = `${w.name} would like this`; $("what").textContent = about(w);
    $("yes").onclick = () => settle(w, true); $("no").onclick = () => settle(w, false);
  },
  // You're a guest: what should people call you?
  guest(tell) {
    return new Promise((done) => {
      const known = localStorage.getItem("name") || "";
      $("nick").value = known; $("guest").hidden = false; $("nick").focus();
      $("guest").addEventListener("submit", (e) => { e.preventDefault(); const name = $("nick").value.trim(); localStorage.setItem("name", name); $("guest").hidden = true; tell(name); done(); });
    });
  },
  // Asks for the microphone. Resolves when you've made up your mind
  first(start) {
    return new Promise((done) => {
      $("first").hidden = false; $("hear").focus();
      $("hear").addEventListener("click", async () => { $("hear").disabled = true; try { await start(); } catch (e) { console.warn(e); $("hear").disabled = false; $("hear").textContent = "It's blocked. Allow it in the browser, then try again"; return; } $("first").hidden = true; done(true); });
      $("deaf").addEventListener("click", () => { $("first").hidden = true; done(false); });
    });
  },
  // The headset has a keyboard of its own, which comes up for any text box. You
  // may also just close it, and then there's only a blur
  type() {
    return new Promise((done) => {
      const t = $("type"), end = () => { for (const e of ["change", "blur"]) t.removeEventListener(e, end); t.blur(); done(t.value.trim()); };
      t.blur(); t.value = "";
      for (const e of ["change", "blur"]) t.addEventListener(e, end);
      t.focus();
    });
  },
};
$("say").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); flat.send(); } if (e.key === "Escape") flat.shut(); });
