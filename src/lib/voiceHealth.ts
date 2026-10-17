// Deployment health for the speech path, as booleans only. Answers "is this
// deployment able to transcribe at all?" without exposing any secret: the
// response says whether a key is PRESENT, never what it is.
//
// `check` is injectable so the logic is testable without the network.

export interface VoiceHealth {
  /** GROQ_API_KEY is set to a non-empty value. */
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
  probe: (key: string) => Promise<boolean> = probeProvider,
  now: () => number = Date.now,
): Promise<VoiceHealth> {
  const key = env.GROQ_API_KEY;
  const sttKeyPresent = present(key);
  return {
    sttKeyPresent,
    elevenLabsKeyPresent: present(env.ELEVENLABS_API_KEY),
    providerReachable: sttKeyPresent && key ? await cachedProbe(key, probe, now()) : false,
    commitSha: present(env.VERCEL_GIT_COMMIT_SHA) ? (env.VERCEL_GIT_COMMIT_SHA as string) : null,
  };
}
