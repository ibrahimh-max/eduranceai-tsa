import type {
  AdaptiveCandidate,
  CanonicalSkillId,
  MathSkillId,
  ReadingSkillId,
  WritingSkillId,
} from "./types.ts";

export function readingSkillIdForItem(item: {
  type: "letter" | "number" | "word";
  label: string;
}): ReadingSkillId {
  if (item.type === "letter") {
    return `reading.letter.uppercase.${item.label.toUpperCase()}`;
  }
  if (item.type === "number") {
    return `reading.number.${Number(item.label)}`;
  }
  return `reading.word.cvc.${item.label.toLowerCase()}`;
}

export function writingSkillIdForItem(item: {
  kind: "letter" | "number" | "word";
  label: string;
}): WritingSkillId {
  if (item.kind === "letter") {
    return `writing.letter.uppercase.${item.label.toUpperCase()}`;
  }
  if (item.kind === "word") return `writing.word.${item.label.toLowerCase()}`;
  return `writing.number.${Number(item.label)}`;
}

export function readingCandidates(
  items: ReadonlyArray<{
    id: string;
    skillId: ReadingSkillId;
    order: number;
    difficultyLevel: number;
    type?: string;
    prerequisiteSkillIds?: ReadingSkillId[];
    activityType?: Exclude<import("./types").ReadingActivityType, "reading_discrimination">;
  }>,
): AdaptiveCandidate[] {
  return items.map((item) => ({
    activityId: item.id,
    skillId: item.skillId,
    domain: "reading",
    activityType: item.activityType ?? "reading_pronunciation",
    order: item.order,
    difficulty: item.difficultyLevel,
    conceptId: canonicalConceptId(item.skillId),
    contentType: item.type ?? item.activityType ?? "reading_practice",
    sequenceIndex: item.order,
    prerequisiteIds: [...(item.prerequisiteSkillIds ?? [])],
    reviewEligible: true,
    remediationEligible: false,
    sessionCompatibility: ["SEQUENTIAL", "ADAPTIVE", "REVIEW", "PREREQUISITE", "MIXED"],
    kind: "practice",
  }));
}

export function writingCandidates(
  items: ReadonlyArray<{
    id: string;
    skillId: WritingSkillId;
    order: number;
    kind: "letter" | "number" | "word";
    activityType?: import("./types").WritingActivityType;
    difficultyLevel?: number;
    prerequisiteSkillIds?: WritingSkillId[];
  }>,
): AdaptiveCandidate[] {
  return items.map((item) => ({
    activityId: item.id,
    skillId: item.skillId,
    domain: "writing",
    activityType: item.activityType ?? "writing_trace",
    order: item.order,
    difficulty:
      item.difficultyLevel ?? (item.kind === "letter" ? 1 : item.kind === "number" ? 2 : 5),
    conceptId: canonicalConceptId(item.skillId),
    contentType: item.activityType ?? "writing_trace",
    sequenceIndex: item.order,
    prerequisiteIds: [...(item.prerequisiteSkillIds ?? [])],
    reviewEligible: true,
    remediationEligible: false,
    sessionCompatibility: ["SEQUENTIAL", "ADAPTIVE", "REVIEW", "PREREQUISITE", "MIXED"],
    kind: "practice",
  }));
}

export function mathSkillIdForItem(item: { value: number }): MathSkillId {
  return `math.number.${item.value}`;
}

export function mathCandidates(
  items: ReadonlyArray<{
    id: string;
    skillId: MathSkillId;
    order: number;
    difficultyLevel: number;
    kind: "recognize" | "count";
    responseMode: "spoken" | "tap";
    activityType: import("./types").MathActivityType;
  }>,
): AdaptiveCandidate[] {
  return items.map((item) => ({
    activityId: item.id,
    skillId: item.skillId,
    domain: "math",
    activityType: item.activityType,
    order: item.order,
    difficulty: item.difficultyLevel,
    conceptId: canonicalConceptId(item.skillId),
    contentType: item.kind === "count" ? "math_counting" : "math_recognition",
    sequenceIndex: item.order,
    prerequisiteIds: [],
    reviewEligible: true,
    remediationEligible: false,
    sessionCompatibility: ["SEQUENTIAL", "ADAPTIVE", "REVIEW", "PREREQUISITE", "MIXED"],
    kind: "practice",
  }));
}

export function canonicalSkillGroup(skillId: CanonicalSkillId): string {
  const parts = skillId.split(".");
  if (parts[0] === "reading" && parts[1] === "letter") return parts.slice(0, 3).join(".");
  if (parts[0] === "writing" && parts[1] === "letter") return parts.slice(0, 3).join(".");
  return parts.slice(0, 2).join(".");
}

/** Domain adapters own curriculum naming; graph algorithms remain domain-agnostic. */
export function canonicalConceptId(skillId: CanonicalSkillId): string {
  if (skillId.startsWith("reading.letter.uppercase.")) return "uppercase_letter_recognition";
  if (skillId.startsWith("reading.letter.lowercase.")) return "lowercase_letter_recognition";
  if (skillId.startsWith("reading.sound.")) return "letter_sound_knowledge";
  if (skillId.startsWith("reading.number.")) return "number_recognition";
  if (skillId.startsWith("reading.blend.")) return "simple_blending";
  if (skillId.startsWith("reading.word.")) return "simple_word_reading";
  if (skillId.startsWith("reading.fluency.")) return "early_reading_fluency";
  if (skillId.startsWith("writing.letter.uppercase.")) return "uppercase_letter_formation";
  if (skillId.startsWith("writing.letter.lowercase.")) return "lowercase_letter_formation";
  if (skillId.startsWith("writing.number.")) return "number_formation";
  if (skillId.startsWith("writing.word.")) return "simple_word_copying";
  if (skillId.startsWith("math.number.")) return "number_recognition_and_counting";
  return canonicalSkillGroup(skillId);
}
