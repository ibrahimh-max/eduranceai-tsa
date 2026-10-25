// Checks EVERY clip in the audio manifest: it exists, is not empty or silent,
// has a sensible length, no clipping, a low noise floor, little leading and
// trailing silence, and a sensible loudness. Writes a report.
//
//   npx vite-node scripts/check-audio-clips.ts [--dir public/audio] [--out docs/audio/clip-report]
//
// MP3s are decoded with the browser's own decoder (Playwright's Chromium), so
// no ffmpeg is needed. Pronunciation cannot be checked by a script.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { AUDIO_MANIFEST, type AudioClip } from "../../src/data/audio/manifest";
import { RULES, clipProblems, measureClip, type ClipMeasure } from "./measure";

const DIR = resolve("public/audio");
const OUT = resolve("docs/audio/clip-report");

export function rulesFor(clip: Pick<AudioClip, "category">) {
  return ["sentence", "phrase", "edu_dialogue"].includes(clip.category) ? RULES.line : RULES.item;
}

export interface ClipCheck {
  file: string;
  ids: string[];
  category: string;
  text: string;
  available: boolean;
  bytes: number;
  measure: ClipMeasure | null;
  problems: string[];
}

/** Decodes MP3 files to mono PCM with Chromium. */
export async function decodeFiles(paths: string[]): Promise<Map<string, { rate: number; pcm: Float32Array } | null>> {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent("<!doctype html><title>decode</title>");
  const out = new Map<string, { rate: number; pcm: Float32Array } | null>();
  for (const path of paths) {
    const b64 = readFileSync(path).toString("base64");
    const result = await page.evaluate(async (data: string) => {
      try {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        const ctx = new OfflineAudioContext(1, 1, 44100);
        const buf = await ctx.decodeAudioData(bytes.buffer);
        const mono = new Float32Array(buf.length);
        for (let ch = 0; ch < buf.numberOfChannels; ch++) {
          const d = buf.getChannelData(ch);
          for (let i = 0; i < d.length; i++) mono[i] += d[i] / buf.numberOfChannels;
        }
        let s = "";
        const u8 = new Uint8Array(mono.buffer);
        for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
        return { rate: buf.sampleRate, pcm: btoa(s) };
      } catch {
        return null;
      }
    }, b64);
    out.set(
      path,
      result ? { rate: result.rate, pcm: new Float32Array(new Uint8Array(Buffer.from(result.pcm, "base64")).buffer) } : null,
    );
  }
  await browser.close();
  return out;
}

export async function checkClips(dir = DIR, manifest: readonly AudioClip[] = AUDIO_MANIFEST): Promise<ClipCheck[]> {
  const byFile = new Map<string, AudioClip[]>();
  for (const clip of manifest) byFile.set(clip.file, [...(byFile.get(clip.file) ?? []), clip]);
  const files = [...byFile.keys()];
  const present = files.filter((f) => existsSync(join(dir, f)));
  const decoded = await decodeFiles(present.map((f) => join(dir, f)));
  return files.map((file) => {
    const clips = byFile.get(file)!;
    const first = clips[0];
    const available = clips.every((c) => c.available !== false);
    const path = join(dir, file);
    const bytes = existsSync(path) ? statSync(path).size : 0;
    const d = decoded.get(path) ?? null;
    const measure = d ? measureClip(d.pcm, d.rate) : null;
    const problems = !available && bytes === 0 ? [] : bytes < 1000 ? ["missing or empty file"] : clipProblems(measure, rulesFor(first));
    return { file, ids: clips.map((c) => c.id), category: first.category, text: first.text, available, bytes, measure, problems };
  });
}

function table(rows: ClipCheck[]): string {
  const f = (n: number | undefined, d = 1) => (n === undefined ? "" : n.toFixed(d));
  const lines = [
    "| File | Text | Length s | Speech dBFS | Peak dBFS | Noise floor | Lead s | Trail s | Result |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const r of rows) {
    const m = r.measure;
    lines.push(
      `| ${r.file} | ${r.text.replace(/\|/g, "/")} | ${f(m?.durationSec, 2)} | ${f(m?.speechDb)} | ${f(m?.peakDb)} | ${f(m?.noiseFloorDb)} | ${f(m?.leadingSilenceSec, 2)} | ${f(m?.trailingSilenceSec, 2)} | ${r.problems.length ? `FAIL: ${r.problems.join("; ")}` : r.available ? "pass" : "not generated yet"} |`,
    );
  }
  return lines.join("\n");
}

export function writeReport(rows: ClipCheck[], out = OUT, title = "Audio clip check") {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(`${out}.json`, JSON.stringify(rows, null, 1));
  const failing = rows.filter((r) => r.problems.length);
  const md = `# ${title}

${rows.length} files checked (${new Date().toISOString().slice(0, 10)}): ${rows.length - failing.length} pass, ${failing.length} fail.
Rules: short items (letters, numbers, sounds, words) at most ${RULES.item.maxDurationSec} s with at most ${RULES.item.maxLeadingSilenceSec} s of silence before and ${RULES.item.maxTrailingSilenceSec} s after; lines (Edu's dialogue, phrases, sentences) at most ${RULES.line.maxDurationSec} s; speech level ${RULES.item.minSpeechDb} to ${RULES.item.maxSpeechDb} dBFS RMS; noise floor at most ${RULES.item.maxNoiseFloorDb} dBFS; no clipping. Pronunciation is not checked by this script.

## Failing

${failing.length ? table(failing) : "None."}

## All clips

${table(rows)}
`;
  writeFileSync(`${out}.md`, md);
  return { failing: failing.length, total: rows.length };
}
