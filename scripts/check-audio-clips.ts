// Checks every clip in the audio manifest and writes docs/audio/clip-report.md
// (see scripts/audio/check-clips.ts for the rules).
//
//   npx vite-node scripts/check-audio-clips.ts [--dir public/audio] [--out docs/audio/clip-report]
import { resolve } from "node:path";
import { checkClips, writeReport } from "./audio/check-clips";

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const dir = resolve(arg("dir", "public/audio"));
const out = resolve(arg("out", "docs/audio/clip-report"));
const rows = await checkClips(dir);
const { failing, total } = writeReport(rows, out);
console.log(`${total} files, ${failing} failing -> ${out}.md`);
for (const r of rows.filter((x) => x.problems.length)) console.log(`  FAIL ${r.file}: ${r.problems.join("; ")}`);
process.exitCode = failing ? 1 : 0;
