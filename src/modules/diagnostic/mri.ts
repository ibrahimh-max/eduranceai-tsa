// Learning MRI Engine — deterministic transform from a DiagnosticEvaluation
// into a fully structured LearningMRI object.
//
// This module is UI-free, AI-free, network-free. It generates NO natural
// language. It produces the canonical structured input that every future
// downstream module (Report Card, Learning Plan, Teaching Engine, Parent
// Dashboard, Weekly Reports, AI Summary) will consume.

import type { BloomLevel, Difficulty, DiagnosticSubjectId, DiagnosticTier } from "./bank";
import { DIAGNOSTIC_TIERS } from "./bank";
import type {
  ConceptEvaluation,
  DiagnosticEvaluation,
  EvaluationConfig,
  MisconceptionCount,
  PerformanceLevel,

  TierEvaluation,
} from "./evaluation";
import { getDownstreamInfo, getPrerequisites, hasPrerequisiteMap } from "./prerequisiteMap";
import { getChapterPrerequisites, hasChapterPrerequisiteMap } from "./chapterPrerequisiteMap";
import { getChapterRoster } from "./chapterRoster";

// ---------- version ----------
export const LEARNING_MRI_VERSION = "1.0.0";
export const DIAGNOSTIC_VERSION = "1.0.0";

// ---------- configuration ----------
export interface MRIConfig {
  /** Concepts with accuracy at or above this are "strong". */
  strongConceptThreshold: number;
  /** Concepts with accuracy strictly below this are "weak". */
  weakConceptThreshold: number;
  /** Subject readiness thresholds. */
  readyPercentage: number; // >= → Ready
  reinforcementPercentage: number; // >= → Needs Reinforcement, else Needs Foundation
  /** Tier 1 percentage below which the subject is flagged as a foundational gap. */
  foundationalGapTierOnePct: number;
  /** Max number of items to keep in the priority list. */
  maxPriorityConcepts: number;
  /** Minimum attempts before a concept can enter strengths / weaknesses. */
  minAttemptsForConceptSignal: number;
  /** Tier weight for priority sorting (Tier 1 highest priority). */
  tierPriorityWeight: Record<DiagnosticTier, number>;
}

export const DEFAULT_MRI_CONFIG: MRIConfig = {
  strongConceptThreshold: 80,
  weakConceptThreshold: 60,
  readyPercentage: 80,
  reinforcementPercentage: 60,
  foundationalGapTierOnePct: 60,
  maxPriorityConcepts: 10,
  minAttemptsForConceptSignal: 1,
  tierPriorityWeight: { 1: 3, 2: 2, 3: 1 },
};

// ---------- output shape ----------
export type SubjectReadiness = "ready" | "needs_reinforcement" | "needs_foundation";

export interface StudentSummary {
  student_id: string | null;
  board?: string;
  grade?: number;
  status: DiagnosticEvaluation["status"];
  totalQuestions: number;
  answeredQuestions: number;
  unansweredQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
}

export interface OverallPerformance {
  overallScore: number;
  accuracy: number;
  level: PerformanceLevel;
  completionTimeSec: number;
  startedAt: number | null;
  completedAt: number | null;
}

export interface SubjectAnalysis {
  subject: DiagnosticSubjectId;
  percentage: number;
  accuracy: number;
  level: PerformanceLevel;
  attempted: number;
  correct: number;
  incorrect: number;
  skipped: number;
  total: number;
  strongConcepts: string[];
  weakConcepts: string[];
}

export interface TierReadinessAnalysis extends TierEvaluation {
  readiness: SubjectReadiness;
}

export interface SubjectTierAnalysis {
  subject: DiagnosticSubjectId;
  tiers: TierReadinessAnalysis[];
}

export interface ConceptAnalysisEntry {
  concept: string;
  subject: DiagnosticSubjectId;
  attempted: number;
  correct: number;
  incorrect: number;
  accuracy: number;
  difficulty: Difficulty | null;
  bloom_level: BloomLevel | null;
  tier: DiagnosticTier | null;
  /** Most frequent resolved misconception tag among this concept's wrong
   *  answers, or null when none was tagged. */
  topMisconception: string | null;
}

/** Chapter-level rollup for the report's chapter-wise breakdown section —
 *  a pure display-layer aggregate. Computed straight from
 *  `DiagnosticEvaluation.chapters` (itself grouped from the per-answer
 *  chapter tag on each served question), never derived from
 *  `concept_analysis` — a concept can span multiple chapters, so chapter
 *  accuracy has to come from the raw per-answer log, not a concept rollup.
 *  Empty whenever the served questions carry no chapter data yet (any
 *  board/grade besides TS SSC Grade 10 today) — report.tsx omits the whole
 *  section in that case instead of rendering it empty. */
export interface ChapterAnalysisEntry {
  chapter: string;
  subject: DiagnosticSubjectId;
  attempted: number;
  correct: number;
  incorrect: number;
  accuracy: number;
}

/**
 * Layer 3 — "Root cause": a weak chapter whose chapter-level prerequisite
 * is itself weak (or, when the prerequisite was never tested at all —
 * possible since 16 of the 56 SSC Grade 10 chapters have zero authored
 * questions — an inferred 0.6-confidence gap). `confirmed: false` is the
 * "likely" case report.tsx must label as such rather than stating it
 * outright, exactly mirroring the `InferredGap` 0.6-confidence contract
 * below, just one level up (chapter instead of concept).
 */
export interface ChapterRootCause {
  chapter: string;
  subject: DiagnosticSubjectId;
  chapterAccuracy: number;
  rootCauseChapter: string;
  /** The prerequisite's measured accuracy, or null when it was never
   *  tested (the inferred/"likely" case — `rootCauseAccuracy` has nothing
   *  to report because there is no measurement, only the 0.6-confidence
   *  inference). */
  rootCauseAccuracy: number | null;
  /** true = prerequisite was tested and also confirmed weak (a measured
   *  signal); false = prerequisite was never tested at all, so this is an
   *  inference at fixed 0.6 confidence — report.tsx must render this as
   *  "likely", never as a flat statement of fact. */
  confirmed: boolean;
}

/**
 * Layer 6 — "Predicted risk": reads the same chapter prerequisite map
 * forwards. For a chapter the student hasn't been tested on yet, if a
 * chapter it depends on is *already confirmed weak* (measured, not
 * inferred — you can't predict forward from a guess), it's worth
 * revising before the class reaches it. `sequencePosition` is this
 * chapter's index in the subject's canonical syllabus order (lower =
 * sooner), used to rank and cap the list at 3.
 */
export interface ChapterPredictedRisk {
  chapter: string;
  subject: DiagnosticSubjectId;
  weakPrerequisiteChapter: string;
  weakPrerequisiteAccuracy: number;
  sequencePosition: number;
}

/** Layer 6's companion disclaimer — "This test covered N of M chapters."
 *  Only populated for board/grades with a known chapter roster (TS SSC
 *  Grade 10 today); [] otherwise so report.tsx can omit the line rather
 *  than show a misleading "0 of 0". */
export interface ChapterCoverageEntry {
  subject: DiagnosticSubjectId;
  tested: number;
  total: number;
}

export interface PriorityConcept {
  concept: string;
  subject: DiagnosticSubjectId;
  accuracy: number;
  incorrect: number;
  attempted: number;
  tier: DiagnosticTier | null;
  priorityScore: number;
  rank: number;
  topMisconception: string | null;
  /** How many other mapped concepts list this one as a direct
   *  prerequisite. `null` when no prerequisite map exists for this
   *  concept's subject (e.g. Physical Science, Biological Science, Social
   *  Studies today) — distinct from a real, mapped concept that simply
   *  unlocks nothing. */
  downstreamUnlockCount: number | null;
}

/**
 * A prerequisite the student was never actually tested on, but which the
 * dependency map implies is weak because a concept built on top of it
 * failed. EDURANCE.md Section 4.5 Step 3 — "Infer weak with 60%
 * confidence." Only computed for subjects with a real prerequisite map;
 * this is what lets the report say a Grade 10 algebra problem actually
 * starts at fractions even though fractions wasn't on the test.
 */
export interface InferredGap {
  concept: string;
  subject: DiagnosticSubjectId;
  /** Bayesian-prior confidence, not a measured accuracy — always 0.6 today. */
  confidence: number;
  /** The tested weak concept(s) whose prerequisite chain implied this gap. */
  impliedBy: string[];
}

export interface StrengthsBreakdown {
  concepts: ConceptAnalysisEntry[];
  subjects: DiagnosticSubjectId[];
  tiers: Array<{ subject: DiagnosticSubjectId; tier: DiagnosticTier; percentage: number }>;
}

export interface WeaknessesBreakdown {
  concepts: ConceptAnalysisEntry[];
  subjects: DiagnosticSubjectId[];
  foundationalGaps: Array<{ subject: DiagnosticSubjectId; tier: DiagnosticTier; percentage: number }>;
}

export interface SubjectReadinessEntry {
  subject: DiagnosticSubjectId;
  readiness: SubjectReadiness;
  percentage: number;
  level: PerformanceLevel;
}

export interface MRIMetadata {
  generatedAt: number;
  diagnosticVersion: string;
  mriVersion: string;
  questionCount: number;
  completionTimeSec: number;
  board?: string;
  grade?: number;
  student_id: string | null;
  session_id: string | null;
  config: MRIConfig;
  evaluationConfig: EvaluationConfig;
}

/** One concept's before/after from a Weekly Pulse Check retest (EDURANCE.md
 *  Section 4.9). `before` comes from the prior MRI snapshot covering this
 *  concept; `after` is this pulse's fresh accuracy for it. */
export interface PulseConceptResult {
  concept: string;
  subject: DiagnosticSubjectId;
  before: number;
  after: number;
  delta: number;
  /** True once `after` crosses the mastery threshold — the roadmap marks
   *  this concept complete when this is true (see modules/pulse/merge.ts). */
  crossedMastery: boolean;
  /** True when the bank had no unserved alternative question for this
   *  concept, so the retest reused the same question the diagnostic did. */
  reusedQuestion: boolean;
}

/** Attached to a LearningMRI only when it was produced by merging a
 *  Weekly Pulse Check retest into a prior snapshot — `null` for an MRI
 *  generated straight from a diagnostic. Report.tsx renders "This week's
 *  progress" from this field alone; it does not recompute before/after. */
export interface PulseInfo {
  attemptedAt: number;
  concepts: PulseConceptResult[];
  /** Concept slug with the single largest positive delta, or null if none
   *  improved — only one concept ever gets the "strongest improvement"
   *  label, never a tie. */
  strongestImprovementConcept: string | null;
  strongestImprovementSubject: DiagnosticSubjectId | null;
  filledFromWeak: boolean;
  /** Plain-English weekly summary, already run through moderateOrFallback —
   *  report.tsx renders it as-is, no further moderation. */
  summarySentence: string;
}

export interface LearningMRI {
  student_summary: StudentSummary;
  overall_performance: OverallPerformance;
  subject_analysis: SubjectAnalysis[];
  tier_analysis: SubjectTierAnalysis[];
  concept_analysis: ConceptAnalysisEntry[];
  /** Display-layer chapter rollup — see ChapterAnalysisEntry. Empty when
   *  this board/grade has no chapter data. */
  chapter_analysis: ChapterAnalysisEntry[];
  /** Layer 3 — see ChapterRootCause. Empty when there's no chapter data,
   *  no chapter prerequisite map for this board/grade, or nothing weak
   *  enough (or inferable) to report. */
  chapter_root_causes: ChapterRootCause[];
  /** Layer 6 — see ChapterPredictedRisk. Capped at 3, ranked by syllabus
   *  position. Empty under the same conditions as chapter_root_causes. */
  chapter_predicted_risks: ChapterPredictedRisk[];
  /** "This test covered N of M chapters" — see ChapterCoverageEntry. */
  chapter_coverage: ChapterCoverageEntry[];
  priority_concepts: PriorityConcept[];
  strengths: StrengthsBreakdown;
  weaknesses: WeaknessesBreakdown;
  readiness: SubjectReadinessEntry[];
  misconceptions: MisconceptionCount[];
  inferred_gaps: InferredGap[];
  metadata: MRIMetadata;
  pulseInfo: PulseInfo | null;
}

// ---------- helpers ----------
function classifyReadiness(percentage: number, cfg: MRIConfig): SubjectReadiness {
  if (percentage >= cfg.readyPercentage) return "ready";
  if (percentage >= cfg.reinforcementPercentage) return "needs_reinforcement";
  return "needs_foundation";
}

function buildConceptTierMap(
  ev: DiagnosticEvaluation,
): Map<string, DiagnosticTier> {
  // Derive each concept's dominant tier by counting occurrences across the
  // answer log. Ties break toward the lowest tier (foundation-first).
  const counts = new Map<string, Record<DiagnosticTier, number>>();
  for (const a of ev.answers) {
    if (!a.concept) continue;
    const key = `${a.subject}::${a.concept}`;
    const row = counts.get(key) ?? ({ 1: 0, 2: 0, 3: 0 } as Record<DiagnosticTier, number>);
    row[a.tier] += 1;
    counts.set(key, row);
  }
  const out = new Map<string, DiagnosticTier>();
  counts.forEach((row, key) => {
    const tiers: DiagnosticTier[] = [1, 2, 3];
    let best: DiagnosticTier = 1;
    let bestN = -1;
    for (const t of tiers) {
      if (row[t] > bestN) {
        best = t;
        bestN = row[t];
      }
    }
    out.set(key, best);
  });
  return out;
}

/**
 * EDURANCE.md Section 4.5 Step 3 — for every weak concept, walk its
 * prerequisites (when a map exists for that subject) and flag any
 * prerequisite the diagnostic never actually tested as an inferred gap,
 * at a fixed 60% confidence. A prerequisite that WAS tested is a measured
 * signal already (in `concept_analysis`), not an inference, so it's
 * excluded here regardless of how it scored.
 */
function computeInferredGaps(
  weakConcepts: ConceptAnalysisEntry[],
  testedConcepts: ConceptAnalysisEntry[],
  board: string | undefined,
): InferredGap[] {
  const testedKeys = new Set(testedConcepts.map((c) => `${c.subject}::${c.concept}`));
  const gapsByKey = new Map<string, InferredGap>();

  for (const weak of weakConcepts) {
    if (!hasPrerequisiteMap(board, weak.subject)) continue;
    const prereqs = getPrerequisites(board, weak.subject, weak.concept);
    for (const pre of prereqs) {
      const key = `${weak.subject}::${pre}`;
      if (testedKeys.has(key)) continue;
      const existing = gapsByKey.get(key);
      if (existing) {
        if (!existing.impliedBy.includes(weak.concept)) existing.impliedBy.push(weak.concept);
      } else {
        gapsByKey.set(key, {
          concept: pre,
          subject: weak.subject,
          confidence: 0.6,
          impliedBy: [weak.concept],
        });
      }
    }
  }
  return Array.from(gapsByKey.values());
}

/**
 * Layer 3 — root cause. For each weak chapter (attempted &gt; 0, accuracy
 * below `weakConceptThreshold` — the same 60% bar used for a weak
 * concept), walk its chapter-level prerequisites and surface the first
 * one that either:
 *   - was also tested and is itself weak (a measured, "confirmed" signal), or
 *   - was never tested at all (an inferred 0.6-confidence gap — possible
 *     by construction, since 16 of 56 SSC Grade 10 chapters carry zero
 *     authored questions and can therefore never appear in
 *     `chapter_analysis` no matter what the student answers).
 * A prerequisite that WAS tested and scored fine is not a root cause — it
 * doesn't explain the weakness, so it's skipped just like
 * `computeInferredGaps` skips a tested-and-fine concept prerequisite.
 * Confirmed candidates are preferred over inferred ones, and among
 * confirmed candidates the lowest (worst) accuracy wins — both because a
 * measured weak prerequisite is a stronger claim than an inference, and
 * because report.tsx only shows a single root cause per weak chapter.
 */
function computeChapterRootCauses(
  chapter_analysis: ChapterAnalysisEntry[],
  board: string | undefined,
  grade: number | undefined,
  cfg: MRIConfig,
): ChapterRootCause[] {
  const testedByKey = new Map<string, ChapterAnalysisEntry>();
  for (const c of chapter_analysis) testedByKey.set(`${c.subject}::${c.chapter}`, c);

  const root_causes: ChapterRootCause[] = [];
  for (const c of chapter_analysis) {
    if (c.attempted === 0 || c.accuracy >= cfg.weakConceptThreshold) continue;
    if (!hasChapterPrerequisiteMap(board, grade, c.subject)) continue;
    const prereqs = getChapterPrerequisites(board, grade, c.subject, c.chapter);
    if (prereqs.length === 0) continue;

    let best: ChapterRootCause | null = null;
    for (const pre of prereqs) {
      const tested = testedByKey.get(`${c.subject}::${pre}`);
      if (tested) {
        if (tested.attempted === 0 || tested.accuracy >= cfg.weakConceptThreshold) continue;
        if (!best || !best.confirmed || tested.accuracy < (best.rootCauseAccuracy ?? 101)) {
          best = {
            chapter: c.chapter,
            subject: c.subject,
            chapterAccuracy: c.accuracy,
            rootCauseChapter: pre,
            rootCauseAccuracy: tested.accuracy,
            confirmed: true,
          };
        }
      } else if (!best) {
        best = {
          chapter: c.chapter,
          subject: c.subject,
          chapterAccuracy: c.accuracy,
          rootCauseChapter: pre,
          rootCauseAccuracy: null,
          confirmed: false,
        };
      }
    }
    if (best) root_causes.push(best);
  }
  return root_causes;
}

/**
 * Layer 6 — predicted risk. Reads the chapter prerequisite map forwards:
 * for every chapter in the subject's canonical roster that this
 * diagnostic never tested (no authored questions for it, or simply not
 * yet reached), check whether it depends on a chapter that IS confirmed
 * weak (tested and below threshold — deliberately NOT an inferred gap;
 * predicting forward from an unmeasured guess would be inference stacked
 * on inference). Ranked by `sequencePosition` — the chapter's index in
 * the syllabus roster — so the soonest-upcoming risk leads, then capped
 * at 3.
 */
function computeChapterPredictedRisks(
  chapter_analysis: ChapterAnalysisEntry[],
  board: string | undefined,
  grade: number | undefined,
  cfg: MRIConfig,
): ChapterPredictedRisk[] {
  const testedByKey = new Map<string, ChapterAnalysisEntry>();
  const testedSubjects = new Set<DiagnosticSubjectId>();
  for (const c of chapter_analysis) {
    testedByKey.set(`${c.subject}::${c.chapter}`, c);
    testedSubjects.add(c.subject);
  }

  const risks: ChapterPredictedRisk[] = [];
  for (const subject of testedSubjects) {
    const roster = getChapterRoster(board, grade, subject);
    if (!roster) continue;
    if (!hasChapterPrerequisiteMap(board, grade, subject)) continue;

    roster.forEach((chapterName, index) => {
      const key = `${subject}::${chapterName}`;
      if (testedByKey.has(key)) return; // already tested — not "coming up"
      const prereqs = getChapterPrerequisites(board, grade, subject, chapterName);
      for (const pre of prereqs) {
        const preTested = testedByKey.get(`${subject}::${pre}`);
        if (preTested && preTested.attempted > 0 && preTested.accuracy < cfg.weakConceptThreshold) {
          risks.push({
            chapter: chapterName,
            subject,
            weakPrerequisiteChapter: pre,
            weakPrerequisiteAccuracy: preTested.accuracy,
            sequencePosition: index,
          });
          break; // one risk entry is enough per upcoming chapter
        }
      }
    });
  }
  risks.sort((a, b) => a.sequencePosition - b.sequencePosition);
  return risks.slice(0, 3);
}

/** "This test covered N of M chapters" per subject — only for subjects
 *  with a known roster (TS SSC Grade 10 today). A subject the diagnostic
 *  never touched at all isn't included — there's nothing to disclaim. */
function computeChapterCoverage(
  chapter_analysis: ChapterAnalysisEntry[],
  board: string | undefined,
  grade: number | undefined,
): ChapterCoverageEntry[] {
  const testedBySubject = new Map<DiagnosticSubjectId, Set<string>>();
  for (const c of chapter_analysis) {
    const set = testedBySubject.get(c.subject) ?? new Set<string>();
    set.add(c.chapter);
    testedBySubject.set(c.subject, set);
  }

  const coverage: ChapterCoverageEntry[] = [];
  for (const [subject, tested] of testedBySubject) {
    const roster = getChapterRoster(board, grade, subject);
    if (!roster) continue;
    coverage.push({ subject, tested: tested.size, total: roster.length });
  }
  return coverage;
}

export interface DerivedFromConceptAnalysis {
  priority_concepts: PriorityConcept[];
  strengths: StrengthsBreakdown;
  weaknesses: WeaknessesBreakdown;
  inferred_gaps: InferredGap[];
  readiness: SubjectReadinessEntry[];
}

/**
 * Priority concepts, strengths, weaknesses, inferred gaps, and readiness —
 * everything in a LearningMRI derived purely from concept/subject/tier
 * analysis, with no dependency on the raw per-answer evaluation. Exported
 * so a partial retest (Weekly Pulse Check — see pulseMerge.ts) can
 * re-derive these fields after patching just the retested concepts,
 * instead of a parallel scorer.
 */
export function deriveFromConceptAnalysis(
  concept_analysis: ConceptAnalysisEntry[],
  subject_analysis: SubjectAnalysis[],
  tier_analysis: SubjectTierAnalysis[],
  board: string | undefined,
  cfg: MRIConfig,
): DerivedFromConceptAnalysis {
  // ---- priority concepts ----
  const priorityPool = concept_analysis.filter(
    (c) => c.attempted >= cfg.minAttemptsForConceptSignal && c.accuracy < cfg.strongConceptThreshold,
  );
  const scored = priorityPool.map((c) => {
    const tierWeight = c.tier ? cfg.tierPriorityWeight[c.tier] : 1;
    const mapped = hasPrerequisiteMap(board, c.subject);
    const downstreamUnlockCount = mapped
      ? getDownstreamInfo(board, c.subject, c.concept).count
      : null;

    let priorityScore: number;
    if (mapped) {
      // EDURANCE.md Section 4.5: priorityScore = (100 - accuracy) ×
      // tierWeight × downstreamUnlockCount. A leaf concept (0 direct
      // dependents) still needs a real score rather than the whole
      // formula zeroing out, so an empty unlock count acts as a neutral
      // ×1 instead of annihilating accuracy/tier signal entirely.
      priorityScore = (100 - c.accuracy) * tierWeight * Math.max(1, downstreamUnlockCount ?? 1);
    } else {
      // No prerequisite map for this subject yet (Physical Science,
      // Biological Science, Social Studies, or any Math concept outside
      // the current map) — fall back to the pre-existing proxy so
      // unmapped subjects behave exactly as before, not broken and not
      // zeroed out.
      priorityScore = (100 - c.accuracy) * 10 + tierWeight * 100 + c.incorrect;
    }
    return { concept: c, priorityScore, downstreamUnlockCount };
  });
  scored.sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
    if (a.concept.accuracy !== b.concept.accuracy) return a.concept.accuracy - b.concept.accuracy;
    return b.concept.incorrect - a.concept.incorrect;
  });
  const priority_concepts: PriorityConcept[] = scored
    .slice(0, cfg.maxPriorityConcepts)
    .map((entry, idx) => ({
      concept: entry.concept.concept,
      subject: entry.concept.subject,
      accuracy: entry.concept.accuracy,
      incorrect: entry.concept.incorrect,
      attempted: entry.concept.attempted,
      tier: entry.concept.tier,
      priorityScore: entry.priorityScore,
      rank: idx + 1,
      topMisconception: entry.concept.topMisconception,
      downstreamUnlockCount: entry.downstreamUnlockCount,
    }));

  // ---- strengths ----
  const strongConcepts = concept_analysis.filter(
    (c) =>
      c.attempted >= cfg.minAttemptsForConceptSignal &&
      c.accuracy >= cfg.strongConceptThreshold,
  );
  const strongSubjects = subject_analysis
    .filter((s) => s.percentage >= cfg.strongConceptThreshold && s.attempted > 0)
    .map((s) => s.subject);
  const strongTiers: StrengthsBreakdown["tiers"] = [];
  for (const s of tier_analysis) {
    for (const t of s.tiers) {
      if (t.attempted > 0 && t.percentage >= cfg.strongConceptThreshold) {
        strongTiers.push({ subject: s.subject, tier: t.tier, percentage: t.percentage });
      }
    }
  }
  const strengths: StrengthsBreakdown = {
    concepts: strongConcepts,
    subjects: strongSubjects,
    tiers: strongTiers,
  };

  // ---- weaknesses ----
  const weakConcepts = concept_analysis.filter(
    (c) =>
      c.attempted >= cfg.minAttemptsForConceptSignal &&
      c.accuracy < cfg.weakConceptThreshold,
  );
  const weakSubjects = subject_analysis
    .filter((s) => s.attempted > 0 && s.percentage < cfg.weakConceptThreshold)
    .map((s) => s.subject);
  const foundationalGaps: WeaknessesBreakdown["foundationalGaps"] = [];
  for (const s of tier_analysis) {
    const t1 = s.tiers.find((t) => t.tier === 1);
    if (t1 && t1.attempted > 0 && t1.percentage < cfg.foundationalGapTierOnePct) {
      foundationalGaps.push({ subject: s.subject, tier: 1, percentage: t1.percentage });
    }
  }
  const weaknesses: WeaknessesBreakdown = {
    concepts: weakConcepts,
    subjects: weakSubjects,
    foundationalGaps,
  };

  // ---- inferred gaps ----
  const inferred_gaps = computeInferredGaps(weakConcepts, concept_analysis, board);

  // ---- readiness ----
  const readiness: SubjectReadinessEntry[] = subject_analysis.map((s) => ({
    subject: s.subject,
    percentage: s.percentage,
    level: s.level,
    readiness: classifyReadiness(s.percentage, cfg),
  }));

  return { priority_concepts, strengths, weaknesses, inferred_gaps, readiness };
}

function conceptEntry(
  c: ConceptEvaluation,
  tierMap: Map<string, DiagnosticTier>,
): ConceptAnalysisEntry {
  return {
    concept: c.concept,
    subject: c.subject,
    attempted: c.attempted,
    correct: c.correct,
    incorrect: c.incorrect,
    accuracy: c.accuracy,
    difficulty: null,
    bloom_level: null,
    tier: tierMap.get(`${c.subject}::${c.concept}`) ?? null,
    topMisconception: c.topMisconception,
  };
}

// ---------- engine ----------
export interface GenerateMRIInput {
  evaluation: DiagnosticEvaluation;
  config?: Partial<MRIConfig>;
}

export function generateLearningMRI(input: GenerateMRIInput): LearningMRI {
  const cfg: MRIConfig = {
    ...DEFAULT_MRI_CONFIG,
    ...(input.config ?? {}),
    tierPriorityWeight: {
      ...DEFAULT_MRI_CONFIG.tierPriorityWeight,
      ...(input.config?.tierPriorityWeight ?? {}),
    },
  };
  const ev = input.evaluation;

  // ---- student summary ----
  const student_summary: StudentSummary = {
    student_id: ev.student.student_id,
    board: ev.student.board,
    grade: ev.student.grade,
    status: ev.status,
    totalQuestions: ev.totalQuestions,
    answeredQuestions: ev.answeredQuestions,
    unansweredQuestions: ev.unansweredQuestions,
    correctAnswers: ev.correctAnswers,
    incorrectAnswers: ev.incorrectAnswers,
  };

  // ---- overall performance ----
  const overall_performance: OverallPerformance = {
    overallScore: ev.overallScore,
    accuracy: ev.accuracy,
    level: classifyLevelFromEvaluation(ev),
    completionTimeSec: ev.completionTimeSec,
    startedAt: ev.startedAt,
    completedAt: ev.completedAt,
  };

  const tierMap = buildConceptTierMap(ev);

  // ---- concept analysis (sorted lowest accuracy first) ----
  const concept_analysis: ConceptAnalysisEntry[] = ev.concepts
    .map((c) => conceptEntry(c, tierMap))
    .sort((a, b) => {
      if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
      if (b.incorrect !== a.incorrect) return b.incorrect - a.incorrect;
      return a.concept.localeCompare(b.concept);
    });

  // ---- chapter analysis (display layer only — see ChapterAnalysisEntry) ----
  const chapter_analysis: ChapterAnalysisEntry[] = ev.chapters
    .map((c) => ({
      chapter: c.chapter,
      subject: c.subject,
      attempted: c.attempted,
      correct: c.correct,
      incorrect: c.incorrect,
      accuracy: c.accuracy,
    }))
    .sort((a, b) => a.accuracy - b.accuracy || a.chapter.localeCompare(b.chapter));

  // ---- chapter root cause (Layer 3) / predicted risk (Layer 6) / coverage ----
  const chapter_root_causes = computeChapterRootCauses(chapter_analysis, ev.student.board, ev.student.grade, cfg);
  const chapter_predicted_risks = computeChapterPredictedRisks(
    chapter_analysis,
    ev.student.board,
    ev.student.grade,
    cfg,
  );
  const chapter_coverage = computeChapterCoverage(chapter_analysis, ev.student.board, ev.student.grade);

  // Group concepts by subject for strong / weak partitioning.
  const conceptsBySubject = new Map<DiagnosticSubjectId, ConceptAnalysisEntry[]>();
  for (const c of concept_analysis) {
    const arr = conceptsBySubject.get(c.subject) ?? [];
    arr.push(c);
    conceptsBySubject.set(c.subject, arr);
  }

  // ---- subject analysis ----
  const subject_analysis: SubjectAnalysis[] = ev.subjects.map((s) => {
    const subjectConcepts = conceptsBySubject.get(s.subject) ?? [];
    const strong = subjectConcepts
      .filter(
        (c) =>
          c.attempted >= cfg.minAttemptsForConceptSignal &&
          c.accuracy >= cfg.strongConceptThreshold,
      )
      .map((c) => c.concept);
    const weak = subjectConcepts
      .filter(
        (c) =>
          c.attempted >= cfg.minAttemptsForConceptSignal &&
          c.accuracy < cfg.weakConceptThreshold,
      )
      .map((c) => c.concept);
    return {
      subject: s.subject,
      percentage: s.percentage,
      accuracy: s.accuracy,
      level: s.level,
      attempted: s.attempted,
      correct: s.correct,
      incorrect: s.incorrect,
      skipped: s.skipped,
      total: s.total,
      strongConcepts: strong,
      weakConcepts: weak,
    };
  });

  // ---- tier analysis ----
  const tier_analysis: SubjectTierAnalysis[] = ev.subjects.map((s) => {
    // Ensure Tier 1/2/3 order regardless of source order.
    const byTier = new Map<DiagnosticTier, TierEvaluation>();
    for (const t of s.tiers) byTier.set(t.tier, t);
    const tiers: TierReadinessAnalysis[] = DIAGNOSTIC_TIERS.map((tier) => {
      const t: TierEvaluation =
        byTier.get(tier) ??
        {
          tier,
          attempted: 0,
          correct: 0,
          incorrect: 0,
          skipped: 0,
          total: 0,
          accuracy: 0,
          percentage: 0,
          level: "insufficient_data",
        };
      return { ...t, readiness: classifyReadiness(t.percentage, cfg) };
    });
    return { subject: s.subject, tiers };
  });

  // ---- priority concepts, strengths, weaknesses, inferred gaps, readiness ----
  // Everything below is derived purely from concept_analysis/subject_analysis/
  // tier_analysis — factored out so a partial retest (Weekly Pulse Check)
  // can re-derive the same fields after patching just the retested
  // concepts, without a parallel scorer. See pulseMerge.ts.
  const { priority_concepts, strengths, weaknesses, inferred_gaps, readiness } =
    deriveFromConceptAnalysis(concept_analysis, subject_analysis, tier_analysis, ev.student.board, cfg);

  // ---- metadata ----
  const metadata: MRIMetadata = {
    generatedAt: Date.now(),
    diagnosticVersion: DIAGNOSTIC_VERSION,
    mriVersion: LEARNING_MRI_VERSION,
    questionCount: ev.totalQuestions,
    completionTimeSec: ev.completionTimeSec,
    board: ev.student.board,
    grade: ev.student.grade,
    student_id: ev.student.student_id,
    session_id: ev.session_id,
    config: cfg,
    evaluationConfig: ev.config,
  };

  return {
    student_summary,
    overall_performance,
    subject_analysis,
    tier_analysis,
    concept_analysis,
    chapter_analysis,
    chapter_root_causes,
    chapter_predicted_risks,
    chapter_coverage,
    priority_concepts,
    strengths,
    weaknesses,
    readiness,
    misconceptions: ev.misconceptions,
    inferred_gaps,
    metadata,
    pulseInfo: null,
  };
}

function classifyLevelFromEvaluation(ev: DiagnosticEvaluation): PerformanceLevel {
  const cfg = ev.config;
  if (ev.answeredQuestions < cfg.minAttemptedForLevel) return "insufficient_data";
  if (ev.overallScore >= cfg.thresholds.mastered) return "mastered";
  if (ev.overallScore >= cfg.thresholds.developing) return "developing";
  return "needs_attention";
}

/** Safe empty MRI for callers that need a valid object before evaluation exists. */
export function emptyLearningMRI(config: MRIConfig = DEFAULT_MRI_CONFIG): LearningMRI {
  return {
    student_summary: {
      student_id: null,
      status: "not_run",
      totalQuestions: 0,
      answeredQuestions: 0,
      unansweredQuestions: 0,
      correctAnswers: 0,
      incorrectAnswers: 0,
    },
    overall_performance: {
      overallScore: 0,
      accuracy: 0,
      level: "insufficient_data",
      completionTimeSec: 0,
      startedAt: null,
      completedAt: null,
    },
    subject_analysis: [],
    tier_analysis: [],
    concept_analysis: [],
    chapter_analysis: [],
    chapter_root_causes: [],
    chapter_predicted_risks: [],
    chapter_coverage: [],
    priority_concepts: [],
    strengths: { concepts: [], subjects: [], tiers: [] },
    weaknesses: { concepts: [], subjects: [], foundationalGaps: [] },
    readiness: [],
    misconceptions: [],
    inferred_gaps: [],
    pulseInfo: null,
    metadata: {
      generatedAt: Date.now(),
      diagnosticVersion: DIAGNOSTIC_VERSION,
      mriVersion: LEARNING_MRI_VERSION,
      questionCount: 0,
      completionTimeSec: 0,
      student_id: null,
      session_id: null,
      config,
      evaluationConfig: {
        thresholds: { mastered: 80, developing: 60 },
        caseSensitive: false,
        trimAnswers: true,
        minAttemptedForLevel: 1,
      },
    },
  };
}
