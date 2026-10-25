// Draws every letter and digit trace on one sheet, to check the shapes by eye
// against school print handwriting: the path, the start point (green dot),
// each stroke's number at its start, and arrows showing which way it goes.
//
//   npx vite-node scripts/writing-trace-sheet.ts [out.png]
//
// Writes the sheet as HTML and, with Playwright's Chromium, as a PNG
// (default docs/launch-checks/writing-traces.png).
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { chromium } from "playwright-core";
import { getWritingItems } from "../src/modules/writing";
import { sampleCharacterStrokes, type Point } from "../src/modules/writing/strokeSampling";

const out = resolve(process.argv[2] ?? "docs/launch-checks/writing-traces.png");
const COLORS = ["#0f766e", "#b45309", "#7c3aed", "#be123c", "#1d4ed8"];

function arrow(a: Point, b: Point, color: string): string {
  const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return `<path d="M-4,-3 L3,0 L-4,3 Z" fill="${color}" transform="translate(${b.x},${b.y}) rotate(${angle})"/>`;
}

function cell(label: string, kind: string, strokes: Point[][]): string {
  const parts: string[] = [];
  strokes.forEach((points, si) => {
    const color = COLORS[si % COLORS.length];
    const d = points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    parts.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>`);
    for (const f of [0.25, 0.55, 0.85]) {
      const i = Math.max(1, Math.floor(points.length * f));
      parts.push(arrow(points[i - 1], points[i], color));
    }
    const s = points[0];
    parts.push(`<circle cx="${s.x}" cy="${s.y}" r="4.5" fill="#16a34a" stroke="white" stroke-width="1.2"/>`);
    parts.push(`<text x="${s.x + 5}" y="${s.y - 4}" font-size="9" font-weight="700" fill="${color}">${si + 1}</text>`);
  });
  return `<figure><svg viewBox="-6 -6 112 112" width="150" height="150">
<rect x="0" y="0" width="100" height="100" fill="#fffdf7" stroke="#e5e7eb"/>
<line x1="0" y1="10" x2="100" y2="10" stroke="#e5e7eb"/><line x1="0" y1="50" x2="100" y2="50" stroke="#f1f5f9" stroke-dasharray="3 3"/><line x1="0" y1="90" x2="100" y2="90" stroke="#e5e7eb"/>
${parts.join("\n")}</svg><figcaption>${kind === "number" ? "digit" : "letter"} <b>${label}</b> · ${strokes.length} stroke${strokes.length > 1 ? "s" : ""}</figcaption></figure>`;
}

// The items the Writing screen traces (routes/writing.tsx).
const items = getWritingItems().filter((i) => i.supportLevel === "trace" && i.kind !== "word");
const html = `<!doctype html><meta charset="utf-8"><title>Writing traces</title>
<style>body{font:13px system-ui,sans-serif;margin:16px;background:white;color:#111}
main{display:grid;grid-template-columns:repeat(9,160px);gap:6px}figure{margin:0;text-align:center}
figcaption{margin-top:2px}h1{font-size:16px;margin:0 0 4px}p{margin:0 0 12px;color:#555}</style>
<h1>Writing traces: every letter and digit</h1>
<p>Green dot = start. Numbers = stroke order. Arrows = direction. Guide lines at the top, middle and base.</p>
<main>${items.map((i) => cell(i.label, i.kind, sampleCharacterStrokes(i))).join("\n")}</main>`;

mkdirSync(dirname(out), { recursive: true });
const htmlPath = out.replace(/\.png$/, ".html");
writeFileSync(htmlPath, html);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1.5 });
await page.setContent(html);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
console.log(`wrote ${htmlPath} and ${out} (${items.length} characters)`);
