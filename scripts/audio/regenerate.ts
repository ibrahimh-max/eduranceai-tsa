// Making clips again with Edu's voice. Pure apart from the injected fetch and
// file writes, so it is tested with a mocked voice service
// (tests/launch-g7-audio.test.ts). CLI: scripts/regenerate-clips.ts.

import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { REGEN_VARIANTS, REGENERATE, type RegenEntry } from "./regenerateList";

/** The voice and settings of the shipped clips (scripts/generate-audio.ts). */
export const DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM";
export const MODEL_ID = "eleven_multilingual_v2";
export const VOICE_SETTINGS = { stability: 0.5, similarity_boost: 0.75 };

export interface PlannedTake {
  file: string;
  say: string;
  why: string;
  variant: number;
  seed: number;
  /** Where the take is written: <outDir>/<file stem>/v<variant>.mp3 */
  path: string;
}

/** Every take to make: each listed clip REGEN_VARIANTS times, with fixed seeds
 *  so a take can be made again exactly. `alsoFailing` adds clips that still
 *  fail the measured checks (from docs/audio/clip-report.json). */
export function planRegeneration(
  outDir: string,
  alsoFailing: readonly RegenEntry[] = [],
  only?: readonly string[],
  variants = REGEN_VARIANTS,
): PlannedTake[] {
  const entries = [...REGENERATE, ...alsoFailing.filter((e) => !REGENERATE.some((r) => r.file === e.file))].filter(
    (e) => !only || only.includes(e.file),
  );
  return entries.flatMap((e) =>
    Array.from({ length: variants }, (_, i) => ({
      ...e,
      variant: i + 1,
      seed: 1000 + i * 17,
      path: join(outDir, e.file.replace(/\.mp3$/, ""), `v${i + 1}.mp3`),
    })),
  );
}

/** Reads one key from a .env-style file without loading anything else. */
export function readEnvKey(path: string, key: string): string | null {
  if (!existsSync(path)) return null;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && m[1] === key) {
      const value = m[2].replace(/^["']|["']$/g, "").trim();
      return value || null;
    }
  }
  return null;
}

export interface RunResult {
  made: string[];
  failed: Array<{ path: string; reason: string }>;
  skipped: string[];
}

/** Calls the voice service for each planned take. Nothing is called on a dry
 *  run. The key is never printed or written anywhere. */
export async function runRegeneration(input: {
  plan: readonly PlannedTake[];
  apply: boolean;
  apiKey: string | null;
  voiceId?: string;
  fetchImpl?: typeof fetch;
  force?: boolean;
}): Promise<RunResult> {
  const result: RunResult = { made: [], failed: [], skipped: [] };
  if (!input.apply) {
    result.skipped = input.plan.map((t) => t.path);
    return result;
  }
  if (!input.apiKey) throw new Error("ELEVENLABS_API_KEY is not set (environment or .env). Nothing was generated.");
  const fetchImpl = input.fetchImpl ?? fetch;
  for (const take of input.plan) {
    if (!input.force && existsSync(take.path)) {
      result.skipped.push(take.path);
      continue;
    }
    try {
      const res = await fetchImpl(`https://api.elevenlabs.io/v1/text-to-speech/${input.voiceId ?? DEFAULT_VOICE_ID}`, {
        method: "POST",
        headers: { "xi-api-key": input.apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify({ text: take.say, model_id: MODEL_ID, voice_settings: VOICE_SETTINGS, seed: take.seed }),
      });
      if (!res.ok) throw new Error(`voice service ${res.status}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length < 500) throw new Error("empty audio");
      mkdirSync(dirname(take.path), { recursive: true });
      writeFileSync(take.path, bytes);
      result.made.push(take.path);
    } catch (error) {
      result.failed.push({ path: take.path, reason: error instanceof Error ? error.message : "failed" });
    }
  }
  return result;
}

/** Ships a chosen take: copies <outDir>/<stem>/v<n>.mp3 (or, for "=fix", the
 *  local fix) over public/audio/<file>. The old file is kept in audition/old/. */
export function promoteTake(
  choice: string,
  outDir: string,
  audioDir: string,
  oldDir: string,
  fixDir = join(dirname(outDir), "local-fix"),
): string {
  const m = choice.match(/^([a-z0-9-]+\.mp3)=(v(\d+)|fix)$/);
  if (!m) throw new Error(`expected <file>.mp3=v<n> or <file>.mp3=fix, got "${choice}"`);
  const [, file, which, n] = m;
  const take = which === "fix" ? join(fixDir, file) : join(outDir, file.replace(/\.mp3$/, ""), `v${n}.mp3`);
  if (!existsSync(take)) throw new Error(`no such take: ${take}`);
  const target = join(audioDir, file);
  mkdirSync(oldDir, { recursive: true });
  if (existsSync(target) && !existsSync(join(oldDir, file))) copyFileSync(target, join(oldDir, file));
  copyFileSync(take, target);
  return target;
}
