// Browser check: the real sign-up screen shows the voice-provider privacy line
// under the child's name, and Continue works with just a name (not blocked).
// Signed out, at 412 px; a sign-up draft at the "child" step is placed in
// sessionStorage, as the app itself does.
//
//   node scripts/launch-checks/privacy-note.mjs
import { chromium } from "playwright-core";
import { BASE, check } from "./harness.mjs";

const failures = [];
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
await context.addInitScript(() => {
  sessionStorage.setItem(
    "edurance.onboarding.draft.v1",
    JSON.stringify({ step: "child", stage: "building_basics", level: "grade_2", grade: null }),
  );
});
await context.route(/supabase\.co\//, (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
const page = await context.newPage();
await page.goto(`${BASE}/signup?step=child`, { waitUntil: "networkidle", timeout: 120000 });
const note = page.locator("#child-name-privacy");
await note.waitFor({ timeout: 20000 }).catch(() => {});
const text = (await note.count()) ? await note.innerText() : "";
check(/first name is sent to our voice provider/.test(text), `the privacy line shows: "${text}"`, failures);
const visible = (await note.count()) ? await note.isVisible() : false;
check(visible, "it is visible on screen", failures);
await page.fill("#child-name", "Asha");
await page.getByRole("button", { name: "Continue" }).click();
await page.waitForTimeout(800);
check(!page.url().includes("step=child"), `Continue moves on with just a name (now at ${new URL(page.url()).search})`, failures);
await page.goto(`${BASE}/signup?step=child`, { waitUntil: "networkidle" });
await page.locator("#child-name-privacy").waitFor({ timeout: 20000 }).catch(() => {});
await page.screenshot({ path: "docs/launch-checks/signup-privacy-note-412.png" });
await browser.close();
console.log(failures.length ? `\n${failures.length} check(s) failed` : "\nPrivacy note check passed");
process.exit(failures.length ? 1 : 0);
