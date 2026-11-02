// Clicking "The learning lab" in the landing page's navigation bar must leave
// this site for the Play Lab app, in the same tab, at phone and desktop
// widths. The hero's own links are checked too: they must still scroll to the
// section on this page. Play Lab itself is answered locally, so the check
// never depends on that deployment being up and never sends a request to it.
//
//   node scripts/dev-no-provider-keys.mjs --prod --port 5175   (another terminal)
//   LAUNCH_CHECK_URL=http://localhost:5175 node scripts/launch-checks/playlab-link.mjs
import { BASE, openBrowser, stubSupabase } from "./harness.mjs";

const EXPECTED = "https://playlab.edurance.in";
const VIEWPORTS = [
  [412, 915],
  [1280, 800],
];
// The navigation bar's entry, in its desktop and mobile forms: these open
// Play Lab. The hero links below them must NOT.
const CONTROLS = [
  { name: "desktop nav link", mobile: false, find: (page) => page.locator(".edu-nav-links a", { hasText: "The learning lab" }) },
  { name: "mobile menu link", mobile: true, find: (page) => page.locator(".edu-nav-mobile a", { hasText: "The learning lab" }) },
];
// Left as they were: still a jump to the section on this page.
const STAYS = [
  { name: "hero text link", selector: "a.lab-text-link" },
  { name: "hero arrow", selector: 'a.lab-down[aria-label="Explore the learning lab"]' },
];

const failures = [];
for (const [width, height] of VIEWPORTS) {
  const phone = width < 768;
  for (const control of CONTROLS) {
    if (control.mobile !== null && control.mobile !== phone) continue;
    const { browser, context } = await openBrowser({ width, height, mobile: phone });
    await stubSupabase(context);
    let requested = null;
    await context.route(`${EXPECTED}/**`, async (route) => {
      requested = route.request().url();
      await route.fulfill({ status: 200, contentType: "text/html", body: "<title>Play Lab</title><h1>Play Lab</h1>" });
    });
    const page = await context.newPage();
    await page.goto(`${BASE}/welcome`, { waitUntil: "domcontentloaded", timeout: 120000 });
    // The landing page opens behind an entry screen; come in without sound.
    // The button is in the HTML before React has attached its handler, so a
    // first click can land on nothing: press until the page is in.
    const entry = page.locator(".edu-entry-silent");
    await entry.waitFor({ state: "visible", timeout: 30000 });
    const nav = page.locator(".edu-nav");
    for (let attempt = 0; attempt < 15 && !(await nav.count()); attempt++) {
      await entry.click({ force: true }).catch(() => {});
      await page.waitForTimeout(1000);
    }
    await nav.waitFor({ state: "attached", timeout: 30000 });
    // Read these BEFORE the click: it leaves the page, and they go with it.
    for (const stay of STAYS) {
      const href = await page.locator(stay.selector).first().getAttribute("href").catch(() => null);
      const ok = href === "#how-it-works";
      console.log(`${width}x${height} ${stay.name.padEnd(18)} href ${href} (unchanged) ${ok ? "PASS" : "FAIL"}`);
      if (!ok) failures.push(`${width}x${height} ${stay.name}: href ${href}, expected #how-it-works`);
    }
    const pagesBefore = context.pages().length;
    try {
      if (control.mobile === true) await page.locator(".edu-nav-mobile summary").click();
      const link = control.find(page).first();
      await link.waitFor({ state: "attached", timeout: 20000 });
      const href = await link.getAttribute("href");
      const target = await link.getAttribute("target");
      // The hero arrow is hidden by the stylesheet on phones (display:none,
      // as it was before this change): check its href, but do not click it.
      if (!(await link.isVisible())) {
        const ok = href === EXPECTED && !target;
        console.log(`${width}x${height} ${control.name.padEnd(18)} href ${href} (hidden at this width) ${ok ? "PASS" : "FAIL"}`);
        if (!ok) failures.push(`${width}x${height} ${control.name}: hidden, href ${href}, target ${target}`);
        await browser.close();
        continue;
      }
      await link.scrollIntoViewIfNeeded().catch(() => {});
      await Promise.all([
        page.waitForURL((url) => url.href.startsWith(EXPECTED), { timeout: 30000 }),
        link.click({ force: true }),
      ]);
      const landed = page.url();
      const sameTab = context.pages().length === pagesBefore;
      const ok = href === EXPECTED && !target && landed.startsWith(EXPECTED) && sameTab;
      console.log(
        `${width}x${height} ${control.name.padEnd(18)} href ${href} -> ${landed} ${sameTab ? "(same tab)" : "(NEW TAB)"} ${ok ? "PASS" : "FAIL"}`,
      );
      if (!ok) failures.push(`${width}x${height} ${control.name}: href ${href}, landed ${landed}, target ${target}, sameTab ${sameTab}`);
      if (!requested) failures.push(`${width}x${height} ${control.name}: Play Lab was never requested`);
    } catch (error) {
      console.log(`${width}x${height} ${control.name.padEnd(18)} FAIL ${String(error).split("\n")[0].slice(0, 140)}`);
      failures.push(`${width}x${height} ${control.name}: ${String(error).split("\n")[0].slice(0, 140)}`);
    }
    await browser.close();
  }
}

console.log(failures.length ? `\n${failures.length} failure(s):\n  ${failures.join("\n  ")}` : "\nthe navigation bar's learning lab opens Play Lab in the same tab; the hero still scrolls to the section");
process.exit(failures.length ? 1 : 0);
