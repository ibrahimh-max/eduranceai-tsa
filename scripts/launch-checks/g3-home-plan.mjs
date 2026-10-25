// G3 browser check: the home screen (dashboard) shows today's plan for a new
// and a returning early learner. Chromium at 412 px, local Supabase stub, a
// fake session; no provider is reachable (dev-no-provider-keys).
//
//   node scripts/launch-checks/g3-home-plan.mjs [outDir]
import { mkdir } from "node:fs/promises";
import { BASE, check, openBrowser, stubSupabase } from "./harness.mjs";

const out = process.argv[2] ?? "docs/launch-checks";
await mkdir(out, { recursive: true });
const failures = [];
const profile = (stage, level) => [
  {
    user_id: "00000000-0000-4000-8000-00000000c0de",
    name: "Asha",
    age: 6,
    school: null,
    grade: null,
    board: null,
    learning_stage: stage,
    learning_level: level,
    avatar: null,
  },
];

for (const [name, rows, expected] of [
  ["new learner", { student_profiles: profile("starting_out", "kg") }, 6],
  [
    "returning learner",
    {
      student_profiles: profile("starting_out", "kg"),
      reading_item_progress: "abcdef".split("").map((l) => ({ item_id: `letter-${l}`, item_type: "letter" })),
    },
    7,
  ],
]) {
  const { browser, context } = await openBrowser({ width: 412, height: 915 });
  await stubSupabase(context, rows);
  const page = await context.newPage();
  await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle", timeout: 120000 });
  await page.getByText("Today's plan").first().waitFor({ timeout: 30000 }).catch(() => {});
  const items = await page.$$eval("[data-day-activity]", (els) => els.map((e) => e.getAttribute("data-day-activity")));
  check(items.length === expected, `${name}: today's plan shows ${expected} activities (${items.join(", ")})`, failures);
  const file = `${out}/g3-home-${name.replace(/ /g, "-")}-412.png`;
  await page.locator("#dash-today").scrollIntoViewIfNeeded().catch(() => {});
  await page.screenshot({ path: file, fullPage: true });
  console.log(`      screenshot: ${file}`);
  await browser.close();
}
console.log(failures.length ? `\n${failures.length} check(s) failed` : "\nAll G3 browser checks passed");
process.exit(failures.length ? 1 : 0);
