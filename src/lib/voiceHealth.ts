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

export async function getVoiceHealth(
  env: Env = process.env,
  probe: (key: string) => Promise<boolean> = probeProvider,
): Promise<VoiceHealth> {
  const key = env.GROQ_API_KEY;
  const sttKeyPresent = present(key);
  return {
    sttKeyPresent,
    elevenLabsKeyPresent: present(env.ELEVENLABS_API_KEY),
    providerReachable: sttKeyPresent && key ? await probe(key) : false,
    commitSha: present(env.VERCEL_GIT_COMMIT_SHA) ? (env.VERCEL_GIT_COMMIT_SHA as string) : null,
  };
}
