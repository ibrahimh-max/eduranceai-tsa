// Placeholder seed data for the Admin module.
// Everything is in-memory; nothing is persisted or connected to a backend.

export type Row = Record<string, string | number>;

export const seedBoards: Row[] = [
  { id: "b1", code: "CBSE", name: "Central Board of Secondary Education", country: "India", grades: 12 },
  { id: "b2", code: "ICSE", name: "Indian Certificate of Secondary Education", country: "India", grades: 12 },
  { id: "b3", code: "IB", name: "International Baccalaureate", country: "Global", grades: 12 },
  { id: "b4", code: "CAIE", name: "Cambridge International", country: "Global", grades: 13 },
  { id: "b5", code: "STATE-MH", name: "Maharashtra State Board", country: "India", grades: 12 },
];

export const seedGrades: Row[] = [
  { id: "g6", board: "CBSE", grade: 6, subjects: 6, students: 214 },
  { id: "g7", board: "CBSE", grade: 7, subjects: 6, students: 302 },
  { id: "g8", board: "CBSE", grade: 8, subjects: 7, students: 288 },
  { id: "g9", board: "CBSE", grade: 9, subjects: 8, students: 341 },
  { id: "g10", board: "ICSE", grade: 10, subjects: 8, students: 190 },
  { id: "g11", board: "IB", grade: 11, subjects: 6, students: 78 },
];

export const seedSubjects: Row[] = [
  { id: "s1", name: "Mathematics", board: "CBSE", grade: 7, chapters: 14, active: "Yes" },
  { id: "s2", name: "Science", board: "CBSE", grade: 7, chapters: 18, active: "Yes" },
  { id: "s3", name: "English", board: "CBSE", grade: 7, chapters: 10, active: "Yes" },
  { id: "s4", name: "Social Studies", board: "CBSE", grade: 7, chapters: 12, active: "Yes" },
  { id: "s5", name: "Mathematics", board: "ICSE", grade: 10, chapters: 22, active: "Yes" },
  { id: "s6", name: "Physics", board: "IB", grade: 11, chapters: 16, active: "No" },
];

export const seedChapters: Row[] = [
  { id: "c1", name: "Integers", subject: "Mathematics", grade: 7, concepts: 6, order: 1 },
  { id: "c2", name: "Fractions & Decimals", subject: "Mathematics", grade: 7, concepts: 8, order: 2 },
  { id: "c3", name: "Data Handling", subject: "Mathematics", grade: 7, concepts: 5, order: 3 },
  { id: "c4", name: "Nutrition in Plants", subject: "Science", grade: 7, concepts: 7, order: 1 },
  { id: "c5", name: "Heat", subject: "Science", grade: 7, concepts: 9, order: 4 },
  { id: "c6", name: "Linear Equations", subject: "Mathematics", grade: 10, concepts: 11, order: 3 },
];

export const seedConcepts: Row[] = [
  { id: "k1", name: "Addition of Integers", chapter: "Integers", bloom: "Apply", difficulty: "Easy", questions: 24 },
  { id: "k2", name: "Multiplication of Integers", chapter: "Integers", bloom: "Apply", difficulty: "Medium", questions: 30 },
  { id: "k3", name: "Photosynthesis — Light Reaction", chapter: "Nutrition in Plants", bloom: "Understand", difficulty: "Medium", questions: 18 },
  { id: "k4", name: "Balancing Chemical Equations", chapter: "Heat", bloom: "Analyze", difficulty: "Hard", questions: 22 },
  { id: "k5", name: "Solving Linear Equations", chapter: "Linear Equations", bloom: "Apply", difficulty: "Medium", questions: 40 },
  { id: "k6", name: "Word Problems on Fractions", chapter: "Fractions & Decimals", bloom: "Apply", difficulty: "Hard", questions: 15 },
];

export const seedQuestions: Row[] = [
  { id: "q1", stem: "What is (-3) + 5?", type: "MCQ", concept: "Addition of Integers", bloom: "Apply", difficulty: "Easy" },
  { id: "q2", stem: "Simplify: 2/3 + 5/6", type: "MCQ", concept: "Word Problems on Fractions", bloom: "Apply", difficulty: "Medium" },
  { id: "q3", stem: "Which pigment traps light energy?", type: "MCQ", concept: "Photosynthesis — Light Reaction", bloom: "Understand", difficulty: "Easy" },
  { id: "q4", stem: "Balance: H2 + O2 → H2O", type: "Short", concept: "Balancing Chemical Equations", bloom: "Analyze", difficulty: "Hard" },
  { id: "q5", stem: "Solve: 2x + 3 = 11", type: "MCQ", concept: "Solving Linear Equations", bloom: "Apply", difficulty: "Easy" },
  { id: "q6", stem: "True/False: -5 × -2 = 10", type: "T/F", concept: "Multiplication of Integers", bloom: "Remember", difficulty: "Easy" },
];

export const seedLectures: Row[] = [
  { id: "l1", title: "Integers — Number Line Basics", concept: "Addition of Integers", duration: "8m", status: "Published", views: 1420 },
  { id: "l2", title: "Photosynthesis Explained", concept: "Photosynthesis — Light Reaction", duration: "12m", status: "Published", views: 980 },
  { id: "l3", title: "Balancing Equations Step-by-Step", concept: "Balancing Chemical Equations", duration: "15m", status: "Draft", views: 0 },
  { id: "l4", title: "Solving Linear Equations", concept: "Solving Linear Equations", duration: "10m", status: "Published", views: 2210 },
  { id: "l5", title: "Fraction Word Problems", concept: "Word Problems on Fractions", duration: "11m", status: "Review", views: 12 },
];

export const seedTags: Row[] = [
  { id: "t1", name: "conceptual", color: "mint", usage: 145 },
  { id: "t2", name: "application", color: "coin", usage: 210 },
  { id: "t3", name: "tricky", color: "streak", usage: 64 },
  { id: "t4", name: "board-favourite", color: "xp", usage: 98 },
  { id: "t5", name: "diagram-based", color: "primary", usage: 41 },
];

export const seedBloom: Row[] = [
  { id: "bl1", level: "Remember", order: 1, description: "Recall facts and basic concepts", weightage: 10 },
  { id: "bl2", level: "Understand", order: 2, description: "Explain ideas or concepts", weightage: 20 },
  { id: "bl3", level: "Apply", order: 3, description: "Use information in new situations", weightage: 25 },
  { id: "bl4", level: "Analyze", order: 4, description: "Draw connections among ideas", weightage: 20 },
  { id: "bl5", level: "Evaluate", order: 5, description: "Justify a stand or decision", weightage: 15 },
  { id: "bl6", level: "Create", order: 6, description: "Produce new or original work", weightage: 10 },
];

export const seedStudents: Row[] = [
  
  { id: "u2", name: "Diya Patel", grade: 7, board: "CBSE", xp: 980, streak: 3, status: "Active" },
  { id: "u3", name: "Kabir Singh", grade: 10, board: "ICSE", xp: 2100, streak: 14, status: "Active" },
  { id: "u4", name: "Meera Iyer", grade: 8, board: "CBSE", xp: 640, streak: 0, status: "Paused" },
  { id: "u5", name: "Ryan Mathew", grade: 11, board: "IB", xp: 1780, streak: 5, status: "Active" },
];

export const seedReports: Row[] = [
  { id: "r1", name: "Weekly Progress — Grade 7", type: "Weekly", generated: "Mar 09, 2026", recipients: 214, status: "Sent" },
  { id: "r2", name: "Diagnostic Insights — CBSE", type: "Diagnostic", generated: "Mar 07, 2026", recipients: 502, status: "Sent" },
  { id: "r3", name: "Assessment Summary — Grade 10", type: "Assessment", generated: "Mar 05, 2026", recipients: 190, status: "Draft" },
  { id: "r4", name: "Parent WhatsApp Digest", type: "Parent", generated: "Mar 09, 2026", recipients: 640, status: "Queued" },
];

export const seedWaitlist: Row[] = [
  { id: "w1", item: "Class 9 Biology — Genetics", requestedBy: "Ms. Priya Rao", priority: "High", eta: "Mar 20", status: "In Progress" },
  { id: "w2", item: "IB Physics — Waves", requestedBy: "Content Team", priority: "Medium", eta: "Apr 05", status: "Queued" },
  { id: "w3", item: "CBSE Grade 6 — Civics Ch 3", requestedBy: "Admin", priority: "Low", eta: "Apr 15", status: "Queued" },
  { id: "w4", item: "ICSE Grade 10 — Trigonometry Boost", requestedBy: "Ms. Anita", priority: "High", eta: "Mar 25", status: "In Progress" },
  { id: "w5", item: "Voice Lecture — Photosynthesis", requestedBy: "Product", priority: "Medium", eta: "Apr 02", status: "Review" },
];

// Attempts flagged by the server-side speed-run / suspect-question
// validation (src/lib/diagnostic-validation.functions.ts). This is seed
// data only, same as every other admin screen — the real attempts are
// written to Supabase `diagnostic_attempts` by
// src/modules/diagnostic/attemptService.ts; wiring this screen to that
// table is a follow-up (see docs/phase-4-speed-run-validation.md).
export const seedFlaggedAttempts: Row[] = [
  { id: "fa1", student: "Kabir Singh", submittedAt: "Mar 09, 2026 4:12 PM", activeTime: "0m 41s", suspectCount: 38, totalQuestions: 40, status: "Invalid — Speed Run" },
  { id: "fa2", student: "Meera Iyer", submittedAt: "Mar 08, 2026 6:03 PM", activeTime: "9m 20s", suspectCount: 24, totalQuestions: 40, status: "Suspect — Needs Review" },
  { id: "fa3", student: "Ryan Mathew", submittedAt: "Mar 06, 2026 11:47 AM", activeTime: "2m 05s", suspectCount: 40, totalQuestions: 40, status: "Invalid — Speed Run" },
  { id: "fa4", student: "Diya Patel", submittedAt: "Mar 04, 2026 5:29 PM", activeTime: "10m 55s", suspectCount: 22, totalQuestions: 40, status: "Suspect — Needs Review" },
];

// Moderation rejections from the two AI teaching server functions
// (src/lib/lesson.functions.ts, src/lib/doubt.functions.ts). Seed data only,
// same as every other admin screen — the real events are written to
// Supabase `moderation_log` by src/modules/shared/moderationLog.ts and
// always console-logged regardless; wiring this screen to that table is a
// follow-up (see docs/phase-5-moderation-log.md).
export const seedModerationLog: Row[] = [
  { id: "ml1", timestamp: "Mar 09, 2026 2:14 PM", source: "doubt_input", reason: "self_harm", priority: "High", concept: "Linear Equations", detail: "Student input blocked before reaching the model" },
  { id: "ml2", timestamp: "Mar 08, 2026 5:47 PM", source: "doubt_output", reason: "contact_info", priority: "Normal", concept: "Photosynthesis", detail: "Model answer solicited contact info — swapped for fallback" },
  { id: "ml3", timestamp: "Mar 06, 2026 10:03 AM", source: "lesson", reason: "profanity", priority: "Normal", concept: "Force & Laws", detail: "Generated lesson text rejected — served catalog notes instead" },
  { id: "ml4", timestamp: "Mar 02, 2026 8:31 PM", source: "doubt_output", reason: "hallucinated_concept", priority: "Normal", concept: "Democracy & Civics", detail: "Model referenced a concept outside the taught curriculum" },
];
