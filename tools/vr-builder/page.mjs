// Each version of the game runs in a page of its own inside builder mode's page
// (client/stage.js). It's the game's own index.html with small changes: three.js
// comes from the shared copy, and builder mode starts the main script itself, so
// that it notices when that fails.
const MAP = /<script type="importmap">([\s\S]*?)<\/script>/, MAIN = /<script type="module" src="(\/[^"]+)"><\/script>/;

export const starts = (html) => MAP.test(html) && MAIN.test(html);

export function page(html, { id, game, files }) {
  const at = (p) => `/v/${id}/${p}`, main = MAIN.exec(html)[1].slice(1);
  const scripts = [...files.keys()].filter((f) => f.endsWith(".js") && !f.startsWith("vendor/")).map((f) => at(`${game}/${f}`));
  const boot = JSON.stringify({ main: at(main), scripts }), map = JSON.parse(MAP.exec(html)[1]), safe = (json) => json.replace(/</g, "\\u003c");
  map.imports.three = "/builder/three.js";
  // (the import map has to be there before anything asks for a script)
  return html
    .replace(/<link rel="preload"[^>]*as="script"[^>]*>\n?/g, "").replace(MAP, "").replace(MAIN, "")
    .replace(/<head>/, () => `<head>\n<script type="importmap">${safe(JSON.stringify(map))}</script>\n<script>parent.vrb.boot(window, ${safe(boot)}, (u) => import(u));</script>`)
    .replace(/<\/head>/, () => "<style>html, body { background: transparent !important; }</style>\n</head>");
}
