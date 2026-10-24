// Speech-to-text provider settings, read from the server environment only.
// Pure (no network): every value is parsed and bounded here, so a typo in a
// Vercel variable falls back to the documented default instead of breaking
// transcription. docs/STT_RELIABILITY.md lists every variable.

export type SttProviderName = "deepgram" | "groq";
export const STT_PROVIDERS: readonly SttProviderName[] = ["deepgram", "groq"];

/** Deepgram models the diagnostics override may ask for. */
export const DEEPGRAM_OVERRIDE_MODELS = ["nova-2", "nova-3"] as const;
export type DeepgramOverrideModel = (typeof DEEPGRAM_OVERRIDE_MODELS)[number];

export const DEEPGRAM_DEFAULTS = {
  model: "nova-2",
  language: "en-IN",
  boosting: true,
  keywordWeight: 2,
  mipOptOut: true,
  /** T3: on by default; DEEPGRAM_RETRY_EMPTY_PADDED=false turns it off. */
  retryEmptyPadded: true,
} as const;

export interface DeepgramSettings {
  model: string;
  language: string;
  boosting: boolean;
  /** nova-2 `keywords` intensifier. */
  keywordWeight: number;
  /** Opt the request out of Deepgram's Model Improvement Program. */
  mipOptOut: boolean;
  /** On an empty transcript from a clearly audible clip, retry once padded. */
  retryEmptyPadded: boolean;
}

export interface SttSettings {
  provider: SttProviderName;
  /** Used once, only after a technical failure of `provider`. */
  fallback: SttProviderName | null;
  deepgram: DeepgramSettings;
  /** A diagnostics request may override provider, model and boosting. */
  allowOverride: boolean;
  /** Accept the experimental error-aliases ("two" for O, ...). */
  experimentalAliases: boolean;
  /** Scoring switches sent to the client with every result (kill switches,
   *  all on by default): T2 same-letter repeats, T4 the lenient second try
   *  for a dropped consonant, T5 hints for known confusions. */
  sameLetterRepeats: boolean;
  lenientVowelRetry: boolean;
  confusionHints: boolean;
  /** A1: accent aliases ("hatch"/"hedge" for H, "raw"/"arr" for R). */
  accentAliases: boolean;
}

/** What a diagnostics request may ask to change (ignored unless allowed). */
export interface SttOverride {
  provider?: SttProviderName;
  model?: DeepgramOverrideModel;
  boosting?: boolean;
}

type Env = Record<string, string | undefined>;

const present = (v: string | undefined) => typeof v === "string" && v.trim().length > 0;

/** "true"/"1"/"yes"/"on" -> true, "false"/"0"/"no"/"off" -> false, else the default. */
export function envFlag(value: string | undefined, fallback: boolean): boolean {
  const v = (value ?? "").trim().toLowerCase();
  if (["true", "1", "yes", "on"].includes(v)) return true;
  if (["false", "0", "no", "off"].includes(v)) return false;
  return fallback;
}

function providerName(value: string | undefined): SttProviderName | null {
  const v = (value ?? "").trim().toLowerCase();
  return (STT_PROVIDERS as readonly string[]).includes(v) ? (v as SttProviderName) : null;
}

/** A model id as Deepgram writes them ("nova-2", "nova-3-general"); anything
 *  else falls back to the default rather than reaching the URL. */
export function deepgramModel(value: string | undefined): string {
  const v = (value ?? "").trim().toLowerCase();
  return /^[a-z][a-z0-9.-]{0,39}$/.test(v) ? v : DEEPGRAM_DEFAULTS.model;
}

/** A BCP-47-ish language tag ("en-IN", "en"). */
export function deepgramLanguage(value: string | undefined): string {
  const v = (value ?? "").trim();
  return /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(v) ? v : DEEPGRAM_DEFAULTS.language;
}

/** The nova-2 keyword intensifier: a positive number up to 10. */
export function keywordWeight(value: string | undefined): number {
  const n = Number((value ?? "").trim());
  return Number.isFinite(n) && n > 0 && n <= 10 && (value ?? "").trim() !== ""
    ? n
    : DEEPGRAM_DEFAULTS.keywordWeight;
}

/**
 * The provider that serves a request. STT_PROVIDER wins when it names one.
 * Unset: Deepgram when DEEPGRAM_API_KEY is set, otherwise Groq when only
 * GROQ_API_KEY is set (so a deployment without a Deepgram key keeps working
 * exactly as before), otherwise Deepgram.
 */
export function resolveProvider(env: Env): SttProviderName {
  const named = providerName(env.STT_PROVIDER);
  if (named) return named;
  if (present(env.DEEPGRAM_API_KEY)) return "deepgram";
  if (present(env.GROQ_API_KEY)) return "groq";
  return "deepgram";
}

/** STT_FALLBACK names the other provider or "none". Unset: Groq behind
 *  Deepgram when GROQ_API_KEY exists. Never the provider itself, never one
 *  without a key. */
export function resolveFallback(env: Env, provider: SttProviderName): SttProviderName | null {
  const raw = (env.STT_FALLBACK ?? "").trim().toLowerCase();
  const wanted: SttProviderName | null =
    raw === "none" ? null : (providerName(raw) ?? (provider === "deepgram" ? "groq" : null));
  if (!wanted || wanted === provider) return null;
  const key = wanted === "groq" ? env.GROQ_API_KEY : env.DEEPGRAM_API_KEY;
  return present(key) ? wanted : null;
}

export function readSttSettings(env: Env = process.env): SttSettings {
  const provider = resolveProvider(env);
  return {
    provider,
    fallback: resolveFallback(env, provider),
    deepgram: {
      model: deepgramModel(env.DEEPGRAM_MODEL),
      language: deepgramLanguage(env.DEEPGRAM_LANGUAGE),
      boosting: envFlag(env.DEEPGRAM_BOOSTING, DEEPGRAM_DEFAULTS.boosting),
      keywordWeight: keywordWeight(env.DEEPGRAM_KEYWORD_WEIGHT),
      mipOptOut: envFlag(env.DEEPGRAM_MIP_OPT_OUT, DEEPGRAM_DEFAULTS.mipOptOut),
      retryEmptyPadded: envFlag(env.DEEPGRAM_RETRY_EMPTY_PADDED, DEEPGRAM_DEFAULTS.retryEmptyPadded),
    },
    allowOverride: envFlag(env.STT_ALLOW_OVERRIDE, false),
    experimentalAliases: envFlag(env.STT_EXPERIMENTAL_ALIASES, false),
    sameLetterRepeats: envFlag(env.STT_SAME_LETTER_REPEATS, true),
    lenientVowelRetry: envFlag(env.STT_LENIENT_VOWEL_RETRY, true),
    confusionHints: envFlag(env.STT_CONFUSION_HINTS, true),
    accentAliases: envFlag(env.STT_ACCENT_ALIASES, true),
  };
}

/**
 * Apply a diagnostics override when STT_ALLOW_OVERRIDE is on; otherwise the
 * settings are returned unchanged. An override only changes this request.
 */
export function applyOverride(
  settings: SttSettings,
  override: SttOverride | undefined,
): { settings: SttSettings; applied: boolean } {
  if (!override || !settings.allowOverride) return { settings, applied: false };
  const changed =
    override.provider !== undefined || override.model !== undefined || override.boosting !== undefined;
  if (!changed) return { settings, applied: false };
  const provider = override.provider ?? settings.provider;
  return {
    applied: true,
    settings: {
      ...settings,
      provider,
      fallback: settings.fallback === provider ? null : settings.fallback,
      deepgram: {
        ...settings.deepgram,
        model: override.model ?? settings.deepgram.model,
        boosting: override.boosting ?? settings.deepgram.boosting,
      },
    },
  };
}
