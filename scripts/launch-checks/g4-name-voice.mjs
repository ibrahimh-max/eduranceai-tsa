// G4 browser check: with no voice-service key on the server, the real Reading
// screen greets a returning learner by name with the browser voice, in order:
// "Welcome back, <name>" (browser voice), then Edu's recorded greeting clip.
// The page's speech and audio calls are recorded (the speech engine is
// replaced by a recorder, since headless Chromium has no voices).
//
//   node scripts/launch-checks/g4-name-voice.mjs
import { BASE, check, openBrowser, stubSupabase } from "./harness.mjs";

const failures = [];
const { browser, context } = await openBrowser({ width: 412, height: 915 });
await context.addInitScript(() => {
  const events = [];
  window.__voiceLog = events;
  class FakeUtterance {
    constructor(text) {
      this.text = text;
    }
  }
  window.SpeechSynthesisUtterance = FakeUtterance;
  const synth = {
    speak(u) {
      events.push({ kind: "voice", text: u.text, lang: u.lang, at: performance.now() });
      setTimeout(() => u.onend && u.onend(), 300);
    },
    cancel() {},
    getVoices() {
      return [{ lang: "en-US", name: "US" }, { lang: "en-IN", name: "India" }];
    },
  };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    events.push({ kind: "clip", src: (this.currentSrc || this.src || "").split("/").pop().slice(0, 40), at: performance.now() });
    return play.call(this);
  };
});
await stubSupabase(context, {
  student_profiles: [
    { user_id: "00000000-0000-4000-8000-00000000c0de", name: "Asha", age: 6, grade: null, board: null, school: null, learning_stage: "starting_out", learning_level: "kg", avatar: null },
  ],
  reading_item_progress: "abcdef".split("").map((l) => ({ item_id: `letter-${l}`, item_type: "letter" })),
});
const nameRequests = [];
context.on("request", (r) => {
  if (!r.url().includes("_serverFn/")) return;
  // The function id is base64url JSON naming its file and export.
  const id = r.url().split("_serverFn/")[1]?.split("?")[0] ?? "";
  const decoded = Buffer.from(id.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
  // Dev builds name the export in the id; production ids are hashed, so the
  // request is also recognised by its body (a "name" field and nothing else).
  const body = r.postData() ?? "";
  if (/fetchNameClip/.test(decoded) || (/"k":\["name"\]/.test(body) && body.includes("Asha"))) nameRequests.push(decoded);
});
const page = await context.newPage();
const started = Date.now();
await page.goto(`${BASE}/reading`, { waitUntil: "networkidle", timeout: 120000 });
await page.waitForTimeout(5000);
const events = await page.evaluate(() => window.__voiceLog);
console.log(JSON.stringify(events, null, 1));
const greetingIndex = events.findIndex((e) => e.kind === "voice" && /^Welcome back, Asha/.test(e.text));
const lineIndex = events.findIndex((e, i) => i > greetingIndex && e.kind === "clip" && /edu-lesson-started/.test(e.src));
check(nameRequests.length >= 1, "the name clip was asked of the server (no key: none is made)", failures);
check(greetingIndex >= 0, 'the browser voice says "Welcome back, Asha"', failures);
check(events[greetingIndex]?.lang === "en-IN", "with an en-IN voice", failures);
check(lineIndex > greetingIndex, "then Edu's recorded greeting clip plays", failures);
const bubble = await page.textContent("body");
check(/Welcome back, Asha/.test(bubble ?? ""), "the bubble shows the same sentence with the name", failures);
console.log(`(page open ${Math.round((Date.now() - started) / 1000)} s)`);
await page.screenshot({ path: "docs/launch-checks/g4-name-greeting-412.png" });
await browser.close();
console.log(failures.length ? `\n${failures.length} check(s) failed` : "\nAll G4 browser checks passed");
process.exit(failures.length ? 1 : 0);
