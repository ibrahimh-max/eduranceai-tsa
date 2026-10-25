// Builds the local audition page, audition/index.html: for every clip on the
// regeneration list (and every clip the local fix replaced), the original,
// what ships now, the local fix and each regenerated take, side by side with
// players. Pick the best by ear; the page shows the command that ships it.
//
//   npx vite-node scripts/build-audition.ts     then open audition/index.html
//
// Local only: audition/ is gitignored and nothing here is shipped.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { REGEN_VARIANTS, REGENERATE } from "./audio/regenerateList";

const ROOT = resolve("audition");
mkdirSync(ROOT, { recursive: true });
const rel = (p: string) => p.replace(/\\/g, "/");
const fixed = existsSync(join(ROOT, "local-fix")) ? readdirSync(join(ROOT, "local-fix")) : [];
const entries = [
  ...REGENERATE,
  ...fixed
    .filter((f) => !REGENERATE.some((r) => r.file === f))
    .map((f) => ({ file: f, say: "", why: "failed the measured checks; the local fix was shipped" })),
];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
function option(file: string, value: string, label: string, src: string | null) {
  if (!src) return `<td class="none">${label}<br><small>not made yet</small></td>`;
  return `<td><label><input type="radio" name="${esc(file)}" value="${value}"> ${label}</label><br><audio controls preload="none" src="${esc(src)}"></audio></td>`;
}
const rows = entries.map((e) => {
  const stem = e.file.replace(/\.mp3$/, "");
  const old = existsSync(join(ROOT, "old", e.file)) ? `old/${e.file}` : null;
  const now = existsSync(resolve("public/audio", e.file)) ? `../public/audio/${e.file}` : null;
  const fix = existsSync(join(ROOT, "local-fix", e.file)) ? `local-fix/${e.file}` : null;
  const takes = Array.from({ length: REGEN_VARIANTS }, (_, i) => {
    const p = join(ROOT, "candidates", stem, `v${i + 1}.mp3`);
    return option(e.file, `v${i + 1}`, `Take ${i + 1}`, existsSync(p) ? rel(`candidates/${stem}/v${i + 1}.mp3`) : null);
  });
  return `<tr data-file="${esc(e.file)}"><th>${esc(e.file)}<br><small>${esc(e.say ? `says "${e.say}"` : "")}</small><br><small class="why">${esc(e.why)}</small></th>
${option(e.file, "keep", "Original", old ?? now)}
${option(e.file, "now", "Shipped now", now)}
${option(e.file, "fix", "Local fix", fix)}
${takes.join("\n")}</tr>`;
});

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Clip audition</title>
<style>
:root{--ink:#14211b;--soft:#5b6b63;--line:#dfe7e2;--bg:#fbfcfb;--accent:#0f766e}
body{margin:16px;font:14px system-ui,sans-serif;color:var(--ink);background:var(--bg)}
h1{font-size:20px;margin:0 0 4px}p{color:var(--soft);max-width:70ch}
table{border-collapse:collapse;width:100%;background:#fff}
th,td{border:1px solid var(--line);padding:8px;vertical-align:top;text-align:left}
th{width:220px}small{color:var(--soft)}.why{display:block;margin-top:2px}
td.none{color:var(--soft)}audio{width:190px;height:32px;margin-top:4px}
#out{white-space:pre-wrap;background:#0f172a;color:#e2e8f0;padding:12px;border-radius:8px;font:13px ui-monospace,monospace}
button{font:inherit;padding:6px 12px;border-radius:8px;border:1px solid var(--accent);background:var(--accent);color:#fff;cursor:pointer}
</style></head><body>
<h1>Clip audition</h1>
<p>Listen to each version and pick the best. "Original" is the clip before this round; "Local fix" is the same recording trimmed and levelled; "Take 1-3" are new recordings (make them with <code>npx vite-node scripts/regenerate-clips.ts --apply</code>, then rebuild this page). Pronunciation was not checked by a machine: your ear decides. Your picks are remembered in this browser.</p>
<table><thead><tr><th>Clip</th><th>Original</th><th>Shipped now</th><th>Local fix</th>${Array.from({ length: REGEN_VARIANTS }, (_, i) => `<th>Take ${i + 1}</th>`).join("")}</tr></thead>
<tbody>
${rows.join("\n")}
</tbody></table>
<h2>Commands for your picks</h2>
<p>Run these from the project folder to ship what you chose (the old files are kept in <code>audition/old/</code>).</p>
<div id="out">Pick a version above.</div>
<p><button id="copy" type="button">Copy commands</button></p>
<script>
const KEY = "clip-audition-picks";
let picks = {};
try { picks = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch {}
for (const [file, value] of Object.entries(picks)) {
  const el = document.querySelector('input[name="' + CSS.escape(file) + '"][value="' + value + '"]');
  if (el) el.checked = true;
}
function render() {
  const lines = Object.entries(picks)
    .filter(([, v]) => v === "fix" || /^v\\d+$/.test(v))
    .map(([file, v]) => "npx vite-node scripts/regenerate-clips.ts --promote " + file + "=" + v);
  document.getElementById("out").textContent = lines.length ? lines.join("\\n") : "Nothing to ship yet (Original / Shipped now need no command).";
}
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t && t.type === "radio") { picks[t.name] = t.value; try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch {} render(); }
});
document.getElementById("copy").addEventListener("click", () => navigator.clipboard?.writeText(document.getElementById("out").textContent));
render();
</script>
</body></html>
`;
writeFileSync(join(ROOT, "index.html"), html);
console.log(`wrote ${join(ROOT, "index.html")} (${entries.length} clips)`);
