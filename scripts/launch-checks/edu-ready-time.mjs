// How long until Edu's live (Rive) animation is ready: the time from
// navigation start to the first moment `data-rive-status="ready"` appears, on
// /math, /reading and /writing at 412x915 and 1280x800. Each run is a fresh
// on-disk browser profile (cold cache, but with a disk cache as a visitor has:
// an off-the-record context keeps only small files and would re-download
// Edu's 2.7 MB file however it is cached); the median of --runs is reported.
//
//   node scripts/launch-checks/edu-ready-time.mjs [--runs 3] [--routes /math,/writing] [--throttle]
//     [--vercel-headers] [--against http://localhost:5176] [--json out.json]
//
// --throttle: a phone-like connection (150 ms latency, 9 Mbit/s) and a 4x
// slower CPU, through the Chrome DevTools Protocol.
// --vercel-headers: put a small local proxy in front of the server that adds
// the headers from vercel.json to the responses they match, as Vercel does
// (the local server does not read vercel.json). A real proxy, not DevTools
// response interception: headers set through interception did not reach the
// browser's HTTP cache, so a cached file was still downloaded a second time.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import http from "node:http";
import { BASE as SERVER, openBrowser, stubSupabase } from "./harness.mjs";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const RUNS = Number(arg("runs", 3));
// --throttle: 9 Mbit/s, 150 ms; --throttle fast: 30 Mbit/s, 60 ms (good 4G / Wi-Fi). Both 4x CPU.
const THROTTLE = process.argv.includes("--throttle");
const FAST = process.argv[process.argv.indexOf("--throttle") + 1] === "fast";
const OUT = arg("json", null);
const VERCEL = process.argv.includes("--vercel-headers")
  ? JSON.parse(readFileSync("vercel.json", "utf8")).headers.map((h) => ({
      source: h.source,
      re: new RegExp(`^${h.source.replace("(.*)", ".*")}$`),
      headers: Object.fromEntries(h.headers.map((x) => [x.key.toLowerCase(), x.value])),
    }))
  : null;
/** The address the browser loads: the server itself, or a header proxy in front of it. */
async function front(server) {
  if (!VERCEL) return server;
  const target = new URL(server);
  const proxy = http.createServer((req, res) => {
    const up = http.request({ host: target.hostname, port: target.port, path: req.url, method: req.method, headers: { ...req.headers, host: target.host } }, (r) => {
      const path = new URL(req.url, server).pathname;
      const headers = { ...r.headers };
      for (const rule of VERCEL.filter((v) => v.re.test(path))) Object.assign(headers, rule.headers);
      res.writeHead(r.statusCode, headers);
      r.pipe(res);
    });
    up.on("error", () => res.destroy());
    req.pipe(up);
  });
  await new Promise((ok) => proxy.listen(0, "127.0.0.1", ok));
  proxy.unref();
  return `http://localhost:${proxy.address().port}`;
}
// --against URL: also time another build (e.g. main), alternating run by run so
// both see the same machine conditions (timing one build after the other let a
// drift of several hundred ms in the machine's speed decide the comparison).
const AGAINST = arg("against", null);
const TARGETS = [{ name: "this", server: SERVER, base: await front(SERVER) }];
if (AGAINST) TARGETS.unshift({ name: "against", server: AGAINST, base: await front(AGAINST) });
const ROUTES = arg("routes", "/math,/reading,/writing").split(",");
const VIEWPORTS = [
  [412, 915],
  [1280, 800],
];

async function once(BASE, route, [width, height]) {
  const profileDir = mkdtempSync(join(tmpdir(), "edu-ready-"));
  const { browser, context } = await openBrowser({ width, height, mobile: width < 768, profileDir });
  await stubSupabase(context);
  await context.addInitScript(() => {
    window.__riveReadyAt = null;
    const look = () => {
      if (window.__riveReadyAt !== null) return;
      if (document.querySelector('[data-rive-status="ready"]')) window.__riveReadyAt = performance.now();
    };
    new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-rive-status"] });
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const cdp = await context.newCDPSession(page);
  if (THROTTLE) {
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: FAST ? 60 : 150,
      downloadThroughput: ((FAST ? 30 : 9) * 1024 * 1024) / 8,
      uploadThroughput: (2 * 1024 * 1024) / 8,
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  }
  await page.goto(`${BASE}${route}`, { waitUntil: "commit", timeout: 120000 });
  let ms = null;
  const deadline = Date.now() + (THROTTLE ? 90000 : 40000);
  while (Date.now() < deadline) {
    ms = await page.evaluate(() => window.__riveReadyAt).catch(() => null);
    if (ms !== null) break;
    await page.waitForTimeout(100);
  }
  const status = await page.evaluate(() => document.querySelector("[data-rive-status]")?.getAttribute("data-rive-status") ?? "none").catch(() => "?");
  await browser.close();
  try {
    // Windows: Chrome can hold the profile for a moment after closing.
    rmSync(profileDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch {
    /* a leftover temp folder is harmless */
  }
  return { ms, status };
}

const median = (xs) => {
  const s = xs.filter((x) => x !== null).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};

const rows = [];
for (const route of ROUTES) {
  for (const vp of VIEWPORTS) {
    const runs = new Map(TARGETS.map((t) => [t, []]));
    for (let i = 0; i < RUNS; i++) for (const t of TARGETS) runs.get(t).push(await once(t.base, route, vp));
    for (const t of TARGETS) {
      const rs = runs.get(t);
      const m = median(rs.map((r) => r.ms));
      rows.push({ build: t.name, server: t.server, route, viewport: `${vp[0]}x${vp[1]}`, medianMs: m === null ? null : Math.round(m), runs: rs.map((r) => (r.ms === null ? `not ready (${r.status})` : Math.round(r.ms))), allReady: rs.every((r) => r.ms !== null) });
      const label = TARGETS.length > 1 ? `${t.name.padEnd(8)} ` : "";
      console.log(`${label}${route.padEnd(9)} ${`${vp[0]}x${vp[1]}`.padEnd(9)} median ${m === null ? "NOT READY" : `${Math.round(m)} ms`}  runs ${JSON.stringify(rows.at(-1).runs)}`);
    }
  }
}
if (OUT) writeFileSync(OUT, JSON.stringify({ throttle: THROTTLE, vercelHeaders: Boolean(VERCEL), runs: RUNS, rows }, null, 1));
process.exit(rows.every((r) => r.allReady) ? 0 : 1);
