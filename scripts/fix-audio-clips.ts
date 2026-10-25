// The safe local fix for Edu's clips (G7): trim silence, level the loudness,
// gently lower background noise between words; then measure again.
//
//   npx vite-node scripts/fix-audio-clips.ts            # write fixed copies to audition/local-fix/
//   npx vite-node scripts/fix-audio-clips.ts --apply    # also replace shipped clips that FAILED the
//                                                       # measured checks and pass after the fix
//   ... --files letter-e.mp3,number-8.mp3              # only these
//   ... --engine ffmpeg                                # use ffmpeg (FFMPEG_PATH or on PATH)
//
// Clips worked on: the ones failing docs/audio/clip-report.json, plus every
// clip on the regeneration list (scripts/audio/regenerateList.ts) so their
// local fix can be compared by ear on the audition page. Originals are kept in
// audition/old/ (gitignored). Pronunciation is never changed by this.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { AUDIO_MANIFEST } from "../src/data/audio/manifest";
import { checkClips, decodeFiles, rulesFor } from "./audio/check-clips";
import { clipProblems, measureClip } from "./audio/measure";
import { encodeMp3, ffmpegFixArgs, fixClip } from "./audio/process";
import { REGENERATE } from "./audio/regenerateList";

const has = (flag: string) => process.argv.includes(`--${flag}`);
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const AUDIO = resolve("public/audio");
const OLD = resolve("audition/old");
const FIXED = resolve("audition/local-fix");
mkdirSync(OLD, { recursive: true });
mkdirSync(FIXED, { recursive: true });

function findFfmpeg(): string | null {
  const candidates = [process.env.FFMPEG_PATH, "ffmpeg"].filter(Boolean) as string[];
  for (const c of candidates) {
    try {
      execFileSync(c, ["-hide_banner", "-version"], { stdio: "ignore" });
      return c;
    } catch {
      /* not this one */
    }
  }
  return null;
}

const before = await checkClips(AUDIO);
const failing = new Set(before.filter((r) => r.problems.length).map((r) => r.file));
const files =
  arg("files")?.split(",") ??
  [...new Set([...failing, ...REGENERATE.map((r) => r.file)])].filter((f) => existsSync(join(AUDIO, f)));
const engine = arg("engine") === "ffmpeg" ? findFfmpeg() : null;
if (arg("engine") === "ffmpeg" && !engine) {
  console.error("ffmpeg not found (set FFMPEG_PATH); using the built-in fix instead.");
}

const decoded = await decodeFiles(files.map((f) => join(AUDIO, f)));
for (const file of files) {
  if (!existsSync(join(OLD, file))) copyFileSync(join(AUDIO, file), join(OLD, file));
  const out = join(FIXED, file);
  if (engine) {
    execFileSync(engine, ffmpegFixArgs(join(AUDIO, file), out), { stdio: "ignore" });
  } else {
    const d = decoded.get(join(AUDIO, file));
    if (!d) continue;
    writeFileSync(out, encodeMp3(fixClip(d.pcm, d.rate), d.rate));
  }
}

// Measure again, from the encoded files.
const after = await decodeFiles(files.map((f) => join(FIXED, f)));
const rows: string[] = [];
const applied: string[] = [];
for (const file of files) {
  const clip = AUDIO_MANIFEST.find((c) => c.file === file)!;
  const rules = rulesFor(clip);
  const was = before.find((r) => r.file === file);
  const d = after.get(join(FIXED, file));
  const m = d ? measureClip(d.pcm, d.rate) : null;
  const problems = clipProblems(m, rules);
  const onList = REGENERATE.some((r) => r.file === file);
  let action = "kept the original (fixed copy for the audition page)";
  if (has("apply") && failing.has(file) && problems.length === 0) {
    copyFileSync(join(FIXED, file), join(AUDIO, file));
    applied.push(file);
    action = "REPLACED with the fixed copy";
  } else if (failing.has(file) && problems.length) {
    action = "still failing: needs regeneration";
  }
  rows.push(
    `| ${file} | ${was?.problems.join("; ") || "pass"} | ${problems.join("; ") || "pass"} | ${m ? `${m.speechDb.toFixed(1)} dBFS, ${m.durationSec.toFixed(2)} s` : ""} | ${onList ? "yes" : ""} | ${action} |`,
  );
}
mkdirSync(resolve("docs/audio"), { recursive: true });
writeFileSync(
  resolve("docs/audio/local-fix-report.md"),
  `# Local fix (${engine ? "ffmpeg" : "built-in: Chromium decode, JS processing, MP3 encode"})

Trim to ${0.1} s before and ${0.2} s after the words, speech levelled to -17 dBFS
(peak at most -1 dBFS), background between words lowered by 12 dB.
${has("apply") ? "Shipped clips that failed the measured checks and pass after the fix were replaced." : "Dry run: no shipped clip was replaced."}

| File | Before | After | Level, length | On the regeneration list | Action |
| --- | --- | --- | --- | --- | --- |
${rows.join("\n")}
`,
);
console.log(`${files.length} clips processed; replaced: ${applied.join(", ") || "none"}`);
console.log("report: docs/audio/local-fix-report.md");
