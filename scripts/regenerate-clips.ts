// Makes the clips on the regeneration list again with Edu's voice (ElevenLabs),
// 3 takes each, for you to choose from by ear. DRY RUN unless --apply.
//
//   npx vite-node scripts/regenerate-clips.ts                  # dry run: lists every take and its text
//   npx vite-node scripts/regenerate-clips.ts --apply          # makes them (needs ELEVENLABS_API_KEY)
//   npx vite-node scripts/regenerate-clips.ts --apply --only letter-h.mp3,number-4.mp3
//   npx vite-node scripts/build-audition.ts                    # then listen: audition/index.html
//   npx vite-node scripts/regenerate-clips.ts --promote letter-h.mp3=v2   # ship the take you chose
//
// The key is read from the environment or from the untracked .env file in the
// project root, and never printed. Takes are written to audition/candidates/
// (gitignored). The list is scripts/audio/regenerateList.ts, plus any clip
// still failing docs/audio/clip-report.json.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { planRegeneration, promoteTake, readEnvKey, runRegeneration } from "./audio/regenerate";
import type { RegenEntry } from "./audio/regenerateList";

const has = (flag: string) => process.argv.includes(`--${flag}`);
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const OUT = resolve("audition/candidates");

const promote = arg("promote");
if (promote) {
  const target = promoteTake(promote, OUT, resolve("public/audio"), resolve("audition/old"));
  console.log(`Shipped ${promote} -> ${target}`);
  console.log(
    "If this clip's manifest entry says `available: false` (a new clip), set it to available in src/data/audio/manifest.ts or src/data/edu/dialogue.json.",
  );
  process.exit(0);
}

const report = resolve("docs/audio/clip-report.json");
const stillFailing: RegenEntry[] = existsSync(report)
  ? (JSON.parse(readFileSync(report, "utf8")) as Array<{ file: string; text: string; problems: string[] }>)
      .filter((r) => r.problems.length)
      .map((r) => ({ file: r.file, say: r.text, why: `fails the measured checks: ${r.problems.join("; ")}` }))
  : [];
const plan = planRegeneration(OUT, stillFailing, arg("only")?.split(","));
const apply = has("apply");
const apiKey = process.env.ELEVENLABS_API_KEY?.trim() || readEnvKey(resolve(".env"), "ELEVENLABS_API_KEY");
const voiceId = process.env.ELEVENLABS_VOICE_ID?.trim() || readEnvKey(resolve(".env"), "ELEVENLABS_VOICE_ID") || undefined;

console.log(`${apply ? "Making" : "DRY RUN — would make"} ${plan.length} takes (${new Set(plan.map((t) => t.file)).size} clips):`);
for (const t of plan) console.log(`  ${t.file.padEnd(28)} v${t.variant}  "${t.say}"  (${t.why})`);
const chars = plan.reduce((n, t) => n + t.say.length, 0);
console.log(`About ${chars} characters of speech in all.`);
if (!apply) {
  console.log(`\nNothing was sent. Run with --apply to make them (key ${apiKey ? "found" : "NOT found"}).`);
  process.exit(0);
}
const result = await runRegeneration({ plan, apply, apiKey, voiceId, force: has("force") });
console.log(`made ${result.made.length}, skipped ${result.skipped.length} (already there; --force to remake), failed ${result.failed.length}`);
for (const f of result.failed) console.log(`  FAILED ${f.path}: ${f.reason}`);
console.log("Next: npx vite-node scripts/build-audition.ts, then open audition/index.html");
