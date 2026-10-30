// Levels a clip that sits at the wrong volume, with one gain change and
// nothing else: the words are not re-recorded, re-timed or filtered, only
// turned down (or up). Same file name, same format (mono MP3, 128 kbps).
//
//   npx vite-node scripts/level-clips.ts                 # DRY RUN: what is off, and by how much
//   npx vite-node scripts/level-clips.ts --apply
//   npx vite-node scripts/level-clips.ts --apply --only letter-p.mp3
//   npx vite-node scripts/level-clips.ts --tolerance 4   # dB outside the band before a clip is levelled
//
// "The band of its neighbours" is the loudness range spanned by the clip
// before it and the clip after it in the same family, in curriculum order
// (letters A-Z, Reading's numbers, Math's numbers). The shipped clips are not
// level-matched to one another, so the band is a range, not a single number;
// a clip more than --tolerance outside it is brought to the middle of it.
// ffmpeg is not required (and is not installed here): the gain is applied to
// the decoded samples and re-encoded with the project's own MP3 encoder.
import { existsSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { decodeFiles } from "./audio/check-clips";
import { measureClip, RULES } from "./audio/measure";
import { encodeMp3, gainClip, gainForTarget } from "./audio/process";
import { AUDIO_MANIFEST } from "../src/data/audio/manifest";
import { letterItems } from "../src/modules/reading/data/letters.ts";
import { numberItems as readingNumbers } from "../src/modules/reading/data/numbers.ts";
import { numberItems as mathNumbers } from "../src/modules/math/data/numbers.ts";

const has = (flag: string) => process.argv.includes(`--${flag}`);
const arg = (name: string, fallback: string | null = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const APPLY = has("apply");
const TOLERANCE = Number(arg("tolerance", "4"));
const ONLY = arg("only")?.split(",") ?? null;
const DIR = resolve("public/audio");

const fileFor = (id: string) => AUDIO_MANIFEST.find((c) => c.id === id)?.file ?? null;

/** Each family in curriculum order, as the files that play for it. One file
 *  can serve several ids (upper and lower case share a recording); it appears
 *  once, at its first place in the order. */
function families(): Array<{ name: string; files: string[] }> {
  const seen = (ids: string[]) => {
    const out: string[] = [];
    for (const id of ids) {
      const file = fileFor(id);
      if (file && existsSync(join(DIR, file)) && !out.includes(file)) out.push(file);
    }
    return out;
  };
  const mathIds: string[] = [];
  for (const item of mathNumbers) {
    const id = `math-number-${item.label}`;
    if (!mathIds.includes(id)) mathIds.push(id);
  }
  return [
    { name: "letters", files: seen(letterItems.map((i) => i.id)) },
    { name: "reading numbers", files: seen(readingNumbers.map((i) => i.id)) },
    { name: "math numbers", files: seen(mathIds) },
  ];
}

const groups = families();
const allFiles = [...new Set(groups.flatMap((g) => g.files))];
const decoded = await decodeFiles(allFiles.map((f) => join(DIR, f)));
const level = new Map<string, { speechDb: number; peakDb: number }>();
for (const file of allFiles) {
  const d = decoded.get(join(DIR, file));
  if (!d) continue;
  const m = measureClip(d.pcm, d.rate);
  level.set(file, { speechDb: m.speechDb, peakDb: m.peakDb });
}

interface Job {
  family: string;
  file: string;
  neighbours: string[];
  speechDb: number;
  bandLow: number;
  bandHigh: number;
  target: number;
  gainDb: number;
  why: string;
}
const jobs: Job[] = [];
for (const group of groups) {
  for (let i = 0; i < group.files.length; i++) {
    const file = group.files[i];
    const me = level.get(file);
    // The two neighbours in order; at either end, the one neighbour there is.
    const names = [group.files[i - 1], group.files[i + 1]].filter(Boolean) as string[];
    const dbs = names.map((n) => level.get(n)?.speechDb).filter((x): x is number => typeof x === "number");
    if (!me || dbs.length === 0) continue;
    const bandLow = Math.min(...dbs);
    const bandHigh = Math.max(...dbs);
    const outside = me.speechDb > bandHigh ? me.speechDb - bandHigh : me.speechDb < bandLow ? bandLow - me.speechDb : 0;
    // Two reasons to level a clip: it breaks the project's own loudness rule
    // (check-audio-clips reports it), or it sits far outside the band its
    // neighbours span, which is what a child hears as one letter shouting.
    const breaksRules = me.speechDb > RULES.item.maxSpeechDb || me.speechDb < RULES.item.minSpeechDb;
    if (!breaksRules && outside <= TOLERANCE) continue;
    const target = (bandLow + bandHigh) / 2;
    const gainDb = gainForTarget(me.speechDb, target, me.peakDb);
    jobs.push({ family: group.name, file, neighbours: names, speechDb: me.speechDb, bandLow, bandHigh, target, gainDb, why: breaksRules ? `outside ${RULES.item.minSpeechDb}..${RULES.item.maxSpeechDb} dBFS` : `${outside.toFixed(1)} dB outside the band` });
  }
}

const chosen = ONLY ? jobs.filter((j) => ONLY.includes(j.file)) : jobs;
console.log(`${allFiles.length} clips checked in ${groups.length} families; ${jobs.length} to level (breaking the loudness rule, or more than ${TOLERANCE} dB outside their neighbours' band).`);
for (const j of jobs) {
  const mark = chosen.includes(j) ? (APPLY ? "LEVEL" : "would level") : "skipped (--only)";
  console.log(
    `  ${j.file.padEnd(20)} ${j.speechDb.toFixed(1)} dBFS (${j.why}), neighbours ${j.neighbours.join(" and ")} span ${j.bandLow.toFixed(1)} to ${j.bandHigh.toFixed(1)} -> ${j.target.toFixed(1)} (${j.gainDb >= 0 ? "+" : ""}${j.gainDb.toFixed(1)} dB)  ${mark}`,
  );
}
if (!APPLY) {
  console.log("\nNothing was written. Run with --apply.");
  process.exit(0);
}
for (const j of chosen) {
  const path = join(DIR, j.file);
  const d = decoded.get(path)!;
  const before = statSync(path).size;
  const mp3 = encodeMp3(gainClip(d.pcm, j.gainDb), d.rate);
  writeFileSync(path, mp3);
  const after = measureClip((await decodeFiles([path])).get(path)!.pcm, d.rate);
  console.log(
    `  ${j.file}: ${before} -> ${statSync(path).size} B, ${j.speechDb.toFixed(1)} -> ${after.speechDb.toFixed(1)} dBFS, peak ${after.peakDb.toFixed(1)} dBFS, ${after.durationSec.toFixed(3)} s`,
  );
}
console.log(`\n${chosen.length} clip(s) levelled. Next: npx vite-node scripts/check-audio-clips.ts`);
