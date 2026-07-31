// Question-bank coverage report — prints every concept slug's question
// count per board/grade/subject and flags anything under the commissioning
// threshold (default 3). This is the "what's left to write" list handed to
// subject teachers; run it after every scripts/ingest-questions.ts batch
// to see the number shrink.
//
// Usage:
//   node scripts/question-coverage.ts
//   node scripts/question-coverage.ts --under 4
//   node scripts/question-coverage.ts --board SSC --grade 10

import { listBankFiles } from "./lib/questionBank.ts";

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const THRESHOLD = Number.parseInt(argValue("--under") ?? "3", 10);
const boardFilter = argValue("--board");
const gradeFilter = argValue("--grade") ? Number.parseInt(argValue("--grade")!, 10) : undefined;

const files = listBankFiles();
if (files.length === 0) {
  console.error("No question-bank files found under src/data/question-bank.");
  process.exit(1);
}

// board -> grade -> subjectFolder -> concept -> count
const tree = new Map<string, Map<number, Map<string, Map<string, number>>>>();

for (const f of files) {
  if (boardFilter && f.board !== boardFilter) continue;
  if (gradeFilter !== undefined && f.grade !== gradeFilter) continue;

  const byGrade = tree.get(f.board) ?? new Map();
  tree.set(f.board, byGrade);
  const bySubject = byGrade.get(f.grade) ?? new Map();
  byGrade.set(f.grade, bySubject);
  const byConcept = bySubject.get(f.subjectFolder) ?? new Map();
  bySubject.set(f.subjectFolder, byConcept);

  for (const q of f.file.questions ?? []) {
    const concept = q.concept ?? "unknown";
    byConcept.set(concept, (byConcept.get(concept) ?? 0) + 1);
  }
}

let totalConcepts = 0;
let underThreshold = 0;
const commissionList: { board: string; grade: number; subject: string; concept: string; count: number }[] = [];

const boards = [...tree.keys()].sort();
for (const board of boards) {
  const byGrade = tree.get(board)!;
  const grades = [...byGrade.keys()].sort((a, b) => a - b);
  for (const grade of grades) {
    const bySubject = byGrade.get(grade)!;
    console.log(`\n${"=".repeat(72)}`);
    console.log(`${board} — Grade ${grade}`);
    console.log("=".repeat(72));

    const subjects = [...bySubject.keys()].sort();
    for (const subject of subjects) {
      const byConcept = bySubject.get(subject)!;
      console.log(`\n  ${subject}`);
      const entries = [...byConcept.entries()].sort(
        (a, b) => a[1] - b[1] || a[0].localeCompare(b[0]),
      );
      for (const [concept, count] of entries) {
        totalConcepts += 1;
        const flagged = count < THRESHOLD;
        if (flagged) {
          underThreshold += 1;
          commissionList.push({ board, grade, subject, concept, count });
        }
        console.log(`    ${String(count).padStart(2, " ")}  ${concept}${flagged ? "  <-- COMMISSION" : ""}`);
      }
    }
  }
}

console.log(`\n${"=".repeat(72)}`);
console.log(
  `TOTAL: ${totalConcepts} concept${totalConcepts === 1 ? "" : "s"} across the bank, ` +
    `${underThreshold} under ${THRESHOLD} question${THRESHOLD === 1 ? "" : "s"}.`,
);
console.log("=".repeat(72));
