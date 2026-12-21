// Read-aloud narration for the storybook.
// Needs window.storybook (from the book's script) and window.NARRATION (from narration/timings.js).
// Reads the visible page(s) left to right, highlights each word as it is spoken, and turns the page
// when the narration ends. On the reveal page it reads the lines, then waits for the taps; the book
// turns itself once the gifts are open, and the narration carries on from there.
(() => {
  const SB = window.storybook, NR = window.NARRATION;
  if (!SB || !NR || !NR.clips) return;
  const book = document.getElementById("book");
  const TURN_WAIT = 1100;     // let the page-turn animation finish before reading
  const GAP = 450;            // pause between the left and right page

  const css = document.createElement("style");
  css.textContent = `
  .nw { border-radius: 3px; transition: background-color .15s, box-shadow .15s; }
  .nw.hl { background: #F3D27A; box-shadow: 0 0 0 2px #F3D27A; }
  .cover .nw.hl { background: rgba(243,210,122,.35); box-shadow: 0 0 0 3px rgba(243,210,122,.35); }
  .rd-play { width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(251,246,236,.35); background: rgba(251,246,236,.10);
    color: #FBF6EC; display: inline-flex; align-items: center; justify-content: center; padding: 0; cursor: pointer;
    transition: background .2s, border-color .2s, transform .2s; }
  .rd-play:hover { background: rgba(251,246,236,.22); border-color: rgba(251,246,236,.6); }
  .rd-play:active { transform: scale(.94); }
  .rd-play:focus-visible { outline: 2px solid #E9B949; outline-offset: 3px; }
  .rd-play svg { width: 16px; height: 16px; fill: currentColor; }
  `;
  document.head.appendChild(css);

  // ---- controls: one small play / pause button beside the page count; the narrator turns the pages
  const bar = document.querySelector(".controls");
  const playBtn = document.createElement("button");
  playBtn.className = "rd-play"; playBtn.id = "rd-play"; playBtn.type = "button"; playBtn.setAttribute("aria-pressed", "false");
  bar.appendChild(playBtn);
  const wrap = playBtn;

  const au = new Audio(); au.preload = "auto";
  let playing = false, queue = [], qi = 0, faceKey = "", timer = 0, times = null, spans = [], lastHl = -1, waitingReveal = false;

  const ICON_PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9.5-5.5z"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="2.5" width="3" height="11" rx="1"/><rect x="9.5" y="2.5" width="3" height="11" rx="1"/></svg>';
  function label() {
    playBtn.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    playBtn.setAttribute("aria-label", playing ? "Pause the narrator" : "Read the book aloud");
    playBtn.title = playing ? "Pause" : "Read it to me";
    playBtn.setAttribute("aria-pressed", playing);
  }
  function coverButton() { label(); }

  // ---- words: split the page's lines into word spans the first time they are read
  function targetsFor(id) {
    if (id === "cover") {
      const c = book.querySelector(".cover"); return c ? [c.querySelector("h1"), c.querySelector(".tagline")] : [];
    }
    const pg = book.querySelector(`.page[data-page="${+id.slice(5)}"]`);
    return pg ? [...pg.querySelectorAll(".verse .ln, .verse .last")] : [];
  }
  function wordSpans(id) {
    const out = [];
    for (const el of targetsFor(id)) {
      if (!el) continue;
      if (!el.dataset.rdWords) {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        for (const n of nodes) {
          const parts = n.textContent.split(/(\s+)/), frag = document.createDocumentFragment();
          for (const p of parts) {
            if (!p) continue;
            if (/^\s+$/.test(p)) frag.appendChild(document.createTextNode(p));
            else { const s = document.createElement("span"); s.className = "nw"; s.textContent = p; frag.appendChild(s); }
          }
          n.replaceWith(frag);
        }
        el.dataset.rdWords = "1";
      }
      out.push(...el.querySelectorAll(".nw"));
    }
    return out;
  }
  function clearHl() { book.querySelectorAll(".nw.hl").forEach(s => s.classList.remove("hl")); lastHl = -1; }

  // ---- what to read for the faces on screen
  function clipsFor(faces) {
    if (faces.length === 1 && faces[0] === 0) return ["cover"];
    return faces.filter(f => f >= 1 && f <= SB.PAGES.length).sort((a, b) => a - b)
      .map(f => `page-${String(f).padStart(2, "0")}`).filter(id => NR.clips[id]);
  }
  function startFaces(delay) {
    clearTimeout(timer); au.pause(); clearHl(); waitingReveal = false;
    queue = clipsFor(SB.visibleFaces()); qi = 0;
    if (!playing) return;
    timer = setTimeout(playCurrent, delay);
  }
  function playCurrent() {
    if (!playing) return;
    if (qi >= queue.length) return finishedFaces();
    const id = queue[qi], c = NR.clips[id];
    spans = wordSpans(id);
    times = spans.length === c.n ? c.t : null;   // if the words on screen changed, read without highlighting
    au.src = c.src; au.currentTime = 0;
    au.play().catch(() => { playing = false; label(); });
  }
  au.addEventListener("ended", () => {
    clearHl(); qi++;
    if (qi < queue.length) timer = setTimeout(playCurrent, GAP); else finishedFaces();
  });
  function finishedFaces() {
    if (!playing) return;
    if (SB.revealShowing() && !SB.revealDone()) { waitingReveal = true; return; }  // wait for the taps
    timer = setTimeout(() => {
      if (!playing) return;
      if (!SB.go(1)) { playing = false; label(); }   // nothing left to turn to: the end
    }, 700);
  }

  // ---- highlight the word being spoken
  function tick() {
    if (playing && times && !au.paused) {
      const t = au.currentTime; let k = -1;
      for (let i = 0; i < times.length; i++) { if (t >= times[i][0] - .03 && t < times[i][1] + .12) { k = i; break; } if (times[i][0] > t) break; }
      if (k !== lastHl) {
        if (lastHl >= 0 && spans[lastHl]) spans[lastHl].classList.remove("hl");
        if (k >= 0 && spans[k]) spans[k].classList.add("hl");
        lastHl = k;
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // ---- play / pause
  function toggle() {
    if (playing) { playing = false; au.pause(); clearTimeout(timer); label(); return; }
    playing = true; label();
    const key = SB.visibleFaces().join(",");
    if (key === faceKey && queue.length && au.src && !au.ended && au.currentTime > 0 && qi < queue.length) {
      au.play().catch(() => { playing = false; label(); });            // resume where it paused
    } else {
      faceKey = key; startFaces(0);
    }
  }
  playBtn.addEventListener("click", e => { e.stopPropagation(); toggle(); });
  wrap.addEventListener("pointerdown", e => e.stopPropagation());

  // ---- follow the book: a turn (by hand or by us) starts that page's narration
  document.addEventListener("book:page", () => {
    coverButton();
    const key = SB.visibleFaces().join(",");
    if (key === faceKey) return;           // the book re-renders after each turn; same pages, keep going
    faceKey = key; startFaces(TURN_WAIT);
  });
  document.addEventListener("book:unwrap", () => { /* the book turns itself when done; book:page picks it up */ });

  faceKey = SB.visibleFaces().join(",");
  queue = clipsFor(SB.visibleFaces());
  coverButton();
  window.narration = { toggle, get playing() { return playing; }, get waitingReveal() { return waitingReveal; }, audio: au };
})();
