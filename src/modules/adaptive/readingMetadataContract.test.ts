// Mirrors the reading-metadata predicate enforced inside
// record_learning_attempt_v1 (supabase/production/*.sql) so a client-side
// change can't drift out of the RPC's contract unnoticed. That is exactly
// what happened once: STT moved from Sarvam to Groq, createReadingAttempt
// started stamping provider "groq", and the RPC — whose allowlist was still
// ('sarvam','manual') — rejected every measured reading attempt with
// "invalid reading metadata" (SQLSTATE 22023). It failed identically for
// letters, words and sentences; sentence metadata was never the problem.
//
// These assertions are the SQL's rules transcribed, not a second production
// validator: the database remains the enforcement point.

import { describe, expect, it } from "vitest";
import { createReadingAttempt } from "./attempts";
import { getReadingItems } from "@/modules/reading";
import type { ReadingItem } from "@/modules/reading";
import type { ReadingSkillId } from "./types";

const READING_ACTIVITY_TYPES = [
  "reading_pronunciation",
  "listen_and_repeat",
  "speak_symbol",
  "choose_symbol",
  "choose_sound",
  "blend_word",
  "speak_word",
  "word_choice",
  "simple_sentence_reading",
];

/** The provider values record_learning_attempt_v1 accepts. "groq" is the
 *  current STT provider; "sarvam" stays accepted so attempts recorded before
 *  the migration remain valid rows. */
const ACCEPTED_PROVIDERS = ["groq", "sarvam", "manual"];

const LEVEL_FOR_ACTIVITY: Record<string, string> = {
  speak_symbol: "symbol_recognition",
  choose_symbol: "symbol_recognition",
  listen_and_repeat: "letter_sound",
  choose_sound: "letter_sound",
  blend_word: "simple_blending",
  speak_word: "word_recognition",
  word_choice: "word_recognition",
  simple_sentence_reading: "early_fluency",
};

/** What actually goes over the wire as `p_metadata_json`, before Postgres
 *  sees it. Deliberately loose: the point is to assert on the JSON the RPC
 *  receives, including shapes TypeScript would refuse to construct. */
type WireDraft = {
  activityType: string;
  outcome: string;
  success: boolean | null;
  metadata: Record<string, unknown>;
};

const wire = (draft: ReturnType<typeof createReadingAttempt>): WireDraft =>
  draft as unknown as WireDraft;

/** `invalid reading metadata` — the base predicate every reading activity
 *  type must satisfy, whatever its outcome. */
function passesReadingMetadata(draft: WireDraft): boolean {
  const m = draft.metadata;
  return (
    m.kind === "reading" &&
    typeof m.expectedText === "string" &&
    m.expectedText.length > 0 &&
    typeof m.provider === "string" &&
    ACCEPTED_PROVIDERS.includes(m.provider) &&
    "transcript" in m &&
    (typeof m.transcript === "string" || m.transcript === null) &&
    ["match", "close", "no_match", "unmeasured"].includes(m.matchType as string)
  );
}

/** `reading outcome mismatch` — measured attempts only. */
function passesOutcomeRule(draft: WireDraft): boolean {
  if (draft.outcome === "unmeasured" || draft.outcome === "technical_failure") return true;
  const m = draft.metadata;
  return (
    typeof m.transcript === "string" &&
    ["match", "close", "no_match"].includes(m.matchType as string) &&
    draft.success === ["match", "close"].includes(m.matchType as string)
  );
}

/** `invalid Chapter 3 reading metadata` — the stage-specific types. */
function passesChapter3Rule(draft: WireDraft): boolean {
  const expected = LEVEL_FOR_ACTIVITY[draft.activityType];
  if (expected === undefined) return true;
  const m = draft.metadata;
  return (
    typeof m.activityId === "string" && m.activityId.length > 0 && m.learningLevel === expected
  );
}

function accepted(draft: WireDraft): boolean {
  return (
    READING_ACTIVITY_TYPES.includes(draft.activityType) &&
    passesReadingMetadata(draft) &&
    passesOutcomeRule(draft) &&
    passesChapter3Rule(draft)
  );
}

const items = getReadingItems();
const item = (id: string): ReadingItem => {
  const found = items.find((i) => i.id === id);
  if (!found) throw new Error(`missing fixture item ${id}`);
  return found;
};

function attempt(
  source: ReadingItem,
  over: Partial<Parameters<typeof createReadingAttempt>[0]> = {},
) {
  const now = new Date().toISOString();
  return createReadingAttempt({
    skillId: source.skillId as ReadingSkillId,
    activityType: source.activityType as never,
    activityId: source.id,
    learningLevel: source.level as never,
    expectedText: source.spokenText ?? source.label,
    transcript: source.spokenText ?? source.label,
    matchType: "match",
    attemptNumber: 1,
    startedAt: now,
    completedAt: now,
    responseTimeMs: 1200,
    ...over,
  });
}

describe("reading attempt metadata satisfies the RPC contract", () => {
  it("accepts a measured letter attempt", () => {
    expect(accepted(wire(attempt(item("letter-a"))))).toBe(true);
  });

  it("accepts a measured word attempt", () => {
    expect(accepted(wire(attempt(item("word-cat"))))).toBe(true);
  });

  it("accepts a measured sentence attempt", () => {
    const draft = wire(attempt(item("sentence-a-pig-is-big")));
    expect(draft.activityType).toBe("simple_sentence_reading");
    expect(draft.metadata.learningLevel).toBe("early_fluency");
    expect(accepted(draft)).toBe(true);
  });

  it("stamps an accepted provider on every stage", () => {
    for (const source of items) {
      expect(ACCEPTED_PROVIDERS).toContain(attempt(source).metadata.provider);
    }
  });

  it("accepts every stage in the registry, not just the ones with clips", () => {
    const rejected = items.filter((source) => !accepted(wire(attempt(source)))).map((s) => s.id);
    expect(rejected).toEqual([]);
  });

  it("keeps a technical failure neutral and still valid", () => {
    const draft = wire(
      attempt(item("sentence-a-pig-is-big"), {
        transcript: null,
        matchType: "no_match",
        technicalFailureReason: "transcription",
      }),
    );
    expect(draft.outcome).toBe("technical_failure");
    expect(draft.success).toBeNull();
    expect(accepted(draft)).toBe(true);
  });

  it("keeps the manual fallback valid and unmeasured", () => {
    const draft = wire(
      attempt(item("sentence-a-pig-is-big"), {
        transcript: null,
        matchType: "unmeasured",
        provider: "manual",
      }),
    );
    expect(draft.outcome).toBe("unmeasured");
    expect(draft.metadata.provider).toBe("manual");
    expect(accepted(draft)).toBe(true);
  });

  it("still accepts a legacy sarvam-provider attempt", () => {
    expect(accepted(wire(attempt(item("letter-a"), { provider: "sarvam" })))).toBe(true);
  });

  it("rejects malformed reading metadata rather than waving it through", () => {
    const draft = wire(attempt(item("sentence-a-pig-is-big")));
    const withMetadata = (over: Record<string, unknown>): WireDraft => ({
      ...draft,
      metadata: { ...draft.metadata, ...over },
    });
    // The pre-patch failure mode: an unrecognised provider is still rejected.
    expect(accepted(withMetadata({ provider: "nonsense" }))).toBe(false);
    expect(accepted(withMetadata({ expectedText: "" }))).toBe(false);
    expect(accepted(withMetadata({ kind: "writing" }))).toBe(false);
    expect(accepted(withMetadata({ learningLevel: "word_recognition" }))).toBe(false);
    expect(accepted(withMetadata({ matchType: "sort-of" }))).toBe(false);
    expect(accepted(withMetadata({ transcript: 42 }))).toBe(false);
  });
});
