// Ingests subject-teacher-authored questions from a filled copy of
// docs/question-authoring-template.csv into the real
// src/data/question-bank/{Board}/Grade_{n}/{Subject}/tier{n}_{name}.json
// files.
//
// Every row is validated before anything is written — a bad row is
// reported with its row number and reason and skipped; it never blocks
// the valid rows around it, and nothing is written for a row that fails
// any check.
//
// Usage: node scripts/ingest-questions.ts path/to/filled-questions.csv

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DICTIONARY } from "../src/modules/diagnostic/conceptDictionaryData.ts";
import {
  BANK_ROOT,
  bankFilePath,
  knownChaptersFor,
  listBankFiles,
  loadOrCreateBankFile,
  normalizeSubjectFolder,
  writeBankFile,
  type RawBankQuestion,
  type SubjectFolder,
} from "./lib/questionBank.ts";

const REQUIRED_COLUMNS = [
  "board",
  "grade",
  "subject",
  "tier",
  "concept_slug",
  "chapter",
  "btl_level",
  "question_text",
  "option_a",
  "option_b",
  "option_c",
  "option_d",
  "correct_option",
  "misconception_a",
  "misconception_b",
  "misconception_c",
  "misconception_d",
];

const BTL_VALUES = new Set(["remember", "understand", "apply", "analyze", "evaluate", "create"]);
const OPTION_LETTERS = ["a", "b", "c", "d"] as const;

// ---------------------------------------------------------------------
// Minimal RFC4180-ish CSV parser — handles quoted fields containing
// commas, newlines, and escaped ("") double quotes. No external
// dependency needed for a 16-column sheet.
// ---------------------------------------------------------------------
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;
  const n = text.length;

  while (i < n) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += c;
      i += 1;
      continue;
    }
    if (c === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (c === ",") {
      row.push(field);
      field = "";
      i += 1;
      continue;
    }
    if (c === "\r") {
      i += 1;
      continue;
    }
    if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i += 1;
      continue;
    }
    field += c;
    i += 1;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .split("_")
    .filter(Boolean)
    .slice(0, 6)
    .join("_");
  return slug || "misconception";
}

function titleCase(s: string): string {
  const t = s.trim().toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

interface AcceptedRow {
  rowNum: number;
  filePath: string;
  board: string;
  grade: number;
  subjectFolder: SubjectFolder;
  tier: 1 | 2 | 3;
  question: RawBankQuestion;
}

function main(): void {
  const csvPath = process.argv[2];
  if (!csvPath) {
    console.error("Usage: node scripts/ingest-questions.ts <path-to-filled-csv>");
    process.exit(1);
  }
  if (!existsSync(csvPath)) {
    console.error(`File not found: ${csvPath}`);
    process.exit(1);
  }

  const rows = parseCsv(readFileSync(csvPath, "utf8")).filter(
    (r) => !(r.length === 1 && r[0].trim() === ""),
  );
  if (rows.length === 0) {
    console.error("CSV is empty.");
    process.exit(1);
  }

  const header = rows[0].map((h) => h.trim());
  const missingCols = REQUIRED_COLUMNS.filter((c) => !header.includes(c));
  if (missingCols.length > 0) {
    console.error(`CSV is missing required column(s): ${missingCols.join(", ")}`);
    process.exit(1);
  }
  const colIndex = (name: string) => header.indexOf(name);

  // Known concept slugs — union of the concept dictionary and whatever
  // already exists in the live bank. Some legacy bank slugs predate the
  // dictionary; either counts as "known".
  const knownConcepts = new Set(Object.keys(DICTIONARY));
  for (const f of listBankFiles()) {
    for (const q of f.file.questions ?? []) {
      if (q.concept) knownConcepts.add(q.concept);
    }
  }

  const knownSubjectDirs = new Set<string>();
  const accepted: AcceptedRow[] = [];
  const rejections: { rowNum: number; reason: string }[] = [];

  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    const rowNum = r + 1; // 1-indexed, matches what a teacher sees in a spreadsheet (header is row 1)
    const get = (name: string): string => (cells[colIndex(name)] ?? "").trim();

    let bad = false;
    const check = (cond: boolean, reason: string) => {
      if (!cond) {
        rejections.push({ rowNum, reason });
        bad = true;
      }
    };

    const board = get("board");
    const gradeRaw = get("grade");
    const subjectRaw = get("subject");
    const tierRaw = get("tier");
    const conceptSlug = get("concept_slug");
    const chapterRaw = get("chapter");
    const btlRaw = get("btl_level");
    const questionText = get("question_text");
    const options = OPTION_LETTERS.map((l) => get(`option_${l}`));
    const correctRaw = get("correct_option").toLowerCase();
    const misconceptions = OPTION_LETTERS.map((l) => get(`misconception_${l}`));

    check(board.length > 0, "board is blank");

    const grade = Number.parseInt(gradeRaw, 10);
    check(Number.isFinite(grade) && String(grade) === gradeRaw.trim(), `grade "${gradeRaw}" is not a whole number`);

    const tier = Number.parseInt(tierRaw, 10);
    check([1, 2, 3].includes(tier), `tier "${tierRaw}" must be 1, 2, or 3`);

    const subjectFolder = normalizeSubjectFolder(subjectRaw);
    check(
      subjectFolder != null,
      `subject "${subjectRaw}" is not one of Mathematics, Physical_Science, Biological_Science, Social_Studies`,
    );

    check(
      conceptSlug.length > 0 && knownConcepts.has(conceptSlug),
      `concept_slug "${conceptSlug}" not found in the bank or conceptDictionaryData.ts`,
    );

    // chapter is optional (blank is valid — most board/grade combos have no
    // authoritative chapter list yet). When a value IS given for a
    // board/grade we do have a list for, it must match one of that list's
    // chapter names verbatim — this is what catches a typo before it
    // creates a silent, orphaned chapter name in the bank.
    if (chapterRaw.length > 0 && subjectFolder) {
      const known = knownChaptersFor(board, grade, subjectFolder);
      if (known) {
        check(
          known.includes(chapterRaw),
          `chapter "${chapterRaw}" is not one of the authoritative chapters for ${board} Grade ${grade} ${subjectFolder}`,
        );
      }
    }

    check(
      BTL_VALUES.has(btlRaw.toLowerCase()),
      `btl_level "${btlRaw}" is not one of ${[...BTL_VALUES].join(", ")}`,
    );

    check(questionText.length > 0, "question_text is blank");

    const correctIdx = OPTION_LETTERS.indexOf(correctRaw as (typeof OPTION_LETTERS)[number]);
    check(correctIdx !== -1, `correct_option "${correctRaw}" must be one of a, b, c, d`);

    options.forEach((opt, idx) => {
      check(opt.length > 0, `option_${OPTION_LETTERS[idx]} is blank`);
    });

    misconceptions.forEach((m, idx) => {
      if (idx === correctIdx) return; // the correct option's cell is just documentation, not required
      check(m.length > 0, `misconception_${OPTION_LETTERS[idx]} is blank for a wrong option`);
    });

    if (bad) continue;

    const subjectDir = join(BANK_ROOT, board, `Grade_${grade}`, subjectFolder!);
    if (!knownSubjectDirs.has(subjectDir)) {
      if (!existsSync(subjectDir)) {
        rejections.push({
          rowNum,
          reason: `no existing ${board}/Grade_${grade}/${subjectFolder} folder in the bank — check board/grade/subject spelling`,
        });
        continue;
      }
      knownSubjectDirs.add(subjectDir);
    }

    const wrong_answer_taxonomy: RawBankQuestion["wrong_answer_taxonomy"] = {};
    OPTION_LETTERS.forEach((letter, idx) => {
      const key = `option_${letter}`;
      if (idx === correctIdx) {
        wrong_answer_taxonomy![key] = { misconception: "correct" };
      } else {
        const explanation = misconceptions[idx];
        wrong_answer_taxonomy![key] = { misconception: slugify(explanation), explanation };
      }
    });

    accepted.push({
      rowNum,
      filePath: bankFilePath(board, grade, subjectFolder!, tier as 1 | 2 | 3),
      board,
      grade,
      subjectFolder: subjectFolder!,
      tier: tier as 1 | 2 | 3,
      question: {
        concept: conceptSlug,
        chapter: chapterRaw,
        btl_level: titleCase(btlRaw),
        grade_band: String(grade),
        tier_level: tier,
        question: questionText,
        options,
        correct_answer: options[correctIdx],
        wrong_answer_taxonomy,
      },
    });
  }

  // ---- group accepted rows by target file, dedupe against existing content, write ----
  const byFile = new Map<string, AcceptedRow[]>();
  for (const a of accepted) {
    const list = byFile.get(a.filePath) ?? [];
    list.push(a);
    byFile.set(a.filePath, list);
  }

  let written = 0;
  for (const [filePath, rowsForFile] of byFile) {
    const { board, grade, subjectFolder, tier } = rowsForFile[0];
    const file = loadOrCreateBankFile(filePath, board, grade, subjectFolder, tier);
    file.questions = file.questions ?? [];

    for (const a of rowsForFile) {
      const isDuplicate = file.questions.some(
        (q) => q.concept === a.question.concept && q.question.trim() === a.question.question.trim(),
      );
      if (isDuplicate) {
        rejections.push({
          rowNum: a.rowNum,
          reason: "duplicate question (same concept + question text already in the bank) — skipped",
        });
        continue;
      }
      file.questions.push(a.question);
      written += 1;
    }

    writeBankFile(filePath, file);
  }

  // ---- report ----
  if (rejections.length > 0) {
    rejections.sort((a, b) => a.rowNum - b.rowNum);
    console.log(`\n${rejections.length} row(s) rejected:`);
    for (const r of rejections) {
      console.log(`  Row ${r.rowNum}: ${r.reason}`);
    }
  }

  console.log(`\n${written} question(s) ingested across ${byFile.size} file(s).`);
  if (rejections.length > 0) {
    console.log(`${rejections.length} row(s) were NOT ingested — fix and re-run with just those rows.`);
    process.exitCode = 1;
  }
}

main();
