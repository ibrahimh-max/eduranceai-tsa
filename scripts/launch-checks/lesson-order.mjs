// Records the real order of items a RETURNING child meets on the Reading
// letters lesson (Chromium, 412x915, fake microphone, scripted transcripts,
// progress for letters a-h stubbed and review marks set), so the sequence can
// be read off rather than reasoned about. Each item is printed with "review"
// when the screen shows the "Quick review" label.
//
//   node scripts/dev-no-provider-keys.mjs --prod --port 5175   (another terminal)
//   LAUNCH_CHECK_URL=http://localhost:5175 node scripts/launch-checks/lesson-order.mjs [--items 30]
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BASE, openBrowser, stubSupabase, stubTranscription, writeFakeVoice } from "./harness.mjs";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const WANT = Number(arg("items", 30));
const DONE = "abcdefgh".split("");

const dir = await mkdtemp(join(tmpdir(), "lesson-order-"));
const voice = await writeFakeVoice(join(dir, "clear.wav"), { amplitude: 0.3 });
const { browser, context } = await openBrowser({ width: 412, height: 915, fakeAudio: voice });
await stubSupabase(context, {
  reading_item_progress: DONE.map((l) => ({ item_id: `letter-${l}`, item_type: "letter" })),
});
const stt = await stubTranscription(context);
// A returning child: letters a-h finished locally too, and b-h marked for
// review (the state that used to interleave review letters into the lesson).
await context.addInitScript(
  ([done, marks]) => {
    try {
      const completed = {};
      for (const l of done) completed[`letter-${l}`] = { completedAt: new Date().toISOString(), itemType: "letter" };
      window.localStorage.setItem("edurance.reading.completed.v1", JSON.stringify(completed));
      const due = {};
      for (const l of marks) due[`letter-${l}`] = { dueOn: "2000-01-01", markedAt: "2000-01-01T00:00:00.000Z" };
      window.localStorage.setItem("edurance.reviewMarks.v1", JSON.stringify({ reading: due }));
    } catch {}
  },
  [DONE, "bcdefgh".split("")],
);

const page = await context.newPage();
await page.goto(`${BASE}/reading`, { waitUntil: "networkidle", timeout: 120000 });

const shown = async () =>
  page.evaluate(() => ({
    letter: (document.querySelector(".learning-object__text .sr-only")?.textContent ?? "").trim(),
    review: Boolean(document.querySelector("[data-review-label]")),
  }));

const live = async (ms = 30000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    for (const name of ["Your turn", "Try again"]) {
      const b = page.getByRole("button", { name, exact: true });
      if (await b.count()) {
        const ok = await b
          .first()
          .evaluate((el) => !el.disabled && el.getAttribute("aria-disabled") !== "true")
          .catch(() => false);
        if (ok) return b.first();
      }
    }
    for (const name of ["Continue", "Keep reading", "Listen"]) {
      const b = page.getByRole("button", { name, exact: true });
      if (await b.count()) {
        await b.first().click().catch(() => {});
        await page.waitForTimeout(250);
      }
    }
    await page.waitForTimeout(150);
  }
  return null;
};

const sequence = [];
for (let i = 0; i < WANT; i++) {
  const button = await live();
  if (!button) {
    console.log(`stopped after ${sequence.length} items (no live control)`);
    break;
  }
  const item = await shown();
  if (!item.letter) {
    await page.waitForTimeout(300);
    continue;
  }
  if (!sequence.length || sequence.at(-1).letter !== item.letter || sequence.at(-1).done) {
    sequence.push({ ...item, done: false });
  }
  const before = stt.calls.length;
  stt.setTranscripts(item.letter.toLowerCase());
  await button.click();
  const t0 = Date.now();
  while (stt.calls.length === before && Date.now() - t0 < 15000) await page.waitForTimeout(100);
  await page.waitForTimeout(600);
  sequence.at(-1).done = true;
  for (const name of ["Continue", "Keep reading"]) {
    const b = page.getByRole("button", { name, exact: true });
    if (await b.count()) {
      await b.first().click().catch(() => {});
      await page.waitForTimeout(400);
    }
  }
}

await browser.close();
const line = sequence.map((s) => (s.review ? `${s.letter}(review)` : s.letter)).join(" ");
console.log(`\nitems shown (${sequence.length}):\n${line}`);
const fresh = sequence.filter((s) => !s.review).map((s) => s.letter.toLowerCase());
const inOrder = fresh.every((l, i) => i === 0 || l.charCodeAt(0) > fresh[i - 1].charCodeAt(0));
console.log(`\nlesson items in order, no earlier letter in between: ${inOrder ? "yes" : "NO"}`);
console.log(`lesson items: ${fresh.join(" ")}`);
console.log(`review items: ${sequence.filter((s) => s.review).map((s) => s.letter).join(" ") || "(none yet)"}`);
process.exit(inOrder ? 0 : 1);
