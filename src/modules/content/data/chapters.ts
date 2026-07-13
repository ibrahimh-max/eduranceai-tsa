import type { Chapter } from "../types";

// Placeholder chapters. Grade 7 CBSE Science is fleshed out; other combos
// carry stub chapters so downstream code can iterate the full hierarchy.

export const chapters: Chapter[] = [
  // ---- Grade 7 · CBSE · Science ----
  {
    id: "ch-g7-cbse-sci-motion",
    name: "Measurement of Time and Motion",
    subjectId: "science",
    grade: 7,
    boardId: "CBSE",
    order: 1,
    summary: "How we measure time, distance and describe motion.",
  },
  {
    id: "ch-g7-cbse-sci-plants",
    name: "Life Processes in Plants",
    subjectId: "science",
    grade: 7,
    boardId: "CBSE",
    order: 2,
    summary: "Photosynthesis, transport, respiration and plant nutrition.",
  },
  {
    id: "ch-g7-cbse-sci-force",
    name: "Force and Motion",
    subjectId: "science",
    grade: 7,
    boardId: "CBSE",
    order: 3,
    summary: "Types of force, effects of force and simple machines.",
  },
  {
    id: "ch-g7-cbse-sci-heat",
    name: "Heat",
    subjectId: "science",
    grade: 7,
    boardId: "CBSE",
    order: 4,
    summary: "Temperature, heat transfer and everyday heat effects.",
  },
  {
    id: "ch-g7-cbse-sci-light",
    name: "Light",
    subjectId: "science",
    grade: 7,
    boardId: "CBSE",
    order: 5,
    summary: "Reflection, mirrors and the behaviour of light.",
  },

  // ---- Grade 7 · CBSE · Mathematics (stubs) ----
  {
    id: "ch-g7-cbse-math-fractions",
    name: "Fractions and Decimals",
    subjectId: "math",
    grade: 7,
    boardId: "CBSE",
    order: 1,
  },
  {
    id: "ch-g7-cbse-math-integers",
    name: "Integers",
    subjectId: "math",
    grade: 7,
    boardId: "CBSE",
    order: 2,
  },

  // ---- Grade 7 · CBSE · Social Science (stub) ----
  {
    id: "ch-g7-cbse-soc-environment",
    name: "Our Environment",
    subjectId: "social",
    grade: 7,
    boardId: "CBSE",
    order: 1,
  },
];
