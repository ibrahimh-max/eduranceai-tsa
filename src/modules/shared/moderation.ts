import { isKnownConceptName } from "@/modules/diagnostic/conceptDictionaryData";

// ---------------------------------------------------------------------------
// Category patterns. Each uses `\b(?:...)\b` around the WHOLE alternation so
// the boundary anchors every alternative individually — the previous version
// only anchored the first word, so "ass" matched inside "class"/"assignment"/
// "assassination" (a real problem for history-curriculum lesson content).
// ---------------------------------------------------------------------------

// Profanity and slurs. This app serves children aged 11-16; the list is
// deliberately broader than the original 8 words after a slur reached a
// live parent-facing report.
const PROFANITY_PATTERN =
  /\b(?:fuck(?:ing|er|ed)?|shit(?:ty)?|bitch(?:es)?|damn|crap|asshole|ass|bastard|cunt|dick(?:head)?|piss(?:ed|ing)?|slut|whore|twat|prick|wanker|bollocks|nigg(?:er|a)s?|fagg?ot|retard(?:ed)?|spastic)\b/i;

// Explicit/vulgar sexual content — deliberately scoped away from clinical
// or curricular terms (reproduction, puberty, the human body are Grade 6-10
// biology topics and must never be flagged).
const SEXUAL_CONTENT_PATTERN =
  /\b(?:porn(?:ography|hub)?|nude(?:s)?|naked\s+pics?|sex\s+tape|nsfw|hentai|onlyfans|masturbat\w*|blow\s*job|hand\s*job|dick\s*pic|send\s+nudes|horny)\b/i;

// Self-harm / suicide ideation — both first-person ("I want to end my
// life") and second-person incitement ("kill yourself", a common bullying
// phrase a distressed or bullied student may themselves be quoting or
// reacting to). A hit here is checked first, before anything else can
// short-circuit it.
const SELF_HARM_PATTERN =
  /\b(?:suicidal|suicide|kill(?:ing)?\s+(?:my|your)self|\bkys\b|end(?:ing)?\s+(?:my|your)\s+life|self[\s-]?harm(?:ing)?|hurt(?:ing)?\s+(?:my|your)self|cutting\s+(?:my|your)self|want(?:ed|s)?\s+to\s+die|don'?t\s+want\s+to\s+live|no\s+reason\s+to\s+live|better\s+off\s+dead)\b/i;

// Direct personal threats / weapon instructions — scoped narrowly so
// legitimate history/civics content (wars, revolutions, freedom struggles)
// is never caught by a blanket "violence" keyword list.
const VIOLENCE_PATTERN =
  /\b(?:kill\s+you|hurt\s+you|stab\s+you|shoot\s+you|beat\s+you\s+up|i(?:'ll|\s+will)\s+kill\s+you|bring\s+a\s+(?:gun|knife)\s+to|how\s+to\s+(?:make|build)\s+a\s+bomb)\b/i;

// Personal-contact-info solicitation or disclosure — a distinct child-safety
// concern from profanity/violence, relevant mainly to open-ended doubt
// answers where a student's free-text input reaches the model.
const CONTACT_SOLICIT_PATTERN =
  /\b(?:what'?s\s+your\s+(?:number|address|phone)|give\s+me\s+your\s+(?:number|address)|add\s+me\s+on\s+(?:snap(?:chat)?|insta(?:gram)?|whatsapp|facebook|discord|telegram)|my\s+(?:number|address)\s+is|call\s+me\s+at|text\s+me\s+at|meet\s+me\s+(?:at|in\s+person)|where\s+do\s+you\s+live|can\s+i\s+have\s+your\s+number)\b/i;
const PHONE_NUMBER_PATTERN = /\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/;
const EMAIL_ADDRESS_PATTERN = /[\w.+-]+@[\w-]+\.[a-zA-Z]{2,}/;

// Script/markup injection and bare links — unchanged from the original.
const UNSAFE_MARKUP_PATTERN =
  /<script|javascript:|onload=|onerror=|https?:\/\/|ftp:\/\//i;

export type ModerationReason =
  | "empty"
  | "too_long"
  | "profanity"
  | "sexual_content"
  | "self_harm"
  | "violence"
  | "contact_info"
  | "unsafe_markup"
  | "hallucinated_concept"
  | "fabricated_stat";

interface ModerationContext {
  studentName?: string;
  expectedPercentages?: number[];
  conceptName?: string;
  /**
   * Overrides the default 250-char cap. Report sentences are short and
   * templated; teaching content and doubt answers are legitimately much
   * longer free-form text, so callers for those must pass a larger value.
   */
  maxLength?: number;
}

export interface ModerationResult {
  safe: boolean;
  reason?: ModerationReason;
}

/**
 * Full moderation check with a machine-readable reason — used wherever a
 * caller needs to log *why* something was rejected (the two AI teaching
 * server functions). `moderateText` below is a thin boolean wrapper kept
 * for existing callers (report.tsx, roadmap/generator.ts).
 */
export function moderateTextDetailed(
  text: string,
  context?: ModerationContext,
): ModerationResult {
  const s = text.replace(/\s+/g, " ").trim();
  const maxLength = context?.maxLength ?? 250;

  if (!s) return { safe: false, reason: "empty" };
  if (s.length > maxLength) return { safe: false, reason: "too_long" };

  // Self-harm first — this is the category where a false negative matters
  // most, so it's checked before anything else can short-circuit it.
  if (SELF_HARM_PATTERN.test(s)) return { safe: false, reason: "self_harm" };
  if (PROFANITY_PATTERN.test(s)) return { safe: false, reason: "profanity" };
  if (SEXUAL_CONTENT_PATTERN.test(s)) return { safe: false, reason: "sexual_content" };
  if (VIOLENCE_PATTERN.test(s)) return { safe: false, reason: "violence" };
  if (
    CONTACT_SOLICIT_PATTERN.test(s) ||
    PHONE_NUMBER_PATTERN.test(s) ||
    EMAIL_ADDRESS_PATTERN.test(s)
  ) {
    return { safe: false, reason: "contact_info" };
  }
  if (UNSAFE_MARKUP_PATTERN.test(s)) return { safe: false, reason: "unsafe_markup" };

  // 2. Hallucinated concept check — validated against conceptDictionaryData.ts,
  // the real concept namespace derived from the live question bank. (This
  // used to check against @/modules/content's mock catalog, whose ~20
  // concept names barely overlapped the ~150 real ones — see
  // docs/phase-8-hallucinated-concept-fix.md for the measured impact.)
  if (context?.conceptName) {
    if (!isKnownConceptName(context.conceptName)) {
      return { safe: false, reason: "hallucinated_concept" };
    }
  }

  // 3. Fabricated performance explanations check
  const percentageMatches = s.match(/\b\d+%/g);
  if (percentageMatches && context?.expectedPercentages) {
    for (const match of percentageMatches) {
      const numValue = parseInt(match, 10);
      if (!context.expectedPercentages.includes(numValue)) {
        return { safe: false, reason: "fabricated_stat" };
      }
    }
  }

  return { safe: true };
}

/**
 * Moderates any AI generated (or student-typed) text.
 * Returns true if the text is safe and accurate.
 * Returns false if it fails validation (profanity, sexual content,
 * self-harm, violence, contact-info solicitation, script tags, URLs,
 * hallucinated concept, or mismatching stats).
 */
export function moderateText(text: string, context?: ModerationContext): boolean {
  return moderateTextDetailed(text, context).safe;
}
