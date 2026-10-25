// Button layout check (Reading, Math, Writing) at 320, 360, 390, 412, 600, 768
// and 1024 px, each with text at 100%, 130% and 150% (like a phone's font size
// / display size setting). In every state checked, for every visible button:
//   - no two buttons' boxes intersect;
//   - it stays inside the screen with a side gutter of at least 16 px;
//   - it is fully on screen (not pushed below the bottom), and nothing scrolled;
//   - its tap target is at least 44 x 44 px;
//   - its label is not clipped (no text overflowing the button or its spans).
// Chromium only (Playwright); not the Samsung browser.
//
//   node scripts/launch-checks/buttons-layout.mjs [--widths 412] [--scales 1.5] [--only math]
//       [--shots dir] [--shot math-412-150]   (saves a screenshot per checked state)
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BASE, openBrowser, stubSupabase, stubTranscription, writeFakeVoice } from "./harness.mjs";

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const WIDTHS = arg("widths")?.split(",").map(Number) ?? [320, 360, 390, 412, 600, 768, 1024];
const SCALES = arg("scales")?.split(",").map(Number) ?? [1, 1.3, 1.5];
const ONLY = arg("only");
const SHOTS = arg("shots");
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const HEIGHT = { 320: 640, 360: 760, 390: 844, 412: 915, 600: 960, 768: 1024, 1024: 768 };
const GUTTER = 16;
const MIN_TAP = 44;
const failures = [];
let checks = 0;
const voice = await writeFakeVoice(join(tmpdir(), "buttons-layout-voice.wav"));

/** Text-only scaling, as a phone's font size setting does: every element's
 *  computed font size times `factor` (boxes set in px or rem do not grow). */
async function scaleText(page, factor) {
  await page.evaluate((f) => {
    const els = [...document.querySelectorAll("body *")];
    for (const el of els) {
      if (!el.hasAttribute("data-ts")) continue;
      const orig = el.getAttribute("data-ts-orig");
      if (orig) el.style.setProperty("font-size", orig);
      else el.style.removeProperty("font-size");
      el.removeAttribute("data-ts");
      el.removeAttribute("data-ts-orig");
    }
    if (f === 1) return;
    const sizes = els.map((el) => parseFloat(getComputedStyle(el).fontSize));
    els.forEach((el, i) => {
      el.setAttribute("data-ts", "");
      el.setAttribute("data-ts-orig", el.style.getPropertyValue("font-size"));
      el.style.setProperty("font-size", `${sizes[i] * f}px`, "important");
    });
  }, factor);
  await page.waitForTimeout(80);
}

async function measure(page) {
  return page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('button, [role="button"]')) {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      let hidden = false;
      for (let a = el; a; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) === 0) hidden = true;
      }
      if (hidden) continue;
      // A label is clipped if the button or any element inside it holds text
      // wider or taller than its own box.
      let clipped = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
      for (const inner of el.querySelectorAll("*")) {
        if (!inner.textContent?.trim() || inner.closest("svg")) continue;
        if (inner.scrollWidth > inner.clientWidth + 1 && getComputedStyle(inner).overflow !== "visible") clipped = true;
        const ir = inner.getBoundingClientRect();
        if (ir.width > 0 && (ir.left < r.left - 1 || ir.right > r.right + 1)) clipped = true;
      }
      out.push({
        label: el.getAttribute("aria-label") || el.textContent.trim().slice(0, 30) || "button",
        text: el.textContent.trim(),
        x: r.left,
        y: r.top,
        w: r.width,
        h: r.height,
        clipped,
      });
    }
    // The scene is one screen: anything scrolled means content spilled.
    const scrolled = [document.scrollingElement, ...document.querySelectorAll("body *")]
      .filter((el) => el && (el.scrollLeft > 0 || el.scrollTop > 0))
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]} scrolled ${el.scrollLeft},${el.scrollTop}`);
    return { buttons: out, vw: document.documentElement.clientWidth, vh: window.innerHeight, scrolled };
  });
}

function judge(label, { buttons, vw, vh, scrolled }) {
  const problems = [...scrolled.map((s) => `the screen moved: ${s}`)];
  for (let i = 0; i < buttons.length; i++) {
    const a = buttons[i];
    if (a.x < GUTTER - 0.5 || a.x + a.w > vw - GUTTER + 0.5) {
      problems.push(`${a.label} is outside the ${GUTTER}px gutter (${Math.round(a.x)}..${Math.round(a.x + a.w)} of ${vw})`);
    }
    if (a.y < -0.5 || a.y + a.h > vh + 0.5) problems.push(`${a.label} is off the screen (${Math.round(a.y)}..${Math.round(a.y + a.h)} of ${vh})`);
    if (a.w < MIN_TAP - 0.5 || a.h < MIN_TAP - 0.5) problems.push(`${a.label} is smaller than ${MIN_TAP}px (${Math.round(a.w)}x${Math.round(a.h)})`);
    if (a.clipped) problems.push(`${a.label}'s label is clipped ("${a.text}")`);
    for (let j = i + 1; j < buttons.length; j++) {
      const b = buttons[j];
      const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ix > 0.5 && iy > 0.5) problems.push(`${a.label} overlaps ${b.label} (${Math.round(ix)}x${Math.round(iy)}px)`);
    }
  }
  checks++;
  if (problems.length) {
    failures.push(`${label}: ${problems.join("; ")}`);
    console.log(`FAIL  ${label}: ${problems.join("; ")}`);
  } else {
    console.log(`PASS  ${label} (${buttons.length} buttons)`);
  }
}

/** Freezes the page's timers while `fn` runs (a success screen stays put). */
async function held(page, fn) {
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 20));
  try {
    await fn();
  } finally {
    await page.clock.resume();
  }
}

async function checkState(page, name, state) {
  for (const scale of SCALES) {
    await scaleText(page, scale);
    const label = `${name} ${state} @${Math.round(scale * 100)}%`;
    judge(label, await measure(page));
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `${label.replace(/[ @%]+/g, "-")}.png`) });
  }
  await scaleText(page, 1);
}

async function open(width, kind) {
  const { browser, context } = await openBrowser({ width, height: HEIGHT[width] ?? 900, mobile: width < 768, fakeAudio: voice });
  await stubSupabase(context);
  const stt = await stubTranscription(context);
  const page = await context.newPage();
  // A controllable clock (time runs normally until paused), so a success
  // screen that moves on after 1.6 s can be held while it is measured.
  await page.clock.install();
  await page.goto(`${BASE}/${kind}`, { waitUntil: "networkidle", timeout: 120000 });
  await page.waitForTimeout(1200);
  return { browser, page, stt };
}
const live = async (page, name) => {
  const b = page.getByRole("button", { name, exact: true }).first();
  await b.waitFor({ timeout: 30000 });
  for (let i = 0; i < 100; i++) {
    if (await b.evaluate((el) => !el.disabled && el.getAttribute("aria-disabled") !== "true")) return b;
    await page.waitForTimeout(150);
  }
  return b;
};

async function reading(width) {
  const { browser, page, stt } = await open(width, "reading");
  const n = `reading ${width}px`;
  await checkState(page, n, "start");
  await (await live(page, "Listen")).click();
  await page.waitForTimeout(2500);
  await checkState(page, n, "ready");
  stt.setTranscripts("zed", "zed", "zed");
  await (await live(page, "Your turn")).click();
  await page.waitForTimeout(3500);
  await checkState(page, n, "after a wrong try");
  await (await live(page, "Try again")).click();
  await page.waitForTimeout(6000);
  await (await live(page, "Try again")).click();
  await page.waitForTimeout(3500);
  await checkState(page, n, "come back later (Skip for now)");
  stt.setTranscripts("a");
  await (await live(page, "Try again")).click();
  await page.getByRole("button", { name: "Continue", exact: true }).first().waitFor({ timeout: 15000 });
  await held(page, () => checkState(page, n, "after a success (Continue)"));
  await browser.close();
}

async function math(width) {
  const { browser, page, stt } = await open(width, "math");
  const n = `math ${width}px`;
  await checkState(page, n, "Name the number");
  stt.setTranscripts("seven", "seven", "seven");
  await (await live(page, "Your turn")).click();
  await page.waitForTimeout(3500);
  await checkState(page, n, "after a wrong try");
  await (await live(page, "Your turn")).click();
  await page.waitForTimeout(6000);
  await (await live(page, "Your turn")).click();
  await page.waitForTimeout(3500);
  await checkState(page, n, "come back later (Skip for now)");
  stt.setTranscripts("0");
  await (await live(page, "Your turn")).click();
  await page.getByRole("button", { name: "Next", exact: true }).first().waitFor({ timeout: 15000 });
  await held(page, () => checkState(page, n, "after a success (Next)"));
  await browser.close();
}

async function writing(width) {
  const { browser, page } = await open(width, "writing");
  const n = `writing ${width}px`;
  await checkState(page, n, "start");
  const canvas = page.locator("canvas.writing-canvas").first();
  const box = await canvas.boundingBox();
  const at = (x, y) => [box.x + (x / 100) * box.width, box.y + (y / 100) * box.height];
  const stroke = async (points) => {
    await page.mouse.move(...at(...points[0]));
    await page.mouse.down();
    for (const p of points.slice(1)) await page.mouse.move(...at(...p), { steps: 12 });
    await page.mouse.up();
  };
  for (let i = 0; i < 3; i++) {
    await stroke([[10, 90], [12, 88], [14, 90]].map(([x, y]) => [x + i, y])); // a poor trace
    await stroke([[85, 15], [88, 20]]);
    await page.waitForTimeout(2600 + (i === 1 ? 2600 : 0));
  }
  await checkState(page, n, "come back later (Skip for now)");
  // A good trace of A: both slants from the top, then the bar.
  await stroke([[50, 10], [20, 90]]);
  await stroke([[50, 10], [80, 90]]);
  await stroke([[32, 58], [68, 58]]);
  await page.getByRole("button", { name: "Next", exact: true }).first().waitFor({ timeout: 8000 });
  await held(page, () => checkState(page, n, "after a success (Next)"));
  await browser.close();
}

for (const width of WIDTHS) {
  if (!ONLY || ONLY === "reading") await reading(width).catch((e) => failures.push(`reading ${width}px: ${e.message}`));
  if (!ONLY || ONLY === "math") await math(width).catch((e) => failures.push(`math ${width}px: ${e.message}`));
  if (!ONLY || ONLY === "writing") await writing(width).catch((e) => failures.push(`writing ${width}px: ${e.message}`));
}
console.log(failures.length ? `\n${failures.length} of ${checks} checks failed` : `\nAll ${checks} button layout checks passed`);
process.exit(failures.length ? 1 : 0);
