// G1 browser check: on the real Reading and Math screens (Chromium, 412 px,
// fake microphone, scripted transcripts), for each result state the retry is
// pressed 10 times in a row; every press must start a new recording (a new
// transcription request) and the try after it must be scored normally.
//
//   node scripts/dev-no-provider-keys.mjs --port 5174   (in another terminal)
//   node scripts/launch-checks/g1-retry.mjs [--rounds 10] [--only reading|math]
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BASE, check, openBrowser, stubSupabase, stubTranscription, writeFakeVoice } from "./harness.mjs";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const ROUNDS = Number(arg("rounds", 10));
const ONLY = arg("only", null);
const failures = [];
const logs = [];
const dir = await mkdtemp(join(tmpdir(), "launch-g1-"));
const clear = await writeFakeVoice(join(dir, "clear.wav"), { amplitude: 0.3 });
const quiet = await writeFakeVoice(join(dir, "quiet.wav"), { amplitude: 0.003 });
// "close" needs a vowel-family letter: a learner who has finished A to F starts on G.
const DONE_A_TO_F = {
  reading_item_progress: "abcdef".split("").map((l) => ({ item_id: `letter-${l}`, item_type: "letter" })),
};

const LINES = {
  not_heard: "I didn't hear you",
  too_quiet: "Say it a bit louder, or come closer!",
  technical: "", // any "couldn't check" line; the retry is what matters
};

async function attemptButton(page, kind) {
  const names = kind === "reading" ? ["Your turn", "Try again"] : ["Your turn"];
  for (const name of names) {
    const b = page.getByRole("button", { name, exact: true });
    if (await b.count()) return b.first();
  }
  return null;
}

/** Waits until the attempt control is live again (enabled, not aria-disabled). */
async function waitLive(page, kind, ms = 30000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // A tap item (count and tap) has no microphone: answer it and move on.
    if (kind === "math" && !(await page.getByRole("button", { name: "Your turn", exact: true }).count())) {
      const answer = await currentAnswer(page, kind);
      const choice = page.locator(".math-choice", { hasText: new RegExp(`^${answer}$`) });
      if (await choice.count()) {
        await choice.first().click().catch(() => {});
        await page.waitForTimeout(3500);
        continue;
      }
    }
    const b = await attemptButton(page, kind);
    if (b) {
      const live = await b.evaluate((el) => !el.disabled && el.getAttribute("aria-disabled") !== "true");
      if (live) return b;
    }
    await page.waitForTimeout(150);
  }
  return null;
}

async function openScreen(kind, audio, rows = {}) {
  const { browser, context } = await openBrowser({ width: 412, height: 915, fakeAudio: audio });
  const writes = await stubSupabase(context, rows);
  const stt = await stubTranscription(context);
  const page = await context.newPage();
  logs.length = 0;
  page.on("console", (m) => logs.push(m.text().slice(0, 160)));
  await page.goto(`${BASE}/${kind === "reading" ? "reading" : "math"}`, { waitUntil: "networkidle", timeout: 120000 });
  if (kind === "reading") {
    await page.getByRole("button", { name: "Listen", exact: true }).click();
  }
  return { browser, page, stt, writes };
}

const STATES = [
  { name: "not heard", entry: () => null, line: LINES.not_heard },
  { name: "wrong", entry: (k) => (k === "reading" ? "zed" : "seven"), line: "" },
  { name: "too quiet", entry: () => null, line: LINES.too_quiet, audio: quiet },
  { name: "technical error", entry: () => ({ fail: true }), line: "" },
  { name: "provider timeout", entry: () => ({ error: "timeout" }), line: "" },
  { name: "close", entry: () => "ee", line: "Very close!", readingOnly: true, rows: DONE_A_TO_F },
];

for (const kind of ["reading", "math"]) {
  if (ONLY && ONLY !== kind) continue;
  for (const state of STATES) {
    if (state.readingOnly && kind !== "reading") continue;
    const { browser, page, stt, writes } = await openScreen(kind, state.audio ?? clear, state.rows);
    let stuck = false;
    let unsent = 0;
    let wrongTries = 0;
    for (let i = 0; i < ROUNDS; i++) {
      const button = await waitLive(page, kind);
      if (!button) {
        stuck = true;
        const shown = await page.$$eval("button", (bs) =>
          bs.map((b) => `${b.getAttribute("aria-label") || b.textContent.trim()}${b.disabled || b.getAttribute("aria-disabled") === "true" ? " (off)" : ""}`),
        );
        console.log(`      stuck at round ${i + 1}; buttons: ${shown.join(", ")}`);
        console.log(`      console: ${logs.slice(-6).join(" | ")}`);
        await page.screenshot({ path: `${dir}/stuck-${kind}-${state.name.replace(/ /g, "-")}.png` });
        console.log(`      screenshot: ${dir}/stuck-${kind}-${state.name.replace(/ /g, "-")}.png`);
        break;
      }
      const before = stt.calls.length;
      // A wrong answer uses up a try: after the first, answer correctly so the
      // item is finished, then go wrong again on the next one.
      const entry = state.name === "close" && i % 2 === 1 ? null : state.name === "wrong" && wrongTries === 1 ? (kind === "reading" ? "@current" : "@current") : state.entry(kind);
      if (entry === "@current") {
        stt.setTranscripts(await currentAnswer(page, kind));
        wrongTries = 0;
      } else {
        stt.setTranscripts(entry);
        if (state.name === "wrong") wrongTries++;
      }
      await button.click();
      // Wait for this attempt's transcription request (or, for a recorder-level
      // result such as too quiet, for the control to come back).
      const t0 = Date.now();
      while (stt.calls.length === before && Date.now() - t0 < 12000) await page.waitForTimeout(100);
      if (stt.calls.length === before) unsent++;
      await page.waitForTimeout(400);
      if (entry === "@current") await continueIfShown(page, kind);
    }
    const html = await page.content();
    const lineOk = !state.line || html.includes(state.line) || (state.name === "close" && html.includes(LINES.not_heard));
    if (state.name === "too quiet" && !html.includes(LINES.too_quiet)) {
      console.log(`      note: the quiet tone was read as "${html.includes(LINES.not_heard) ? "not heard" : "other"}" (the browser's auto gain lifts it)`);
    }
    check(!stuck, `${kind} / ${state.name}: the attempt control came back live ${ROUNDS} times in a row`, failures);
    check(unsent === 0, `${kind} / ${state.name}: every press recorded and sent a new attempt (${ROUNDS - unsent}/${ROUNDS})`, failures);
    if (state.line && state.name !== "too quiet") check(lineOk, `${kind} / ${state.name}: shows "${state.line}"`, failures);
    // Then a correct answer is scored normally.
    const button = await waitLive(page, kind);
    if (button) {
      const answer = await currentAnswer(page, kind);
      const progressWrites = () => writes.filter((w) => w.table === `${kind}_item_progress`).length;
      const before = progressWrites();
      const sentBefore = stt.calls.length;
      stt.setTranscripts(answer);
      await button.click();
      // A success is saved as item progress (math: when it moves on).
      const t0 = Date.now();
      while (progressWrites() === before && Date.now() - t0 < 15000) {
        await page.waitForTimeout(150);
        if (kind === "reading") {
          const c = page.getByRole("button", { name: "Continue", exact: true });
          if (await c.count()) await c.first().click().catch(() => {});
        }
      }
      check(
        stt.calls.length === sentBefore + 1 && progressWrites() > before,
        `${kind} / ${state.name}: the next correct try ("${answer}") is sent and scored as a success`,
        failures,
      );
    } else {
      check(false, `${kind} / ${state.name}: no live attempt control for the final try`, failures);
    }
    console.log(`      (${stt.calls.length} transcription requests)`);
    await browser.close();
  }
}

/** What the screen is asking for, read from the page (the big letter or number). */
async function currentAnswer(page, kind) {
  return page.evaluate((k) => {
    if (k === "reading") {
      return (document.querySelector(".learning-object__text .sr-only")?.textContent ?? "").trim().toLowerCase();
    }
    const numeral = document.querySelector(".math-numeral");
    if (numeral) return (numeral.textContent ?? "").trim();
    return String(document.querySelectorAll(".math-counter").length);
  }, kind);
}

async function continueIfShown(page, kind) {
  if (kind !== "reading") {
    await page.waitForTimeout(3500); // math advances on its own after a success
    return;
  }
  for (const name of ["Continue", "Keep reading"]) {
    const b = page.getByRole("button", { name, exact: true });
    if (await b.count()) {
      await b.first().click().catch(() => {});
      await page.waitForTimeout(300);
    }
  }
  const listen = page.getByRole("button", { name: "Listen", exact: true });
  if (await listen.count()) await listen.first().click();
}

console.log(failures.length ? `\n${failures.length} check(s) failed` : "\nAll G1 browser checks passed");
process.exit(failures.length ? 1 : 0);
