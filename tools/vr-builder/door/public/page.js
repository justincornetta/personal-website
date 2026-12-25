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
const show = (id) => { for (const q of ["form", "ways", "two", "more"]) $(q).hidden = q !== id && !((q === "more" || q === "two") && id === "ways"); };

function phrase(text, button, act) {
  show("form"); say(text); $("go").textContent = button; $("phrase").autocomplete = act === "set" ? "new-password" : "current-password"; $("phrase").focus();
  $("form").onsubmit = async (e) => {
    e.preventDefault(); $("go").disabled = true;
    try { await ask(act, { phrase: $("phrase").value, code: token }); inside(); } catch (err) { say(err.message); $("phrase").select(); } finally { $("go").disabled = false; }
  };
}
// You're in. On the headset that means straight into the game
function inside() {
  if (HEADSET) { enter("wake"); return; }
  show("ways"); say("You're signed in on this computer.");
}
async function enter(act) {
  show(""); say("Waking your server up. This takes about ten seconds.");
  try { const { go } = await ask(act); say("Here we go."); location.replace(go); } catch (e) { say(e.message); $("ways").hidden = false; $("send").hidden = HEADSET; $("here").textContent = "Try again"; }
}
// You were invited. It only works while the one who invited you is playing
function welcome() {
  show("ways"); $("two").hidden = $("more").hidden = true; say("You're invited to play. Where would you like to?");
  $("send").hidden = !token; $("send").textContent = "In my headset"; $("here").textContent = "On this computer"; $("here").onclick = visit;
  if (HEADSET) visit();
}
async function visit() {
  show("");
  for (let n = 0; ; n++) {
    try { const { go } = await ask("visit"); if (go) { say("Here we go."); location.replace(go); return; } } catch (e) { say(e.message); return; }
    if (n > 60) { say("Nobody's playing yet. Open this page again when they are."); return; }
    say("Waiting for the other player to open the game. You'll go in by yourself once they have.");
    await new Promise((r) => setTimeout(r, 10e3));
  }
}
$("show").addEventListener("change", (e) => { $("phrase").type = e.target.checked ? "text" : "password"; });
$("here").onclick = () => enter("wake");
$("second").addEventListener("click", () => enter("second"));
$("invite").addEventListener("click", async () => {
  try {
    const { link } = await ask("invite");
    $("url").value = link; $("url").hidden = false;
    say(await navigator.clipboard.writeText(link).then(() => "The link is copied. Send it to the second player. It works for a week.", () => "Here's the link for the second player. It works for a week.")); $("url").select();
  } catch (e) { say(e.message); }
});
$("send").addEventListener("click", async () => {
  const tab = open("", "_blank"); // (it has to open right on the click)
  try { const link = what === "join" ? `${location.origin}/#join=${token}` : (await ask("link")).link, to = `https://www.oculus.com/open_url/?url=${encodeURIComponent(link)}`; if (tab) { tab.opener = null; tab.location = to; } else location.href = to; say("Pick your headset on Meta's page, then put it on. The link is waiting there."); } catch (e) { if (tab) tab.close(); say(e.message); }
});

try {
  if (what === "in" && token) { await ask("in", { link: token }); inside(); } else if (what === "join" && token) { await ask("join", { link: token }); welcome(); } else {
    const s = await ask("state");
    if (what === "set" && token) phrase("Choose a passphrase for builder mode, 12 characters or more. A few words in a row work well, and you'll rarely have to type it.", "Save it", "set");
    else if (s.in) inside(); else if (s.guest) welcome(); else if (s.set) phrase("This is private. What's the passphrase?", "Come in", "in"); else say("There's no passphrase yet. Use the link Claude gave you.");
  }
} catch (e) { say(e.message); }
