// Prerequisite dependency map — loads the real, board/subject-scoped
// concept graphs authored in src/data/prerequisites/*.json (concept slugs
// taken verbatim from the question bank; see docs/phase-6-prerequisite-map.md).
//
// Only SSC Mathematics has a map today. Every function here is written to
// degrade cleanly when no map exists for a given board/subject — Science,
// Social Studies, and other boards fall back to `null`/empty results
// rather than throwing or fabricating a count. Callers (mri.ts,
// roadmap/generator.ts) use that to fall back to the pre-existing proxy
// ordering, per EDURANCE.md's "the system must work with a partial map."

import sscGrade10Math from "@/data/prerequisites/ssc_grade10_math.json";

export interface PrerequisiteNode {
  displayName: string;
  subject: string;
  gradeBand: number;
  skillCategory: string;
  prerequisites: string[];
}

export interface PrerequisiteMapFile {
  board: string;
  subject: string;
  concepts: Record<string, PrerequisiteNode>;
}

// Registry of every map we have, keyed by `${board}::${subject}` (both
// lowercased). Adding a new map is a data change here, not a code change
// elsewhere — every consumer already reads through this registry.
const REGISTRY: Record<string, PrerequisiteMapFile> = {
  "ssc::mathematics": sscGrade10Math as PrerequisiteMapFile,
};

/** Onboarding stores the SSC board as "State"; the bank folders (and this
 *  registry) use "ssc". Mirrors the same normalization already used in
 *  localJsonRepository.ts. */
function normalizeBoardKey(board: string | undefined): string {
  const b = (board ?? "").toUpperCase();
  if (b === "STATE") return "ssc";
  return b.toLowerCase();
}

export function getPrerequisiteMap(
  board: string | undefined,
  subject: string,
): PrerequisiteMapFile | null {
  const key = `${normalizeBoardKey(board)}::${subject.toLowerCase()}`;
  return REGISTRY[key] ?? null;
}

export function getPrerequisiteNode(
  board: string | undefined,
  subject: string,
  concept: string,
): PrerequisiteNode | null {
  return getPrerequisiteMap(board, subject)?.concepts[concept] ?? null;
}

export function getPrerequisites(
  board: string | undefined,
  subject: string,
  concept: string,
): string[] {
  return getPrerequisiteNode(board, subject, concept)?.prerequisites ?? [];
}

// ---------- downstream (reverse) graph ----------
// "How many other concepts list this one as a prerequisite" — direct
// dependents only, per EDURANCE.md Section 4.5 Step 4 (not transitive
// closure — a concept two levels down doesn't count towards this one).
const dependentsCache = new WeakMap<PrerequisiteMapFile, Map<string, string[]>>();

function getDependentsGraph(map: PrerequisiteMapFile): Map<string, string[]> {
  const cached = dependentsCache.get(map);
  if (cached) return cached;
  const graph = new Map<string, string[]>();
  for (const [slug, node] of Object.entries(map.concepts)) {
    for (const pre of node.prerequisites) {
      const list = graph.get(pre) ?? [];
      list.push(slug);
      graph.set(pre, list);
    }
  }
  dependentsCache.set(map, graph);
  return graph;
}

export interface DownstreamInfo {
  /** Number of concepts that list this one as a direct prerequisite. 0
   *  when the concept has no map entry, or genuinely unlocks nothing. */
  count: number;
  /** Display names of the unlocked concepts (map order, not truncated —
   *  callers slice for a message). Empty when `count` is 0. */
  conceptNames: string[];
}

/** Returns `{ count: 0, conceptNames: [] }` — never null — for any
 *  concept outside a mapped board/subject, so callers can treat "no map"
 *  and "leaf concept" identically: no unlock message, no special case. */
export function getDownstreamInfo(
  board: string | undefined,
  subject: string,
  concept: string,
): DownstreamInfo {
  const map = getPrerequisiteMap(board, subject);
  if (!map) return { count: 0, conceptNames: [] };
  const dependents = getDependentsGraph(map).get(concept) ?? [];
  return {
    count: dependents.length,
    conceptNames: dependents.map((slug) => map.concepts[slug]?.displayName ?? slug),
  };
}

/** True only when a real map exists for this board/subject — lets callers
 *  branch between the map-driven formula and the legacy proxy formula. */
export function hasPrerequisiteMap(board: string | undefined, subject: string): boolean {
  return getPrerequisiteMap(board, subject) !== null;
}
