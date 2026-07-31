// Shared file-system helpers for the question-bank CLI scripts
// (scripts/ingest-questions.ts, scripts/question-coverage.ts). These run
// under plain Node (`node scripts/foo.ts`), not Vite, so they walk the
// real on-disk layout directly instead of using `import.meta.glob` the
// way modules/diagnostic/localJsonRepository.ts does at app runtime.
//
// Layout: src/data/question-bank/{Board}/Grade_{n}/{Subject_Folder}/tier{1,2,3}_{name}.json

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const BANK_ROOT = join(process.cwd(), "src", "data", "question-bank");

export const TIER_NAMES: Record<1 | 2 | 3, string> = {
  1: "foundation",
  2: "bridge",
  3: "current",
};

export const SUBJECT_FOLDERS = [
  "Mathematics",
  "Physical_Science",
  "Biological_Science",
  "Social_Studies",
] as const;

export type SubjectFolder = (typeof SUBJECT_FOLDERS)[number];

const SUBJECT_ALIASES: Record<string, SubjectFolder> = {
  mathematics: "Mathematics",
  math: "Mathematics",
  maths: "Mathematics",
  physical_science: "Physical_Science",
  "physical science": "Physical_Science",
  biological_science: "Biological_Science",
  "biological science": "Biological_Science",
  social_studies: "Social_Studies",
  "social studies": "Social_Studies",
};

/** Accepts the folder spelling ("Physical_Science") or the display
 *  spelling ("Physical Science") a teacher might type in a spreadsheet. */
export function normalizeSubjectFolder(raw: string): SubjectFolder | null {
  const key = raw.trim().toLowerCase();
  return SUBJECT_ALIASES[key] ?? null;
}

export interface RawTaxonomyEntry {
  misconception: string;
  explanation?: string;
}

export interface RawBankQuestion {
  concept: string;
  concept_description?: string;
  btl_level: string;
  grade_band: string;
  tier_level: number;
  question: string;
  options: string[];
  correct_answer: string;
  wrong_answer_taxonomy?: Record<string, RawTaxonomyEntry>;
}

export interface RawBankFile {
  board: string;
  grade: number;
  subject: string;
  tier: number;
  tier_name: string;
  questions: RawBankQuestion[];
}

export interface BankFileRef {
  path: string;
  board: string;
  grade: number;
  subjectFolder: string;
  tier: 1 | 2 | 3;
  file: RawBankFile;
}

/** Recursively finds and parses every tierN_*.json file under the bank
 *  root, across every board and grade. */
export function listBankFiles(): BankFileRef[] {
  const out: BankFileRef[] = [];
  if (!existsSync(BANK_ROOT)) return out;

  for (const board of readdirSync(BANK_ROOT)) {
    const boardDir = join(BANK_ROOT, board);
    if (!statSync(boardDir).isDirectory()) continue;

    for (const gradeFolder of readdirSync(boardDir)) {
      const gradeDir = join(boardDir, gradeFolder);
      if (!statSync(gradeDir).isDirectory()) continue;
      const gradeMatch = /^Grade_(\d+)$/.exec(gradeFolder);
      if (!gradeMatch) continue;
      const grade = Number.parseInt(gradeMatch[1], 10);

      for (const subjectFolder of readdirSync(gradeDir)) {
        const subjectDir = join(gradeDir, subjectFolder);
        if (!statSync(subjectDir).isDirectory()) continue;

        for (const fileName of readdirSync(subjectDir)) {
          const tierMatch = /^tier(\d+)_.*\.json$/.exec(fileName);
          if (!tierMatch) continue;
          const tier = Number.parseInt(tierMatch[1], 10) as 1 | 2 | 3;
          const path = join(subjectDir, fileName);
          try {
            const file = JSON.parse(readFileSync(path, "utf8")) as RawBankFile;
            out.push({ path, board, grade, subjectFolder, tier, file });
          } catch (err) {
            console.warn(`[question-bank] failed to parse ${path}: ${(err as Error).message}`);
          }
        }
      }
    }
  }
  return out;
}

export function bankFilePath(board: string, grade: number, subjectFolder: SubjectFolder, tier: 1 | 2 | 3): string {
  const tierName = TIER_NAMES[tier];
  return join(BANK_ROOT, board, `Grade_${grade}`, subjectFolder, `tier${tier}_${tierName}.json`);
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Loads the JSON file at `path` if it exists, or returns a fresh,
 *  correctly-shaped empty file ready to have questions appended — the
 *  same shape `writeBankFile` will persist. */
export function loadOrCreateBankFile(
  path: string,
  board: string,
  grade: number,
  subjectFolder: SubjectFolder,
  tier: 1 | 2 | 3,
): RawBankFile {
  if (existsSync(path)) {
    return JSON.parse(readFileSync(path, "utf8")) as RawBankFile;
  }
  return {
    board,
    grade,
    subject: subjectFolder,
    tier,
    tier_name: capitalize(TIER_NAMES[tier]),
    questions: [],
  };
}

export function writeBankFile(path: string, file: RawBankFile): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(file, null, 2) + "\n", "utf8");
}
