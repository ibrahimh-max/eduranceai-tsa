// Shared harness for the launch-fix browser checks (Playwright + Chromium).
//
// Runs against a dev server started with scripts/dev-no-provider-keys.mjs, so
// no speech or voice provider can be reached. On top of that, every request is
// kept local:
//   - Supabase: a fake, unexpired session is placed in localStorage (no sign-in,
//     no credentials) and every Supabase request is answered locally ([] / 201).
//   - The microphone: Chromium's fake capture device (a test tone).
//   - Speech recognition: the server function's reply is rewritten to a
//     scripted transcript (`setTranscripts`), or the request is held / failed.
// Nothing here is shipped with the app.
import { chromium } from "playwright-core";

export const BASE = process.env.LAUNCH_CHECK_URL ?? "http://localhost:5174";

const FAKE_USER_ID = "00000000-0000-4000-8000-00000000c0de";

function fakeSession() {
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: "local-check-not-a-real-token",
    refresh_token: "local-check-not-a-real-token",
    token_type: "bearer",
    expires_in: 86400,
    expires_at: now + 86400,
    user: {
      id: FAKE_USER_ID,
      aud: "authenticated",
      role: "authenticated",
      email: "launch-check@example.test",
      app_metadata: { provider: "email" },
      user_metadata: { full_name: "Asha" },
      created_at: new Date().toISOString(),
    },
  };
}

/** Opens Chromium at a viewport. `profile` is what the local Supabase stub
 *  returns for the learner's profile row (name, grade). */
// `profileDir`: use a real (on-disk) browser profile there instead of an
// off-the-record context, so large files land in the HTTP disk cache as they
// do for a visitor. `browser.close()` works the same either way.
export async function openBrowser({ width = 412, height = 915, mobile = true, headless = true, fakeAudio = null, profileDir = null } = {}) {
  const launchOptions = {
    headless,
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
      ...(fakeAudio ? [`--use-file-for-fake-audio-capture=${fakeAudio}`] : []),
    ],
  };
  const contextOptions = {
    viewport: { width, height },
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile,
    permissions: ["microphone"],
    userAgent: mobile
      ? "Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36"
      : undefined,
  };
  const browser = profileDir
    ? await chromium.launchPersistentContext(profileDir, { ...launchOptions, ...contextOptions })
    : await chromium.launch(launchOptions);
  const context = profileDir ? browser : await browser.newContext(contextOptions);
  await context.addInitScript((session) => {
    try {
      sessionStorage.setItem("edurance.auth", JSON.stringify(session));
    } catch {}
  }, fakeSession());
  return { browser, context };
}

/** Answers every Supabase request locally. `rows` maps a table name to the rows
 *  a select returns. */
export async function stubSupabase(context, rows = {}) {
  const writes = [];
  await context.route(/supabase\.co\//, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname.startsWith("/auth/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: fakeSession().user }) });
    }
    const table = url.pathname.split("/").pop();
    if (req.method() === "GET" || req.method() === "HEAD") {
      const data = rows[table] ?? [];
      const single = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(single ? (data[0] ?? null) : data),
      });
    }
    writes.push({ table, method: req.method(), body: req.postData() });
    return route.fulfill({ status: 201, contentType: "application/json", body: "[]" });
  });
  return writes;
}

/** Scripted speech recognition. Each transcribe call takes the next entry:
 *  a string (the transcript), null (empty), {error: "timeout"} (provider
 *  timeout), {fail: true} (request fails), {hang: true} (never answers). */
export async function stubTranscription(context) {
  const queue = [];
  const calls = [];
  await context.route(/\/_serverFn\//, async (route) => {
    const req = route.request();
    const body = req.postData() ?? "";
    const isTranscribe = /transcribeReadingAttempt|audioBase64/.test(req.url() + body);
    if (!isTranscribe) return route.continue();
    const next = queue.length ? queue.shift() : null;
    calls.push(next);
    if (next && typeof next === "object" && next.hang) return; // never answered
    if (next && typeof next === "object" && next.fail) return route.abort("failed");
    // Let the real (key-less) server answer, then rewrite the transcript.
    try {
      const response = await route.fetch();
      let text = await response.text();
      const transcript = typeof next === "string" ? next : null;
      const errorCategory = next && typeof next === "object" && next.error ? next.error : transcript ? null : "empty_transcript";
      text = rewriteTranscription(text, transcript, errorCategory);
      await route.fulfill({ response, body: text });
    } catch (error) {
      // The page or browser closed while this request was in flight.
      if (!/closed|disposed/i.test(String(error))) throw error;
    }
  });
  return {
    setTranscripts: (...entries) => queue.push(...entries),
    calls,
  };
}

/** The server function reply is seroval-encoded JSON: objects are
 *  {"t":10,"p":{"k":[keys],"v":[values]}}, strings {"t":1,"s":..}, null
 *  {"t":2,"s":0}. Only the two fields the scorer reads (transcript,
 *  errorCategory) are replaced; the diagnostics stay exactly as served. */
export function rewriteTranscription(text, transcript, errorCategory) {
  const enc = (v) => (v === null ? { t: 2, s: 0 } : { t: 1, s: v });
  const json = JSON.parse(text);
  const walk = (node) => {
    if (!node || typeof node !== "object") return false;
    if (node.p && Array.isArray(node.p.k) && node.p.k.includes("transcript") && node.p.k.includes("errorCategory")) {
      node.p.v[node.p.k.indexOf("transcript")] = enc(transcript);
      node.p.v[node.p.k.indexOf("errorCategory")] = enc(errorCategory);
      return true;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value) ? value.some(walk) : walk(value)) return true;
    }
    return false;
  };
  if (!walk(json)) throw new Error("transcription reply not recognised");
  return JSON.stringify(json);
}

/** Every visible, interactive element's box, for overlap and clipping checks. */
export async function interactiveBoxes(page) {
  return page.evaluate(() => {
    // Controls, plus what must never sit on top of one: Edu's speech bubble
    // and the progress pill.
    const sel = 'button, a[href], [role="button"], input, select, textarea, .ls-bubble, [role="progressbar"]';
    const out = [];
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width < 1 || r.height < 1 || s.visibility === "hidden" || s.display === "none" || Number(s.opacity) === 0) continue;
      // Skip elements hidden by an ancestor's visibility/opacity.
      let hidden = false;
      for (let a = el.parentElement; a; a = a.parentElement) {
        const as = getComputedStyle(a);
        if (as.visibility === "hidden" || Number(as.opacity) === 0 || as.display === "none") hidden = true;
      }
      if (hidden) continue;
      // The skip link sits off screen on purpose until it is focused.
      if (el.matches(".skip-link, [href='#main-content']") || /^skip to/i.test(el.textContent ?? "")) continue;
      out.push({
        label: el.classList.contains("ls-bubble")
          ? "speech bubble"
          : el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 30) || el.tagName,
        x: r.left,
        y: r.top,
        w: r.width,
        h: r.height,
      });
    }
    return { boxes: out, vw: document.documentElement.clientWidth, vh: window.innerHeight };
  });
}

export function overlaps(boxes, tolerance = 1) {
  const found = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ix > tolerance && iy > tolerance) {
        // One inside the other (a button inside a labelled group) is nesting, not overlap.
        const aInB = a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
        const bInA = b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;
        if (!aInB && !bInA) found.push(`${a.label} overlaps ${b.label} (${Math.round(ix)}x${Math.round(iy)} px)`);
      }
    }
  }
  return found;
}

export function clipped(boxes, vw, tolerance = 1) {
  return boxes
    .filter((b) => b.x < -tolerance || b.x + b.w > vw + tolerance)
    .map((b) => `${b.label} is cut off (x ${Math.round(b.x)} to ${Math.round(b.x + b.w)}, viewport ${vw})`);
}

export function check(condition, message, failures) {
  if (!condition) failures.push(message);
  console.log(`${condition ? "PASS" : "FAIL"}  ${message}`);
}

/** A 16-bit mono WAV for Chromium's fake microphone: a short "word" (a tone
 *  with a soft envelope) then silence, looped by Chromium. `amplitude` 0.3 is a
 *  clear voice; about 0.012 is a very quiet one. */
export async function writeFakeVoice(path, { amplitude = 0.3, wordMs = 450, silenceMs = 1600, rate = 48000 } = {}) {
  const { writeFile } = await import("node:fs/promises");
  const total = Math.round(((wordMs + silenceMs) / 1000) * rate);
  const word = Math.round((wordMs / 1000) * rate);
  const data = Buffer.alloc(total * 2);
  for (let i = 0; i < total; i++) {
    const env = i < word ? Math.sin((Math.PI * i) / word) : 0;
    const v = amplitude * env * (Math.sin((2 * Math.PI * 220 * i) / rate) + 0.5 * Math.sin((2 * Math.PI * 660 * i) / rate)) / 1.5;
    data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  await writeFile(path, Buffer.concat([header, data]));
  return path;
}
