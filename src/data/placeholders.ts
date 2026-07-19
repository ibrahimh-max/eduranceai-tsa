// PLACEHOLDER data. Replace with real syllabus/content later.
// Do not rely on these IDs in production flows.

import type {
  Concept,
  DiagnosticQuestion,
  Lecture,
  Student,
  Subject,
} from "@/types";

export const subjects: Subject[] = [
  { id: "science", name: "Science" },
  { id: "math", name: "Mathematics" },
];

export const concepts: Concept[] = [
  { id: "photosynthesis", name: "Photosynthesis", subjectId: "science" },
  { id: "motion", name: "Motion", subjectId: "science" },
  { id: "plant-growth", name: "Plant Growth", subjectId: "science" },
  { id: "simple-machines", name: "Simple Machines", subjectId: "science" },
  { id: "fractions", name: "Fractions", subjectId: "math" },
];

export const diagnosticQuestions: DiagnosticQuestion[] = [
  {
    id: "q1",
    conceptId: "photosynthesis",
    bloom: "remember",
    prompt: "Plants make food using…",
    choices: ["Sunlight", "Moonlight", "Wind", "Sound"],
    answerIndex: 0,
  },
  {
    id: "q2",
    conceptId: "motion",
    bloom: "apply",
    prompt: "Speed equals…",
    choices: ["Distance × Time", "Distance ÷ Time", "Time ÷ Distance", "Force × Mass"],
    answerIndex: 1,
  },
];

export const lectures: Lecture[] = [
  { id: "lec-photo", conceptId: "photosynthesis", title: "Photosynthesis basics", durationMin: 8 },
  { id: "lec-motion", conceptId: "motion", title: "Measuring motion", durationMin: 10 },
];

export const demoStudent: Student = {
  id: "stu-demo",
  name: "Student",
  board: "CBSE",
  grade: 7,
  parentPhone: "+91XXXXXXXXXX",
};

