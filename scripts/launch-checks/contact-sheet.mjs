// Puts a selection of layout screenshots on one small JPEG for the docs (the
// full set from g6-layout.mjs is large and is not committed).
//
//   node scripts/launch-checks/contact-sheet.mjs <screenshotDir> <out.jpg> <name> [<name> ...]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [dir, out, ...names] = process.argv.slice(2);
const cells = names
  .map((name) => {
    const b64 = readFileSync(join(dir, name)).toString("base64");
    return `<figure><img src="data:image/png;base64,${b64}"><figcaption>${name.replace(".png", "")}</figcaption></figure>`;
  })
  .join("");
const html = `<!doctype html><style>body{margin:8px;font:12px system-ui;background:#fff}
main{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start}figure{margin:0;text-align:center}
img{height:420px;border:1px solid #ddd;display:block}</style><main>${cells}</main>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.setContent(html);
await page.screenshot({ path: out, fullPage: true, type: "jpeg", quality: 72 });
await browser.close();
console.log(`wrote ${out}`);
