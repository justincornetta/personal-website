// If the server has gone to sleep, a page that's opened or reloaded here goes
// back to the front door, which wakes it up. Everything else is left alone.
const HOME = DOOR;
addEventListener("install", () => skipWaiting());
addEventListener("activate", (e) => e.waitUntil(clients.claim()));
addEventListener("fetch", (e) => {
  if (HOME && e.request.mode === "navigate" && e.request.destination === "document") e.respondWith(fetch(e.request).then((r) => (r.type === "opaqueredirect" || r.headers.has("x-builder") ? r : Response.redirect(HOME)), () => Response.redirect(HOME)));
});
