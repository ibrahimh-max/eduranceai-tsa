// Local JSON question repository.

//

// Loads questions from `src/data/question-bank/{Board}/Grade_{n}/{Subject}/tierN_*.json`

// bundled at build time via Vite's `import.meta.glob`. Converts each raw JSON

// row into the shared `DiagnosticQuestion` model consumed by the engine.

//

// This is a pure content adapter — no UI, no engine changes. It plugs into

// the existing `QuestionRepository` DI slot exactly like `EmptyQuestionRepository`.



import {

  BaseQuestionRepository,

  setQuestionRepository,

} from "./repository";

import type {

  BloomLevel,

  DiagnosticQuestion,

  DiagnosticSubject,

  DiagnosticSubjectId,

  DiagnosticTier,

  QuestionBank,

  WrongAnswerTaxonomy,

} from "./bank";



// Eager-load every JSON in the question bank so we get one bundled map.

// Path shape: /src/data/question-bank/CBSE/Grade_7/Physical_Science/tier1_foundation.json

const RAW_FILES = import.meta.glob<Record<string, unknown>>(

  "/src/data/question-bank/**/tier*_*.json",

  { eager: true, import: "default" },

);



type RawQuestion = {

  concept?: string;

  chapter?: string;

  concept_description?: string;

  btl_level?: string;

  grade_band?: string;

  tier_level?: number;

  question?: string;

  options?: string[];

  correct_answer?: string;

  wrong_answer_taxonomy?: WrongAnswerTaxonomy;

};



type RawFile = {

  board?: string;

  grade?: number;

  subject?: string;

  tier?: number;

  tier_name?: string;

  questions?: RawQuestion[];

};



// Subject id + display order used across the diagnostic UI.

const SUBJECT_META: Record<string, { id: DiagnosticSubjectId; name: string; order: number }> = {

  Mathematics: { id: "mathematics", name: "Mathematics", order: 1 },

  Physical_Science: { id: "physical_science", name: "Physical Science", order: 2 },

  Biological_Science: { id: "biological_science", name: "Biological Science", order: 3 },

  Social_Studies: { id: "social_studies", name: "Social Studies", order: 4 },

};



function normalizeBloom(v: string | undefined): BloomLevel {

  const s = (v ?? "").trim().toLowerCase();

  if (

    s === "remember" ||

    s === "understand" ||

    s === "apply" ||

    s === "analyze" ||

    s === "evaluate" ||

    s === "create"

  ) {

    return s;

  }

  return "understand";

}



function tierDifficulty(tier: number): "easy" | "medium" | "hard" {

  if (tier <= 1) return "easy";

  if (tier === 2) return "medium";

  return "hard";

}



interface ParsedFile {

  board: string;

  grade: number;

  subjectFolder: string;

  tier: DiagnosticTier;

  questions: DiagnosticQuestion[];

}



function parseFile(path: string, raw: unknown): ParsedFile | null {



  try {

    // path: /src/data/question-bank/CBSE/Grade_7/Physical_Science/tier1_foundation.json

    const parts = path.split("/");

    const board = parts[parts.length - 4];

    const gradeFolder = parts[parts.length - 3]; // Grade_7

    const subjectFolder = parts[parts.length - 2];

    const fileName = parts[parts.length - 1];

    const grade = Number.parseInt(gradeFolder.replace("Grade_", ""), 10);

    const tierMatch = /tier(\d+)_/.exec(fileName);

    const tierNum = tierMatch ? Number.parseInt(tierMatch[1], 10) : NaN;

    if (!board || !Number.isFinite(grade) || !Number.isFinite(tierNum)) {

      console.warn(`[question-bank] skipping malformed path: ${path}`);

      return null;

    }

    const tier = tierNum as DiagnosticTier;



    const file = raw as RawFile;

    const list = Array.isArray(file?.questions) ? file.questions : [];

    const subjectId =

      SUBJECT_META[subjectFolder]?.id ?? subjectFolder.toLowerCase();



    const questions: DiagnosticQuestion[] = [];

    list.forEach((q, i) => {

      try {

        if (!q?.question || !q?.correct_answer) return;

        const opts = Array.isArray(q.options) ? q.options : [];

        questions.push({

          question_id: `${board}-${grade}-${subjectId}-t${tier}-${i + 1}`,

          board,

          grade,

          subject: subjectId,

          tier,

          concept: q.concept ?? "unknown",

          chapter: q.chapter ?? "",

          grade_band: q.grade_band ?? String(grade),

          bloom_level: normalizeBloom(q.btl_level),

          difficulty: tierDifficulty(tier),

          question_type: "mcq",

          question: q.question,

          options: opts,

          correct_answer: q.correct_answer,

          wrong_answer_taxonomy: q.wrong_answer_taxonomy,

        });

      } catch (err) {

        console.warn(

          `[question-bank] failed to parse question ${i} in ${path}:`,

          err,

        );

      }

    });



    return { board, grade, subjectFolder, tier, questions };

  } catch (err) {

    console.warn(`[question-bank] failed to load ${path}:`, err);

    return null;

  }

}



// Pre-parse everything at module load. Cheap: files are already bundled.

const PARSED: ParsedFile[] = Object.entries(RAW_FILES)

  .map(([path, raw]) => parseFile(path, raw))

  .filter((x): x is ParsedFile => x != null);




// Normalize board names to match folder structure

function normalizeBoard(board: string): string {

  // Map "State" (from onboarding) to "SSC" (folder name)

  // Also make comparison case-insensitive

  const normalized = board.toUpperCase();

  if (normalized === "STATE") return "SSC";

  if (normalized === "CBSE") return "CBSE";

  if (normalized === "ICSE") return "ICSE";

  return board; // Return original if no mapping needed

}



export class LocalJsonQuestionRepository extends BaseQuestionRepository {

  readonly name = "local-json";



  protected async fetchAll(query: {

    board?: string;

    grade?: number;

  }): Promise<QuestionBank> {

    const board = query.board;

    const grade = Number(query.grade);

  



    if (!board || !grade) {

      return { subjects: [], questions: [] };

    }



    const normalizedBoard = normalizeBoard(board);

   



    // Step 1: Filter by normalized board
    const boardFiltered = PARSED.filter((f) => f.board === normalizedBoard);


    // Step 2: Filter by grade
    const matching = boardFiltered.filter((f) => f.grade === grade);




    if (matching.length === 0) {

      console.info(

        `[question-bank] no JSON files found for ${normalizedBoard} (requested: ${board}) / Grade_${grade}`,

      );

      return { subjects: [], questions: [] };

    }



    // Collect subjects in the canonical order.

    const seen = new Map<DiagnosticSubjectId, DiagnosticSubject>();

    for (const f of matching) {

      const meta = SUBJECT_META[f.subjectFolder];

      const id: DiagnosticSubjectId =

        meta?.id ?? f.subjectFolder.toLowerCase();

      if (!seen.has(id)) {

        seen.set(id, { id, name: meta?.name ?? f.subjectFolder });

      }

    }

    const subjects = Array.from(seen.values()).sort((a, b) => {

      const oa =

        Object.values(SUBJECT_META).find((s) => s.id === a.id)?.order ?? 99;

      const ob =

        Object.values(SUBJECT_META).find((s) => s.id === b.id)?.order ?? 99;

      return oa - ob;

    });



    // Remap each question's `board` field back to the caller's original
    // query board value (e.g. "State") so the downstream
    // `filterQuestions` equality check in BaseQuestionRepository.load()
    // passes. Without this, SSC (queried as "State") gets filtered out.
    const questions = matching.flatMap((f) =>
      f.questions.map((q) => ({ ...q, board })),
    );
    console.log("[question-bank] Questions loaded:", questions.length);

    return { subjects, questions };

  }

}



let registered = false;

export function registerLocalJsonQuestionRepository(): void {

  if (registered) return;

  setQuestionRepository(new LocalJsonQuestionRepository());

  registered = true;

}

