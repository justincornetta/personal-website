// Background music for the storybook (made by scripts/make_music.py).
// Cover: "We Wish You a Merry Christmas" music box. It starts on the first tap (browsers don't let
// sound start by itself), dips under the narrator, and fades out when the page turns.
// Last page: "Silent Night". It starts softly as the page opens, stays soft under the narrator, then
// swells once the narrator finishes (or, with no narrator, once she has had time to read the page).
// It keeps playing through "The End" and fades out if she turns back.
// Uses Web Audio, because iPhones ignore the volume setting on <audio> elements.
(() => {
  const SB = window.storybook;
  if (!SB) return;
  const N = SB.PAGES.length, LAST = N;              // face 15: the "happily ever after" page
  const TRACKS = { intro: "music/wewish.m4a", outro: "music/silent.m4a" };
  const VOL = { intro: .5, introUnder: .16, outroSoft: .14, outroFull: .62 };
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch { /* not supported */ }  // iPhone: play with the silent switch on, like the narrator

  const ctx = new AC();
  const bufs = {};
  for (const [k, url] of Object.entries(TRACKS)) {
    fetch(url).then(r => r.arrayBuffer())
      .then(a => new Promise((ok, no) => ctx.decodeAudioData(a, ok, no)))
      .then(b => { bufs[k] = b; sync(); })
      .catch(() => {});
  }

  let unlocked = false, cur = null;   // cur: { name, src, gain, swelled, timer }
  const nar = () => window.narration;
  const narratorSpeaking = () => { const n = nar(); return !!(n && n.playing && n.audio && !n.audio.paused && !n.audio.ended); };

  function ramp(g, v, secs) {
    const t = ctx.currentTime;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(v, t + secs);
  }
  function stop(secs = 1.4) {
    if (!cur) return;
    const c = cur; cur = null; clearTimeout(c.timer);
    ramp(c.gain, 0, secs);
    try { c.src.stop(ctx.currentTime + secs + .05); } catch { /* not supported */ }
  }
  function start(name) {
    if (!bufs[name] || !unlocked) return;
    stop(.8);
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = bufs[name]; gain.gain.value = 0;
    src.connect(gain); gain.connect(ctx.destination);
    const c = { name, src, gain, swelled: false, timer: 0 };
    src.onended = () => { if (cur === c) cur = null; };
    src.start();
    cur = c;
    if (name === "outro") {
      // with no narrator, swell once she has had about as long as the narrator takes to read it
      const clip = window.NARRATION && window.NARRATION.clips && window.NARRATION.clips[`page-${String(LAST).padStart(2, "0")}`];
      c.timer = setTimeout(() => { if (cur === c && !narratorSpeaking()) { c.swelled = true; level(2.5); } },
        ((clip ? clip.dur : 8) + 2.2) * 1000);
    }
    level(name === "outro" ? 2 : .6);
  }
  function level(secs = .5) {
    if (!cur) return;
    const v = cur.name === "intro" ? (narratorSpeaking() ? VOL.introUnder : VOL.intro)
      : (cur.swelled && !narratorSpeaking() ? VOL.outroFull : VOL.outroSoft);
    ramp(cur.gain, v, secs);
  }

  // which music belongs on the faces showing now: each arrival on the cover or the last page plays it once
  let want = null, startedWant = false;
  const wanted = () => { const f = SB.visibleFaces(); return f.length === 1 && f[0] === 0 ? "intro" : f.some(x => x >= LAST) ? "outro" : null; };
  function sync() {
    const w = wanted();
    if (w !== want) { want = w; startedWant = false; if (cur && cur.name !== w) stop(cur.name === "intro" ? 3 : 1.6); }   // the cover music trails off into page 1
    if (want && !startedWant && unlocked && bufs[want]) { startedWant = true; start(want); }
  }
  document.addEventListener("book:page", sync);

  // the first tap or key unlocks sound; wait a moment so a tap that turns the page doesn't start the cover music
  function unlock() {
    if (ctx.state !== "running") ctx.resume().catch(() => {});
    if (unlocked) return;
    unlocked = true;
    setTimeout(sync, 80);
  }
  ["pointerdown", "touchend", "click", "keydown"].forEach(ev => window.addEventListener(ev, unlock, true));

  // follow the narrator: dip under the voice, swell on the last page when the voice is done
  function hookNarrator() {
    const n = nar(); if (!n || !n.audio || n.audio._musicHooked) return !!(n && n.audio);
    n.audio._musicHooked = true;
    n.audio.addEventListener("play", () => level(.5));
    n.audio.addEventListener("pause", () => level(.8));
    n.audio.addEventListener("ended", () => {
      if (cur && cur.name === "outro" && /page-\d+\.mp3/.test(n.audio.src) && +n.audio.src.match(/page-(\d+)\.mp3/)[1] >= LAST) {
        cur.swelled = true; clearTimeout(cur.timer); level(1.8);
      } else level(.8);
    });
    return true;
  }
  if (!hookNarrator()) window.addEventListener("load", hookNarrator);

  // phones: hush when the tab is hidden
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) ctx.suspend().catch(() => {}); else if (unlocked) ctx.resume().catch(() => {});
  });

  window.bookMusic = { ctx, get playing() { return cur && cur.name; }, get level() { return cur ? cur.gain.gain.value : 0; }, get swelled() { return !!(cur && cur.swelled); } };
})();
