// G6 browser check: the Reading and Math screens at 320, 360, 390, 412, 600,
// 768 and 1024 px wide, in the states a child sees (before speaking, after a
// wrong try, after a success). In every one: no two interactive elements
// overlap, nothing is cut off at the left or right edge, the controls are on
// screen, and Edu's area is never a black box. Screenshots go to the out dir.
//
// This is Chromium with a phone user agent; it is NOT the Samsung browser.
//
//   node scripts/launch-checks/g6-layout.mjs [outDir] [--widths 320,412]
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  BASE,
  check,
  clipped,
  interactiveBoxes,
  openBrowser,
  overlaps,
  stubSupabase,
  stubTranscription,
  writeFakeVoice,
} from "./harness.mjs";

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const out = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "docs/launch-checks/layout";
await mkdir(out, { recursive: true });
const WIDTHS = arg("widths")?.split(",").map(Number) ?? [320, 360, 390, 412, 600, 768, 1024];
const HEIGHT = { 320: 640, 360: 760, 390: 844, 412: 915, 600: 960, 768: 1024, 1024: 768 };
const failures = [];
const voice = await writeFakeVoice(join(tmpdir(), "launch-g6-voice.wav"));

async function edu(page) {
  return page.evaluate(() => {
    const slot = document.querySelector(".ls-edu-slot");
    if (!slot) return { found: false };
    const r = slot.getBoundingClientRect();
    const canvas = slot.querySelector("canvas");
    const img = slot.querySelector("img");
    return {
      found: true,
      renderer: slot.getAttribute("data-edu-renderer"),
      status: slot.querySelector("[data-rive-status]")?.getAttribute("data-rive-status") ?? null,
      element: canvas ? "canvas" : img ? "img" : "none",
      w: r.width,
      h: r.height,
    };
  });
}

/** Whether Edu's area, as painted, is mostly black. */
async function eduLooksBlack(page) {
  const slot = page.locator(".ls-edu-slot").first();
  if (!(await slot.count())) return false;
  const png = await slot.screenshot().catch(() => null);
  if (!png) return false;
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, c.width, c.height);
    let dark = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 4 * 7) {
      n++;
      if (data[i] < 24 && data[i + 1] < 24 && data[i + 2] < 24) dark++;
    }
    return dark / n > 0.5;
  }, png.toString("base64"));
}

async function verify(page, label, file) {
  await page.waitForTimeout(500);
  const { boxes, vw, vh } = await interactiveBoxes(page);
  const over = overlaps(boxes);
  const cut = clipped(boxes, vw);
  const below = boxes.filter((b) => b.y + b.h > vh + 1 || b.y < -1).map((b) => `${b.label} is off screen vertically (${Math.round(b.y)}..${Math.round(b.y + b.h)}, viewport ${vh})`);
  check(over.length === 0, `${label}: no overlapping controls${over.length ? ` — ${over.join("; ")}` : ""}`, failures);
  check(cut.length === 0, `${label}: nothing cut off at the sides${cut.length ? ` — ${cut.join("; ")}` : ""}`, failures);
  check(below.length === 0, `${label}: every control on screen${below.length ? ` — ${below.join("; ")}` : ""}`, failures);
  const black = await eduLooksBlack(page);
  check(!black, `${label}: Edu is not a black box`, failures);
  await page.screenshot({ path: join(out, file) });
}

for (const width of WIDTHS) {
  for (const kind of ["reading", "math"]) {
    const { browser, context } = await openBrowser({ width, height: HEIGHT[width], mobile: width < 768, fakeAudio: voice });
    await stubSupabase(context);
    const stt = await stubTranscription(context);
    const page = await context.newPage();
    await page.goto(`${BASE}/${kind}`, { waitUntil: "networkidle", timeout: 120000 });
    await page.waitForTimeout(1500);
    const e = await edu(page);
    if (width === 412) console.log(`      Edu at 412 (${kind}): ${JSON.stringify(e)}`);
    await verify(page, `${kind} ${width}px start`, `${kind}-${width}-1-start.png`);
    const attempt = kind === "reading" ? "Your turn" : "Your turn";
    if (kind === "reading") await page.getByRole("button", { name: "Listen", exact: true }).click();
    await page.waitForTimeout(kind === "reading" ? 2500 : 300);
    await verify(page, `${kind} ${width}px ready`, `${kind}-${width}-2-ready.png`);
    stt.setTranscripts(kind === "reading" ? "zed" : "seven");
    await page.getByRole("button", { name: attempt, exact: true }).click();
    await page.waitForTimeout(4000);
    await verify(page, `${kind} ${width}px after a wrong try`, `${kind}-${width}-3-wrong.png`);
    stt.setTranscripts(kind === "reading" ? "a" : "0");
    const again = page.getByRole("button", { name: kind === "reading" ? "Try again" : "Your turn", exact: true });
    await again.click();
    await page.waitForTimeout(2500);
    await verify(page, `${kind} ${width}px after a success`, `${kind}-${width}-4-success.png`);
    await browser.close();
  }
}
console.log(failures.length ? `\n${failures.length} check(s) failed` : "\nAll G6 layout checks passed");
process.exit(failures.length ? 1 : 0);
