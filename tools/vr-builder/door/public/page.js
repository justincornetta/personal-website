const $ = (id) => document.getElementById(id), say = (t) => { $("say").textContent = t; };
const HEADSET = /OculusBrowser|Quest/i.test(navigator.userAgent), [what, token] = location.hash.slice(1).split("=");
if (token) history.replaceState(null, "", "/"); // so it isn't left in the address bar

async function ask(act, body = {}) {
  let r;
  try { r = await fetch("/api/door", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ do: act, ...body }) }); } catch { throw new Error("There's no connection. Try again in a moment."); }
  const a = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(a.error || "Something went wrong. Try again in a minute.");
  return a;
}
const show = (id) => { for (const q of ["form", "ways", "more"]) $(q).hidden = q !== id && !(q === "more" && id === "ways"); };

function phrase(text, button, act) {
  show("form"); say(text); $("go").textContent = button; $("phrase").autocomplete = act === "set" ? "new-password" : "current-password"; $("phrase").focus();
  $("form").onsubmit = async (e) => {
    e.preventDefault(); $("go").disabled = true;
    try { await ask(act, { phrase: $("phrase").value, code: token }); inside(); } catch (err) { say(err.message); $("phrase").select(); } finally { $("go").disabled = false; }
  };
}
// You're in. On the headset that means straight into the game
function inside() {
  if (HEADSET) { enter(); return; }
  show("ways"); say("You're signed in on this computer.");
}
async function enter() {
  show(""); say("Waking your server up. This takes about ten seconds.");
  try { const { go } = await ask("wake"); say("Here we go."); location.replace(go); } catch (e) { say(e.message); $("ways").hidden = false; $("send").hidden = HEADSET; $("here").textContent = "Try again"; }
}
$("show").addEventListener("change", (e) => { $("phrase").type = e.target.checked ? "text" : "password"; });
$("here").addEventListener("click", enter);
$("send").addEventListener("click", async () => {
  const tab = open("", "_blank"); // (it has to open right on the click)
  try { const { link } = await ask("link"), to = `https://www.oculus.com/open_url/?url=${encodeURIComponent(link)}`; if (tab) { tab.opener = null; tab.location = to; } else location.href = to; say("Pick your headset on Meta's page, then put it on. The link is waiting there."); } catch (e) { if (tab) tab.close(); say(e.message); }
});

try {
  if (what === "in" && token) { await ask("in", { link: token }); inside(); } else {
    const s = await ask("state");
    if (what === "set" && token) phrase("Choose a passphrase for builder mode, 12 characters or more. A few words in a row work well, and you'll rarely have to type it.", "Save it", "set");
    else if (s.in) inside(); else if (s.set) phrase("This is private. What's the passphrase?", "Come in", "in"); else say("There's no passphrase yet. Use the link Claude gave you.");
  }
} catch (e) { say(e.message); }
