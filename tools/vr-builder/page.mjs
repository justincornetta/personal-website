// Each version of the game runs in a page of its own inside builder mode's page
// (client/stage.js). It's the game's own index.html with small changes: three.js
// comes from the shared copy, and builder mode starts the main script itself, so
// that it notices when that fails.
const MAP = /<script type="importmap">([\s\S]*?)<\/script>/, MAIN = /<script type="module" src="(\/[^"]+)"><\/script>/;

export const starts = (html) => MAP.test(html) && MAIN.test(html);

export function page(html, { id, game, files }) {
  const at = (p) => `/v/${id}/${p}`, main = MAIN.exec(html)[1].slice(1);
  const scripts = [...files.keys()].filter((f) => f.endsWith(".js") && !f.startsWith("vendor/")).map((f) => at(`${game}/${f}`));
  const boot = JSON.stringify({ main: at(main), scripts }).replace(/</g, "\\u003c");
  return html
    .replace(/<link rel="preload"[^>]*as="script"[^>]*>\n?/g, "")
    .replace(MAP, (_, json) => { const map = JSON.parse(json); map.imports.three = "/builder/three.js"; return `<script type="importmap">${JSON.stringify(map)}</script>`; })
    .replace(MAIN, "")
    .replace(/<head>/, () => `<head>\n<script>parent.vrb.boot(window, ${boot}, (u) => import(u));</script>`)
    .replace(/<\/head>/, () => "<style>html, body { background: transparent !important; }</style>\n</head>");
}
