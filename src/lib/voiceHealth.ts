// Deployment health for the speech path, as booleans only. Answers "is this
// deployment able to transcribe at all?" without exposing any secret: the
// response says whether a key is PRESENT, never what it is.
//
// `check` is injectable so the logic is testable without the network.

import { readSttSettings, resolveProvider, type SttProviderName } from "./stt/settings";

export interface VoiceHealth {
  /** The ACTIVE provider's key is set (DEEPGRAM_API_KEY or GROQ_API_KEY;
   *  see sttProvider in SttHealth). */
  sttKeyPresent: boolean;
  /** ELEVENLABS_API_KEY is set. Runtime speech does not need it (clips are
   *  prerecorded); reported so a missing key is visible, not assumed. */
  elevenLabsKeyPresent: boolean;
  /** The STT provider answered an authenticated request with a 2xx. */
  providerReachable: boolean;
  /** The git commit this build was made from, if the platform exposes it. */
  commitSha: string | null;
}

type Env = Record<string, string | undefined>;

const PROVIDER_MODELS_URL = "https://api.groq.com/openai/v1/models";
const DEEPGRAM_PROJECTS_URL = "https://api.deepgram.com/v1/projects";
const PROVIDER_TIMEOUT_MS = 4000;

function present(value: string | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/** Lists models with the key: a cheap, non-billable call that proves both the
 *  network path and that the key authenticates. Never throws. */
export async function probeProvider(
  key: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const res = await fetchImpl(PROVIDER_MODELS_URL, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Deepgram: list the key's projects (no transcription, nothing billed). A
 *  403 means the key was recognised but may not list projects, which still
 *  proves the network path and the key; 401 is a bad key. Never throws. */
export async function probeDeepgram(key: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await fetchImpl(DEEPGRAM_PROJECTS_URL, {
      headers: { Authorization: `Token ${key}` },
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
    return res.ok || res.status === 403;
  } catch {
    return false;
  }
}

/** How long a provider check is reused. The endpoint is public and each real
 *  check is a call to Groq, so repeated requests must not each make one. */
export const PROVIDER_CHECK_CACHE_MS = 60_000;

interface CachedCheck {
  at: number;
  /** A non-reversible fingerprint of the key, so a changed key re-checks
   *  without the key itself being stored a second time. */
  keyFingerprint: string;
  result: Promise<boolean>;
}
let providerCheck: CachedCheck | null = null;

function fingerprint(value: string): string {
  let h = 5381;
  for (let i = 0; i < value.length; i++) h = ((h << 5) + h + value.charCodeAt(i)) | 0;
  return `${value.length}:${h}`;
}

/** Test hook. */
export function resetProviderCheckCache(): void {
  providerCheck = null;
}

/** One provider check per key per minute. Concurrent callers share the check
 *  in flight; a failed check is cached too, so an outage is not hammered. */
function cachedProbe(
  key: string,
  probe: (key: string) => Promise<boolean>,
  now: number,
): Promise<boolean> {
  const keyFingerprint = fingerprint(key);
  if (
    providerCheck &&
    providerCheck.keyFingerprint === keyFingerprint &&
    now - providerCheck.at < PROVIDER_CHECK_CACHE_MS
  ) {
    return providerCheck.result;
  }
  // A probe that throws counts as unreachable rather than failing the endpoint.
  const result = Promise.resolve()
    .then(() => probe(key))
    .catch(() => false);
  providerCheck = { at: now, keyFingerprint, result };
  return result;
}

export async function getVoiceHealth(
  env: Env = process.env,
  probe: (key: string) => Promise<boolean> = resolveProvider(env) === "deepgram" ? probeDeepgram : probeProvider,
  now: () => number = Date.now,
): Promise<VoiceHealth> {
  // The provider that will actually serve requests (lib/stt/settings).
  const key = resolveProvider(env) === "deepgram" ? env.DEEPGRAM_API_KEY : env.GROQ_API_KEY;
  const sttKeyPresent = present(key);
  return {
    sttKeyPresent,
    elevenLabsKeyPresent: present(env.ELEVENLABS_API_KEY),
    providerReachable: sttKeyPresent && key ? await cachedProbe(key, probe, now()) : false,
    commitSha: present(env.VERCEL_GIT_COMMIT_SHA) ? (env.VERCEL_GIT_COMMIT_SHA as string) : null,
  };
}

/** Which speech provider and settings this deployment uses. Names, booleans
 *  and model ids only, never a key. Served by /api/health/voice next to
 *  VoiceHealth. */
export interface SttHealth {
  sttProvider: SttProviderName;
  /** The model the provider is asked for (Deepgram's DEEPGRAM_MODEL, or
   *  Groq's default Whisper model). */
  model: string;
  language: string;
  boosting: boolean | null;
  sttFallback: SttProviderName | null;
  deepgramKeyPresent: boolean;
  groqKeyPresent: boolean;
  overrideAllowed: boolean;
  experimentalAliases: boolean;
}

export function getSttHealth(env: Env = process.env): SttHealth {
  const s = readSttSettings(env);
  const deepgram = s.provider === "deepgram";
  return {
    sttProvider: s.provider,
    model: deepgram ? s.deepgram.model : "whisper-large-v3-turbo",
    language: deepgram ? s.deepgram.language : "en",
    boosting: deepgram ? s.deepgram.boosting : null,
    sttFallback: s.fallback,
    deepgramKeyPresent: present(env.DEEPGRAM_API_KEY),
    groqKeyPresent: present(env.GROQ_API_KEY),
    overrideAllowed: s.allowOverride,
    experimentalAliases: s.experimentalAliases,
  };
}

/** What /api/health/voice returns. */
export type VoiceHealthReport = VoiceHealth & Partial<SttHealth>;
