// Reports module — generate the "Learning MRI" from a diagnostic run.
// Pure data transformation: input = stored diagnostic answers, output = a
// fully-materialized report the UI can render without further computation.

import { concepts as ALL_CONCEPTS, getConcept, getLecturesForConcept } from "@/modules/content";
import type { BloomLevel, Concept, Lecture } from "@/modules/content";
import type { DiagnosticAnswer } from "@/modules/diagnostic";

export type MasteryBand = "strong" | "improving" | "weak";

export interface ConceptStat {
  conceptId: string;
  conceptName: string;
  attempts: number;
  correct: number;
  incorrect: number;
  accuracy: number; // 0..1
  avgTimeSec: number;
  confidence: number; // 0..1
  dominantBloom: BloomLevel;
  band: MasteryBand;
  status: string; // "Strong" | "Needs Practice" | "Priority Learning"
}

export interface BloomStat {
  level: BloomLevel;
  label: string;
  accuracy: number; // 0..1
  attempts: number;
  explanation: string;
}

export interface PrescriptionItem {
  priority: number;
  conceptId: string;
  conceptName: string;
  estimatedMinutes: number;
  recommendedLectureTitle?: string;
  recommendedLectureId?: string;
  reason: string;
}

export interface RoadmapStep {
  order: number;
  conceptId: string;
  conceptName: string;
  band: MasteryBand;
}

export interface LearningReport {
  generatedAt: number;
  totalQuestions: number;
  overallAccuracy: number; // 0..1
  overallScore: number; // 0..100 (weighted)
  diagnosticCompletion: number; // 0..1 for MVP == 1 when finished
  avgTimePerQuestionSec: number;
  conceptsMastered: number;
  conceptsNeedingImprovement: number;
  strong: ConceptStat[];
  improving: ConceptStat[];
  weak: ConceptStat[];
  bloom: BloomStat[];
  prescription: PrescriptionItem[];
  roadmap: RoadmapStep[];
  motivation: {
    headline: string;
    detail: string;
  };
}

const BLOOM_LABEL: Record<BloomLevel, string> = {
  remember: "Remember",
  understand: "Understand",
  apply: "Apply",
  analyze: "Analyze",
  evaluate: "Evaluate",
  create: "Create",
};

const BLOOM_EXPLANATION_HIGH: Record<BloomLevel, string> = {
  remember: "You recall concepts very well.",
  understand: "You understand most ideas clearly.",
  apply: "You apply ideas to solve real problems.",
  analyze: "You break problems apart with confidence.",
  evaluate: "You judge ideas with strong reasoning.",
  create: "You produce original ideas fluently.",
};

const BLOOM_EXPLANATION_MID: Record<BloomLevel, string> = {
  remember: "You recall most facts but a few slip.",
  understand: "You mostly understand — a nudge will help.",
  apply: "You can apply ideas with a little practice.",
  analyze: "You analyse simple problems well.",
  evaluate: "You form opinions but need more evidence.",
  create: "You are starting to make new connections.",
};

const BLOOM_EXPLANATION_LOW: Record<BloomLevel, string> = {
  remember: "Recall needs a refresh — we'll revisit basics.",
  understand: "Some ideas feel foggy — more examples ahead.",
  apply: "You need more practice solving real-world problems.",
  analyze: "Breaking problems apart will get easier with practice.",
  evaluate: "We'll build evaluation skills with guided prompts.",
  create: "Creation grows once the basics feel solid.",
};

function toBand(accuracy: number, attempts: number): MasteryBand {
  if (attempts === 0) return "weak";
  if (accuracy >= 0.8) return "strong";
  if (accuracy >= 0.5) return "improving";
  return "weak";
}

function bandStatus(band: MasteryBand): string {
  if (band === "strong") return "Strong";
  if (band === "improving") return "Needs Practice";
  return "Priority Learning";
}

function dominant<T extends string>(counts: Record<T, number>, fallback: T): T {
  let best: T = fallback;
  let bestN = -1;
  (Object.keys(counts) as T[]).forEach((k) => {
    if (counts[k] > bestN) {
      best = k;
      bestN = counts[k];
    }
  });
  return best;
}

function computeConceptStats(answers: DiagnosticAnswer[]): ConceptStat[] {
  const byConcept = new Map<string, DiagnosticAnswer[]>();
  for (const a of answers) {
    if (!byConcept.has(a.conceptId)) byConcept.set(a.conceptId, []);
    byConcept.get(a.conceptId)!.push(a);
  }
  const stats: ConceptStat[] = [];
  byConcept.forEach((list, conceptId) => {
    // FIXME: mock catalog namespace mismatch — conceptId comes from
    // DiagnosticAnswer, a real question-bank slug, but getConcept()
    // resolves against @/modules/content's mock catalog, a disjoint ID
    // space — this always falls back to the raw id (`?? conceptId` below).
    const concept = getConcept(conceptId);
    const attempts = list.length;
    const correct = list.filter((a) => a.correct).length;
    const incorrect = attempts - correct;
    const accuracy = attempts ? correct / attempts : 0;
    const avgTimeSec = attempts ? list.reduce((s, a) => s + a.timeTakenSec, 0) / attempts : 0;
    const confidence = attempts ? list.reduce((s, a) => s + a.confidence, 0) / attempts : 0;
    const bloomCounts: Record<BloomLevel, number> = {
      remember: 0,
      understand: 0,
      apply: 0,
      analyze: 0,
      evaluate: 0,
      create: 0,
    };
    list.forEach((a) => (bloomCounts[a.bloom] += 1));
    const band = toBand(accuracy, attempts);
    stats.push({
      conceptId,
      conceptName: concept?.name ?? conceptId,
      attempts,
      correct,
      incorrect,
      accuracy,
      avgTimeSec,
      confidence,
      dominantBloom: dominant(bloomCounts, "remember"),
      band,
      status: bandStatus(band),
    });
  });
  return stats.sort((a, b) => b.accuracy - a.accuracy);
}

function computeBloomStats(answers: DiagnosticAnswer[]): BloomStat[] {
  const levels: BloomLevel[] = ["remember", "understand", "apply"];
  return levels.map((level) => {
    const list = answers.filter((a) => a.bloom === level);
    const attempts = list.length;
    const correct = list.filter((a) => a.correct).length;
    const accuracy = attempts ? correct / attempts : 0;
    let explanation: string;
    if (attempts === 0) explanation = "Not yet assessed at this level.";
    else if (accuracy >= 0.8) explanation = BLOOM_EXPLANATION_HIGH[level];
    else if (accuracy >= 0.5) explanation = BLOOM_EXPLANATION_MID[level];
    else explanation = BLOOM_EXPLANATION_LOW[level];
    return {
      level,
      label: BLOOM_LABEL[level],
      accuracy,
      attempts,
      explanation,
    };
  });
}

function buildPrescription(weak: ConceptStat[], improving: ConceptStat[]): PrescriptionItem[] {
  const priorityPool = [...weak, ...improving].slice(0, 3);
  return priorityPool.map((stat, idx) => {
    // FIXME: mock catalog namespace mismatch — same as computeConceptStats
    // above; getConcept/getLecturesForConcept resolve against the mock
    // catalog, not the real bank slugs in `stat.conceptId`.
    const concept = getConcept(stat.conceptId);
    const lecture: Lecture | undefined = getLecturesForConcept(stat.conceptId)[0];
    const est = lecture?.durationMin ?? concept?.estimatedTeachingTimeMin ?? 15;
    return {
      priority: idx + 1,
      conceptId: stat.conceptId,
      conceptName: stat.conceptName,
      estimatedMinutes: est,
      recommendedLectureTitle: lecture?.title,
      recommendedLectureId: lecture?.id,
      reason:
        stat.band === "weak"
          ? "Foundational gap — start here for the biggest breakthrough."
          : "Refine this concept with focused practice.",
    };
  });
}

/**
 * Roadmap: topologically order the touched concepts using
 * `prerequisiteConceptIds`, so pre-requisites come first. Falls back to
 * difficulty when no dependencies exist.
 */
function buildRoadmap(stats: ConceptStat[]): RoadmapStep[] {
  const touched = new Map(stats.map((s) => [s.conceptId, s]));
  // FIXME: mock catalog namespace mismatch — `touched` is keyed by real
  // question-bank slugs; ALL_CONCEPTS is @/modules/content's mock catalog,
  // a disjoint ID space, so this filter matches ~nothing against live data
  // (this is the same class of bug that made downstreamCount always 0 in
  // roadmap/generator.ts before it was fixed to use prerequisiteMap.ts).
  const concepts: Concept[] = ALL_CONCEPTS.filter((c) => touched.has(c.id));

  const visited = new Set<string>();
  const ordered: Concept[] = [];
  const visit = (c: Concept) => {
    if (visited.has(c.id)) return;
    visited.add(c.id);
    for (const preId of c.prerequisiteConceptIds) {
      const pre = concepts.find((cc) => cc.id === preId);
      if (pre) visit(pre);
    }
    ordered.push(c);
  };

  [...concepts]
    .sort((a, b) => {
      const rank: Record<string, number> = { easy: 0, medium: 1, hard: 2 };
      return rank[a.difficulty] - rank[b.difficulty];
    })
    .forEach(visit);

  return ordered.map((c, i) => {
    const stat = touched.get(c.id)!;
    return {
      order: i + 1,
      conceptId: c.id,
      conceptName: c.name,
      band: stat.band,
    };
  });
}

function buildMotivation(
  mastered: number,
  needsImprovement: number,
  overallAccuracy: number,
): LearningReport["motivation"] {
  if (mastered === 0 && needsImprovement === 0) {
    return {
      headline: "Ready when you are!",
      detail: "Complete a diagnostic to see your Learning MRI.",
    };
  }
  if (overallAccuracy >= 0.8) {
    return {
      headline: "Outstanding work! 🌟",
      detail: `You already understand ${mastered} concept${
        mastered === 1 ? "" : "s"
      }. Let's stretch a little further together.`,
    };
  }
  if (mastered >= needsImprovement) {
    return {
      headline: "Great start! 💪",
      detail: `You already understand ${mastered} concept${
        mastered === 1 ? "" : "s"
      }. Let's master the remaining ${needsImprovement} together.`,
    };
  }
  return {
    headline: "This is where the fun begins ✨",
    detail: `We spotted ${needsImprovement} concept${
      needsImprovement === 1 ? "" : "s"
    } to unlock next. One step at a time.`,
  };
}

export function generateReport(answers: DiagnosticAnswer[]): LearningReport {
  const totalQuestions = answers.length;
  const correct = answers.filter((a) => a.correct).length;
  const overallAccuracy = totalQuestions ? correct / totalQuestions : 0;
  const totalTime = answers.reduce((s, a) => s + a.timeTakenSec, 0);
  const avgTimePerQuestionSec = totalQuestions ? totalTime / totalQuestions : 0;

  const conceptStats = computeConceptStats(answers);
  const strong = conceptStats.filter((c) => c.band === "strong");
  const improving = conceptStats.filter((c) => c.band === "improving");
  const weak = conceptStats.filter((c) => c.band === "weak");

  const conceptsMastered = strong.length;
  const conceptsNeedingImprovement = improving.length + weak.length;

  // Overall score: accuracy weighted mildly toward attempted coverage.
  const coverageWeight = Math.min(1, totalQuestions / 8);
  const overallScore = Math.round((overallAccuracy * 0.85 + coverageWeight * 0.15) * 100);

  return {
    generatedAt: Date.now(),
    totalQuestions,
    overallAccuracy,
    overallScore,
    diagnosticCompletion: totalQuestions > 0 ? 1 : 0,
    avgTimePerQuestionSec,
    conceptsMastered,
    conceptsNeedingImprovement,
    strong,
    improving,
    weak,
    bloom: computeBloomStats(answers),
    prescription: buildPrescription(weak, improving),
    roadmap: buildRoadmap(conceptStats),
    motivation: buildMotivation(conceptsMastered, conceptsNeedingImprovement, overallAccuracy),
  };
}
