// Personalized Learning Roadmap — deterministic transform from a
// LearningMRI object into a structured PersonalizedRoadmap.
//
// UI-free, AI-free, network-free. Produces the canonical input for the
// Roadmap screen. Designed so future modules (teaching, practice,
// weekly progress, parent reports, AI recommendations) can attach to
// this object without changing the shape.

import { concepts, getConcept } from "@/modules/content";
import { moderateText } from "@/modules/shared";
import type { DiagnosticSubjectId, DiagnosticTier } from "@/modules/diagnostic/bank";
import type {
  LearningMRI,
  SubjectReadiness,
} from "@/modules/diagnostic/mri";

// ---------- version ----------
export const ROADMAP_VERSION = "1.0.0";

// ---------- configuration ----------
export interface RoadmapConfig {
  /** Minutes allocated per concept for duration estimation. */
  minutesPerConcept: number;
  /** Max concepts per phase (0 = unlimited). */
  maxConceptsPerPhase: number;
}

export const DEFAULT_ROADMAP_CONFIG: RoadmapConfig = {
  minutesPerConcept: 20,
  maxConceptsPerPhase: 0,
};

// ---------- output shape ----------
export type PhaseId = "foundation" | "bridge" | "grade";
export type RoadmapStatus = SubjectReadiness;

export type ConceptSource = "priority" | "weak" | "foundational_gap";

export interface RoadmapConcept {
  concept: string;
  subject: DiagnosticSubjectId;
  subjectLabel: string;
  tier: DiagnosticTier;
  accuracy: number;
  attempted: number;
  incorrect: number;
  priorityRank: number | null;
  priorityScore: number | null;
  source: ConceptSource;
  downstreamCount?: number;
  unlockMessage?: string;
  // future-ready — attach without changing the shape.
  teachingModuleId?: string | null;
  practiceSessionId?: string | null;
}

export interface RoadmapSubjectGroup {
  subject: DiagnosticSubjectId;
  subjectLabel: string;
  conceptCount: number;
  concepts: RoadmapConcept[];
}

export interface RoadmapPhase {
  id: PhaseId;
  order: 1 | 2 | 3;
  tier: DiagnosticTier;
  title: string;
  objective: string;
  conceptCount: number;
  estimatedDurationMinutes: number;
  estimatedDurationLabel: string;
  subjects: RoadmapSubjectGroup[];
  concepts: RoadmapConcept[];
  // future-ready
  teachingModuleIds?: string[];
  practiceSessionIds?: string[];
  progress?: {
    completed: number;
    total: number;
    percentage: number;
  } | null;
}

export interface RoadmapSubjectSummary {
  subject: DiagnosticSubjectId;
  label: string;
  conceptCount: number;
}

export interface RoadmapSummary {
  totalConcepts: number;
  phaseCount: number;
  estimatedTotalMinutes: number;
  estimatedTotalDurationLabel: string;
  subjectsIncluded: RoadmapSubjectSummary[];
}

export interface RoadmapStudent {
  id: string | null;
  board?: string;
  grade?: number;
}

export interface PersonalizedRoadmap {
  version: string;
  status: RoadmapStatus;
  statusLabel: string;
  summary: RoadmapSummary;
  phases: RoadmapPhase[];
  student: RoadmapStudent;
  generatedAt: number;
  meta: {
    mriVersion: string;
    diagnosticVersion: string;
    source: "learning_mri";
    config: RoadmapConfig;
  };
  // future-ready — parent report / AI recommendations can attach here.
  weeklyProgress?: unknown;
  parentReport?: unknown;
  aiRecommendations?: unknown;
}

// ---------- constants ----------
const PHASE_META: Record<PhaseId, {
  order: 1 | 2 | 3;
  tier: DiagnosticTier;
  title: string;
  objective: string;
}> = {
  foundation: {
    order: 1,
    tier: 1,
    title: "Foundation Recovery",
    objective:
      "Rebuild the foundational concepts required before any grade-level learning. Focus on deepest gaps first.",
  },
  bridge: {
    order: 2,
    tier: 2,
    title: "Bridge Building",
    objective:
      "Strengthen intermediate concepts that connect foundational skills to the current grade level.",
  },
  grade: {
    order: 3,
    tier: 3,
    title: "Grade-Level Readiness",
    objective:
      "Reinforce current-grade concepts to complete grade-level readiness and lock in mastery.",
  },
};

const STATUS_LABELS: Record<RoadmapStatus, string> = {
  ready: "Ready",
  needs_reinforcement: "Needs Reinforcement",
  needs_foundation: "Needs Foundation",
};

// ---------- helpers ----------
function formatDuration(mins: number): string {
  if (mins <= 0) return "—";
  if (mins < 60) return `${mins} min`;
  const hours = mins / 60;
  if (hours < 10) {
    return Number.isInteger(hours)
      ? `${hours} hr${hours === 1 ? "" : "s"}`
      : `${hours.toFixed(1)} hrs`;
  }
  const weeks = Math.round(hours / 5); // ~5 study hours per week
  return `~${weeks} week${weeks === 1 ? "" : "s"}`;
}

function resolveSubjectLabel(
  subject: DiagnosticSubjectId,
  subjectNames?: Record<string, string>,
): string {
  return subjectNames?.[subject] ?? subject;
}

function firstFailingTier(mri: LearningMRI, subject: DiagnosticSubjectId): DiagnosticTier {
  const s = mri.tier_analysis.find((x) => x.subject === subject);
  if (!s) return 2;
  const attemptedTiers = s.tiers.filter((t) => t.attempted > 0);
  for (const t of attemptedTiers) {
    if (t.readiness !== "ready") return t.tier;
  }
  // No failing tier — assign to grade-level phase for reinforcement.
  return 3;
}

function aggregateStatus(mri: LearningMRI): RoadmapStatus {
  const readinesses = mri.readiness.map((r) => r.readiness);
  if (readinesses.some((r) => r === "needs_foundation")) return "needs_foundation";
  if (readinesses.some((r) => r === "needs_reinforcement")) return "needs_reinforcement";
  return readinesses.length ? "ready" : "ready";
}

let _cachedDependents: Map<string, Set<string>> | null = null;
function getDependencyGraph() {
  if (_cachedDependents) return _cachedDependents;
  const directDependents = new Map<string, string[]>();
  for (const c of concepts) {
    if (!directDependents.has(c.id)) directDependents.set(c.id, []);
    for (const pre of c.prerequisiteConceptIds) {
      if (!directDependents.has(pre)) directDependents.set(pre, []);
      directDependents.get(pre)!.push(c.id);
    }
  }

  const allDependents = new Map<string, Set<string>>();
  
  function getDependents(id: string): Set<string> {
    if (allDependents.has(id)) return allDependents.get(id)!;
    const deps = new Set<string>();
    // Need to avoid infinite loops if cycle exists
    allDependents.set(id, deps);
    for (const child of directDependents.get(id) || []) {
      deps.add(child);
      const childDeps = getDependents(child);
      for (const cd of childDeps) deps.add(cd);
    }
    return deps;
  }
  
  for (const c of concepts) {
    getDependents(c.id);
  }
  _cachedDependents = allDependents;
  return allDependents;
}

// ---------- engine ----------
export interface GenerateRoadmapInput {
  mri: LearningMRI;
  subjectNames?: Record<string, string>;
  config?: Partial<RoadmapConfig>;
}

export function generatePersonalizedRoadmap(
  input: GenerateRoadmapInput,
): PersonalizedRoadmap {
  const cfg: RoadmapConfig = { ...DEFAULT_ROADMAP_CONFIG, ...(input.config ?? {}) };
  const { mri, subjectNames } = input;

  // Build a deduplicated concept pool from priority + weaknesses.
  // Priority list takes precedence (has rank + score).
  type PoolEntry = RoadmapConcept & { orderKey: number };
  const pool = new Map<string, PoolEntry>();

  const foundationalGapKeys = new Set(
    mri.weaknesses.foundationalGaps.map((g) => g.subject),
  );

  const upsert = (
    key: string,
    entry: PoolEntry,
    replaceIfHigherPriority = false,
  ) => {
    const existing = pool.get(key);
    if (!existing) {
      pool.set(key, entry);
      return;
    }
    if (replaceIfHigherPriority && entry.priorityRank !== null) {
      // Priority entries override plain weakness entries.
      pool.set(key, { ...entry, orderKey: existing.orderKey });
    }
  };

  let orderCursor = 0;

  // 1) Priority concepts first (already ranked by MRI engine).
  for (const p of mri.priority_concepts) {
    const key = `${p.subject}::${p.concept}`;
    const tier: DiagnosticTier = p.tier ?? firstFailingTier(mri, p.subject);
    const source: ConceptSource =
      tier === 1 || foundationalGapKeys.has(p.subject)
        ? tier === 1
          ? "foundational_gap"
          : "priority"
        : "priority";
    pool.set(key, {
      concept: p.concept,
      subject: p.subject,
      subjectLabel: resolveSubjectLabel(p.subject, subjectNames),
      tier,
      accuracy: p.accuracy,
      attempted: p.attempted,
      incorrect: p.incorrect,
      priorityRank: p.rank,
      priorityScore: p.priorityScore,
      source,
      orderKey: orderCursor++,
    });
  }

  // 2) Remaining weak concepts (in low-accuracy order — MRI already sorts).
  for (const w of mri.weaknesses.concepts) {
    const key = `${w.subject}::${w.concept}`;
    if (pool.has(key)) continue;
    const tier: DiagnosticTier = w.tier ?? firstFailingTier(mri, w.subject);
    const source: ConceptSource =
      tier === 1 && foundationalGapKeys.has(w.subject) ? "foundational_gap" : "weak";
    pool.set(key, {
      concept: w.concept,
      subject: w.subject,
      subjectLabel: resolveSubjectLabel(w.subject, subjectNames),
      tier,
      accuracy: w.accuracy,
      attempted: w.attempted,
      incorrect: w.incorrect,
      priorityRank: null,
      priorityScore: null,
      source,
      orderKey: orderCursor++,
    });
  }

  const depGraph = getDependencyGraph();
  for (const entry of pool.values()) {
    const deps = depGraph.get(entry.concept) || new Set<string>();
    entry.downstreamCount = deps.size;
    if (deps.size >= 2) {
      const names = Array.from(deps)
        .map((id) => getConcept(id)?.name)
        .filter((n): n is string => Boolean(n));
      const displayNames = names.slice(0, 3);
      let namesString = "";
      if (displayNames.length === 1) namesString = displayNames[0];
      else if (displayNames.length === 2) namesString = `${displayNames[0]} and ${displayNames[1]}`;
      else namesString = `${displayNames.slice(0, -1).join(", ")} and ${displayNames[displayNames.length - 1]}`;
      
      const rawMessage = `Mastering this unlocks ${deps.size} future concept${deps.size > 1 ? "s" : ""} including ${namesString}.`;
      
      // Moderate the generated text
      const isSafe = moderateText(rawMessage, {
        expectedPercentages: [], // no percentages expected in this message
      });
      
      entry.unlockMessage = isSafe ? rawMessage : "Mastering this unlocks multiple future concepts.";
    }
  }

  const poolEntries = Array.from(pool.values());
  const inDegree = new Map<string, number>();
  const conceptToEntry = new Map<string, PoolEntry>();
  
  for (const e of poolEntries) {
    inDegree.set(e.concept, 0);
    conceptToEntry.set(e.concept, e);
  }
  
  for (const e of poolEntries) {
    const conceptObj = getConcept(e.concept);
    if (conceptObj) {
      for (const pre of conceptObj.prerequisiteConceptIds) {
        if (conceptToEntry.has(pre)) {
          inDegree.set(e.concept, inDegree.get(e.concept)! + 1);
        }
      }
    }
  }
  
  const sortedGlobal: PoolEntry[] = [];
  const available = poolEntries.filter((e) => inDegree.get(e.concept) === 0);
  
  while (available.length > 0) {
    available.sort((a, b) => {
      const diff = (b.downstreamCount || 0) - (a.downstreamCount || 0);
      if (Math.abs(diff) > 1) return diff;
      
      const ar = a.priorityRank ?? Number.POSITIVE_INFINITY;
      const br = b.priorityRank ?? Number.POSITIVE_INFINITY;
      if (ar !== br) return ar - br;
      
      if (a.tier !== b.tier) return a.tier - b.tier;
      
      return a.orderKey - b.orderKey;
    });
    
    const best = available.shift()!;
    sortedGlobal.push(best);
    
    for (const e of poolEntries) {
      const eObj = getConcept(e.concept);
      if (eObj && eObj.prerequisiteConceptIds.includes(best.concept)) {
        const current = inDegree.get(e.concept)! - 1;
        inDegree.set(e.concept, current);
        if (current === 0) {
          available.push(e);
        }
      }
    }
  }
  
  if (sortedGlobal.length < poolEntries.length) {
    const remaining = poolEntries.filter((e) => !sortedGlobal.includes(e));
    sortedGlobal.push(...remaining);
  }

  // Split into phases by tier, preserving the global sort order.
  const byTier: Record<DiagnosticTier, PoolEntry[]> = { 1: [], 2: [], 3: [] };
  for (const entry of sortedGlobal) {
    byTier[entry.tier].push(entry);
  }

  const buildPhase = (id: PhaseId, entries: PoolEntry[]): RoadmapPhase => {
    const meta = PHASE_META[id];
    const sorted = entries;
    const capped =
      cfg.maxConceptsPerPhase > 0 ? sorted.slice(0, cfg.maxConceptsPerPhase) : sorted;
    const concepts: RoadmapConcept[] = capped.map(({ orderKey: _o, ...rest }) => rest);

    // Group by subject, preserving concept order within group.
    const groups = new Map<DiagnosticSubjectId, RoadmapSubjectGroup>();
    for (const c of concepts) {
      const g = groups.get(c.subject);
      if (g) {
        g.concepts.push(c);
        g.conceptCount = g.concepts.length;
      } else {
        groups.set(c.subject, {
          subject: c.subject,
          subjectLabel: c.subjectLabel,
          concepts: [c],
          conceptCount: 1,
        });
      }
    }

    const mins = concepts.length * cfg.minutesPerConcept;
    return {
      id,
      order: meta.order,
      tier: meta.tier,
      title: meta.title,
      objective: meta.objective,
      conceptCount: concepts.length,
      estimatedDurationMinutes: mins,
      estimatedDurationLabel: formatDuration(mins),
      subjects: Array.from(groups.values()),
      concepts,
      teachingModuleIds: [],
      practiceSessionIds: [],
      progress: null,
    };
  };

  const phases: RoadmapPhase[] = [
    buildPhase("foundation", byTier[1]),
    buildPhase("bridge", byTier[2]),
    buildPhase("grade", byTier[3]),
  ];

  // Summary.
  const totalConcepts = phases.reduce((a, p) => a + p.conceptCount, 0);
  const totalMinutes = phases.reduce((a, p) => a + p.estimatedDurationMinutes, 0);

  const subjectAgg = new Map<DiagnosticSubjectId, RoadmapSubjectSummary>();
  for (const p of phases) {
    for (const g of p.subjects) {
      const existing = subjectAgg.get(g.subject);
      if (existing) {
        existing.conceptCount += g.conceptCount;
      } else {
        subjectAgg.set(g.subject, {
          subject: g.subject,
          label: g.subjectLabel,
          conceptCount: g.conceptCount,
        });
      }
    }
  }

  const status = aggregateStatus(mri);

  return {
    version: ROADMAP_VERSION,
    status,
    statusLabel: STATUS_LABELS[status],
    summary: {
      totalConcepts,
      phaseCount: phases.filter((p) => p.conceptCount > 0).length,
      estimatedTotalMinutes: totalMinutes,
      estimatedTotalDurationLabel: formatDuration(totalMinutes),
      subjectsIncluded: Array.from(subjectAgg.values()),
    },
    phases,
    student: {
      id: mri.student_summary.student_id,
      board: mri.student_summary.board,
      grade: mri.student_summary.grade,
    },
    generatedAt: Date.now(),
    meta: {
      mriVersion: mri.metadata.mriVersion,
      diagnosticVersion: mri.metadata.diagnosticVersion,
      source: "learning_mri",
      config: cfg,
    },
  };
}

/** Safe empty roadmap for callers needing a valid object before generation. */
export function emptyPersonalizedRoadmap(
  config: RoadmapConfig = DEFAULT_ROADMAP_CONFIG,
): PersonalizedRoadmap {
  const emptyPhase = (id: PhaseId): RoadmapPhase => {
    const meta = PHASE_META[id];
    return {
      id,
      order: meta.order,
      tier: meta.tier,
      title: meta.title,
      objective: meta.objective,
      conceptCount: 0,
      estimatedDurationMinutes: 0,
      estimatedDurationLabel: "—",
      subjects: [],
      concepts: [],
      teachingModuleIds: [],
      practiceSessionIds: [],
      progress: null,
    };
  };
  return {
    version: ROADMAP_VERSION,
    status: "ready",
    statusLabel: STATUS_LABELS.ready,
    summary: {
      totalConcepts: 0,
      phaseCount: 0,
      estimatedTotalMinutes: 0,
      estimatedTotalDurationLabel: "—",
      subjectsIncluded: [],
    },
    phases: [emptyPhase("foundation"), emptyPhase("bridge"), emptyPhase("grade")],
    student: { id: null },
    generatedAt: Date.now(),
    meta: {
      mriVersion: "0.0.0",
      diagnosticVersion: "0.0.0",
      source: "learning_mri",
      config,
    },
  };
}
