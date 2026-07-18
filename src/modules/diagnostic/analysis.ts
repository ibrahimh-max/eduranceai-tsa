// Real diagnostic analysis. Rebuilds subject + topic-level insight straight
// from the student's stored answers and the paper they took. Deterministic
// and explainable — no random values, no invented concepts.

import { session } from "@/modules/auth/session";
import {
  DIAGNOSTIC_SUBJECT_LABEL,
  loadDiagnosticPaper,
  type DiagnosticPaper,
  type DiagnosticQuestion,
  type DiagnosticSubject,
} from "@/data/diagnostics";
import { diagnosticStorage } from "@/modules/diagnostic/storage";
import type { DiagnosticAnswer } from "@/modules/diagnostic/types";

export type PerfLevel =
  | "excellent" // 90-100
  | "good" // 75-89
  | "needs-improvement" // 50-74
  | "critical"; // <50

export interface TopicStat {
  topic: string;
  correct: number;
  total: number;
  accuracy: number; // 0..1
}

export interface SubjectAnalysis {
  subject: DiagnosticSubject;
  label: string;
  correct: number;
  total: number;
  percentage: number; // 0..100 rounded
  level: PerfLevel;
  levelLabel: string;
  strong: TopicStat[];
  weak: TopicStat[];
  recommendedMinutes: number; // weekly study time
  activities: string[];
}

export interface DiagnosticAnalysis {
  completedAt: number;
  totalQuestions: number;
  totalCorrect: number;
  totalIncorrect: number;
  overallPercentage: number;
  overallLevel: PerfLevel;
  overallLevelLabel: string;
  subjects: SubjectAnalysis[];
  summary: string;
  weeklyPlan: {
    primaryFocusSubject: string | null;
    totalMinutes: number;
    strongestSubject: string | null;
    weakestSubject: string | null;
    encouragement: string;
  };
}

// ---------- Topic classifiers (deterministic keyword rules) ----------
// Concepts come from what actually appears in the question. If nothing matches
// we surface it as "General" so we never invent a concept out of thin air.

type Rule = { topic: string; keywords: string[] };

const RULES: Record<DiagnosticSubject, Rule[]> = {
  maths: [
    { topic: "Fractions", keywords: ["fraction", "numerator", "denominator", "1/2", "1/3", "1/4", "2/3", "3/4"] },
    { topic: "Decimals", keywords: ["decimal", "0.", "hundredth", "tenth"] },
    { topic: "Percentage", keywords: ["percent", "%", "percentage"] },
    { topic: "Integers", keywords: ["integer", "negative number", "positive number", "number line"] },
    { topic: "Algebra", keywords: ["algebra", "equation", "variable", "expression", "solve for", "linear", "quadratic", "polynomial", "x =", "y ="] },
    { topic: "Geometry", keywords: ["angle", "triangle", "square", "rectangle", "circle", "polygon", "parallel", "perpendicular", "geometry", "area", "perimeter", "volume", "radius", "diameter"] },
    { topic: "Ratio & Proportion", keywords: ["ratio", "proportion"] },
    { topic: "Number System", keywords: ["prime", "composite", "factor", "multiple", "hcf", "lcm", "rational", "irrational", "whole number", "natural number"] },
    { topic: "Measurement", keywords: ["measure", "kilogram", "metre", "meter", "litre", "liter", "gram", "centimetre", "centimeter"] },
    { topic: "Data Handling", keywords: ["mean", "median", "mode", "average", "probability", "graph", "bar", "pie chart", "data"] },
    { topic: "Arithmetic", keywords: ["add", "subtract", "multiply", "divide", "sum", "difference", "product", "quotient"] },
  ],
  science: [
    { topic: "Motion", keywords: ["motion", "speed", "velocity", "acceleration", "distance-time", "displacement"] },
    { topic: "Force & Laws", keywords: ["force", "newton", "friction", "gravity", "gravitational", "inertia", "momentum"] },
    { topic: "Electricity", keywords: ["electric", "current", "voltage", "circuit", "resistance", "ohm", "battery", "conductor"] },
    { topic: "Magnetism", keywords: ["magnet", "magnetic", "compass"] },
    { topic: "Light", keywords: ["light", "reflection", "refraction", "lens", "mirror", "prism"] },
    { topic: "Heat & Sound", keywords: ["heat", "temperature", "sound", "wave", "frequency"] },
    { topic: "Plants", keywords: ["plant", "photosynthesis", "leaf", "root", "stem", "flower", "chlorophyll"] },
    { topic: "Human Body", keywords: ["body", "heart", "lung", "blood", "digest", "brain", "nerve", "muscle", "bone", "kidney"] },
    { topic: "Living Organisms", keywords: ["cell", "organism", "bacteria", "virus", "microbe", "animal", "reproduction", "species"] },
    { topic: "Matter", keywords: ["matter", "solid", "liquid", "gas", "atom", "molecule", "element", "compound", "mixture"] },
    { topic: "Chemistry", keywords: ["acid", "base", "salt", "reaction", "chemical", "oxide", "metal", "non-metal"] },
    { topic: "Environment", keywords: ["environment", "pollution", "ecosystem", "climate", "ozone", "greenhouse", "recycle"] },
  ],
  social: [
    { topic: "History", keywords: ["mughal", "sultanate", "empire", "king", "emperor", "dynasty", "ancient", "medieval", "colonial", "british", "independence", "revolt", "revolution", "war", "civilisation", "civilization"] },
    { topic: "Geography", keywords: ["mountain", "river", "ocean", "climate", "forest", "atmosphere", "continent", "tropical", "desert", "monsoon", "latitude", "longitude", "plateau", "plain", "map"] },
    { topic: "Democracy & Civics", keywords: ["democracy", "democratic", "constitution", "parliament", "election", "vote", "citizen", "equality", "law", "government", "rights", "justice", "fundamental"] },
    { topic: "Economics", keywords: ["market", "trade", "economy", "goods", "services", "buying", "selling", "money", "income", "employment", "poverty"] },
    { topic: "Society & Culture", keywords: ["caste", "religion", "society", "community", "tribe", "gender", "culture", "language", "family"] },
  ],
};

function classifyTopic(q: DiagnosticQuestion): string {
  const hay = `${q.prompt} ${q.answer} ${(q.options ?? []).join(" ")}`.toLowerCase();
  for (const rule of RULES[q.subject]) {
    for (const kw of rule.keywords) {
      if (hay.includes(kw)) return rule.topic;
    }
  }
  return "General";
}

// ---------- Level helpers ----------
export function toLevel(pct: number): PerfLevel {
  if (pct >= 90) return "excellent";
  if (pct >= 75) return "good";
  if (pct >= 50) return "needs-improvement";
  return "critical";
}

export function levelLabel(l: PerfLevel): string {
  switch (l) {
    case "excellent": return "Excellent";
    case "good": return "Good";
    case "needs-improvement": return "Needs Improvement";
    case "critical": return "Requires Immediate Attention";
  }
}

function recommendedMinutesFor(l: PerfLevel): number {
  switch (l) {
    case "excellent": return 30;
    case "good": return 60;
    case "needs-improvement": return 120;
    case "critical": return 180;
  }
}

// ---------- Activities per subject ----------
function activitiesFor(subject: DiagnosticSubject, weakTopics: string[]): string[] {
  const hasAny = (needles: string[]) =>
    weakTopics.some((t) => needles.some((n) => t.toLowerCase().includes(n)));

  if (subject === "maths") {
    const out: string[] = [];
    if (hasAny(["algebra"])) out.push("Practice algebra exercises");
    if (hasAny(["fraction"])) out.push("Solve fraction worksheets");
    if (hasAny(["integer", "number"])) out.push("Drill number-system problems");
    if (hasAny(["geometry"])) out.push("Sketch and label geometry figures");
    if (hasAny(["percent", "ratio", "decimal"])) out.push("Work through ratio, percentage & decimal drills");
    if (hasAny(["data"])) out.push("Interpret one bar/line graph a day");
    out.push("Complete one revision quiz");
    return dedupe(out).slice(0, 4);
  }
  if (subject === "science") {
    const out: string[] = [];
    if (hasAny(["motion", "force"])) out.push("Watch a lesson video on motion & force");
    if (hasAny(["electric", "magnet"])) out.push("Review the circuits lesson and diagram");
    if (hasAny(["plant", "human", "living", "cell"])) out.push("Re-read the biology summary");
    if (hasAny(["matter", "chemistry"])) out.push("Revise chemistry concept notes");
    if (hasAny(["light", "heat", "sound"])) out.push("Rework light, heat & sound examples");
    out.push("Complete one practice quiz");
    return dedupe(out).slice(0, 4);
  }
  // social
  const out: string[] = [];
  if (hasAny(["history"])) out.push("Read the chapter summary for history");
  if (hasAny(["geography"])) out.push("Revise maps and geography key terms");
  if (hasAny(["democracy", "civic"])) out.push("Revise key civics concepts");
  if (hasAny(["econom"])) out.push("Review economics vocabulary");
  if (hasAny(["society", "culture"])) out.push("Re-read the society & culture notes");
  out.push("Complete one worksheet");
  return dedupe(out).slice(0, 4);
}

function dedupe<T>(arr: T[]): T[] {
  return Array.from(new Set(arr));
}

// ---------- Main entry ----------
export function loadDiagnosticAnalysis(): DiagnosticAnalysis | null {
  const stored = diagnosticStorage.load();
  if (!stored) return null;
  const s = session.get();
  const paper: DiagnosticPaper = loadDiagnosticPaper(
    s.onboarding.board,
    s.onboarding.grade,
  );
  return analyze(paper, stored.answers, stored.completedAt);
}

export function analyze(
  paper: DiagnosticPaper,
  answers: DiagnosticAnswer[],
  completedAt: number,
): DiagnosticAnalysis {
  const byId = new Map(paper.questions.map((q) => [q.id, q]));
  const answerById = new Map(answers.map((a) => [a.questionId, a]));

  // Group by subject
  const subjects: DiagnosticSubject[] = ["maths", "science", "social"];
  const subjectAnalyses: SubjectAnalysis[] = subjects
    .map((subject) => {
      const qs = paper.questions.filter((q) => q.subject === subject);
      const total = qs.length;
      let correct = 0;
      const topicMap = new Map<string, TopicStat>();
      for (const q of qs) {
        const topic = classifyTopic(q);
        const rec = topicMap.get(topic) ?? { topic, correct: 0, total: 0, accuracy: 0 };
        rec.total += 1;
        const ans = answerById.get(q.id);
        if (ans?.correct) {
          rec.correct += 1;
          correct += 1;
        }
        topicMap.set(topic, rec);
      }
      topicMap.forEach((v) => {
        v.accuracy = v.total ? v.correct / v.total : 0;
      });
      const topics = Array.from(topicMap.values());
      const strong = topics
        .filter((t) => t.accuracy >= 0.75)
        .sort((a, b) => b.accuracy - a.accuracy);
      const weak = topics
        .filter((t) => t.accuracy < 0.75)
        .sort((a, b) => a.accuracy - b.accuracy);

      const pct = total ? Math.round((correct / total) * 100) : 0;
      const level = toLevel(pct);
      return {
        subject,
        label: DIAGNOSTIC_SUBJECT_LABEL[subject],
        correct,
        total,
        percentage: pct,
        level,
        levelLabel: levelLabel(level),
        strong,
        weak,
        recommendedMinutes: recommendedMinutesFor(level),
        activities: activitiesFor(subject, weak.map((w) => w.topic)),
      };
    })
    .filter((s) => s.total > 0);

  // Overall (fall back to answer-level for safety)
  let totalCorrect = subjectAnalyses.reduce((s, x) => s + x.correct, 0);
  let totalQuestions = subjectAnalyses.reduce((s, x) => s + x.total, 0);
  if (totalQuestions === 0) {
    totalCorrect = answers.filter((a) => a.correct).length;
    totalQuestions = answers.length;
  }
  const overallPct = totalQuestions
    ? Math.round((totalCorrect / totalQuestions) * 100)
    : 0;
  const overallLvl = toLevel(overallPct);

  // Strongest / weakest
  const ranked = [...subjectAnalyses].sort((a, b) => b.percentage - a.percentage);
  const strongest = ranked[0] ?? null;
  const weakest = ranked[ranked.length - 1] ?? null;
  const weakSubjects = subjectAnalyses.filter(
    (s) => s.level === "needs-improvement" || s.level === "critical",
  );

  // Summary
  const strongSubjects = subjectAnalyses.filter(
    (s) => s.level === "excellent" || s.level === "good",
  );
  const summary = buildSummary(strongSubjects, weakSubjects);

  // Weekly plan
  const totalMinutes = weakSubjects.reduce((s, x) => s + x.recommendedMinutes, 0);
  const primary = weakSubjects.length
    ? [...weakSubjects].sort((a, b) => a.percentage - b.percentage)[0]
    : null;
  const encouragement = buildEncouragement(overallLvl, strongest, primary);

  return {
    completedAt,
    totalQuestions,
    totalCorrect,
    totalIncorrect: totalQuestions - totalCorrect,
    overallPercentage: overallPct,
    overallLevel: overallLvl,
    overallLevelLabel: levelLabel(overallLvl),
    subjects: subjectAnalyses,
    summary,
    weeklyPlan: {
      primaryFocusSubject: primary?.label ?? null,
      totalMinutes,
      strongestSubject: strongest?.label ?? null,
      weakestSubject: weakest?.label ?? null,
      encouragement,
    },
  };
}

function joinList(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function buildSummary(
  strong: SubjectAnalysis[],
  weak: SubjectAnalysis[],
): string {
  const parts: string[] = [];
  if (strong.length) {
    parts.push(
      `The student demonstrates strong understanding in ${joinList(
        strong.map((s) => s.label),
      )}.`,
    );
  }
  if (weak.length) {
    const focus = weak
      .map((s) => {
        const topics = s.weak.slice(0, 2).map((t) => t.topic);
        return topics.length
          ? `${s.label} (particularly ${joinList(topics)})`
          : s.label;
      });
    parts.push(
      `${weak.length === 1 ? "This subject" : "These subjects"} require additional practice: ${joinList(focus)}.`,
    );
    parts.push(
      "Strengthening these concepts will improve overall academic confidence.",
    );
  }
  if (!parts.length) {
    return "Complete the diagnostic to see a personalised summary of your learning.";
  }
  return parts.join(" ");
}

function buildEncouragement(
  overall: PerfLevel,
  strongest: SubjectAnalysis | null,
  primary: SubjectAnalysis | null,
): string {
  if (overall === "excellent") {
    return `Outstanding work — you're performing at an excellent level${
      strongest ? `, especially in ${strongest.label}` : ""
    }. Keep it steady with light weekly revision.`;
  }
  if (overall === "good") {
    return `You have a solid foundation${
      strongest ? ` in ${strongest.label}` : ""
    }. Consistent revision over the next week will help strengthen weaker concepts.`;
  }
  if (overall === "needs-improvement") {
    return primary
      ? `Great work! Focus on ${primary.label} this week${
          strongest ? ` while maintaining your strong performance in ${strongest.label}` : ""
        }.`
      : "Steady practice this week will lift your overall performance.";
  }
  return primary
    ? `Let's rebuild the foundations in ${primary.label} first — small daily practice will make a big difference.`
    : "Start small and stay consistent — steady practice will pay off quickly.";
}
