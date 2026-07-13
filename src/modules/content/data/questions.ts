import type { Question } from "../types";

// Placeholder question bank. Every question is tagged by conceptId + Bloom level.
// Covers all seven QuestionType variants so downstream engines can render each.

export const questions: Question[] = [
  // ---------- Speed (mcq) ----------
  {
    id: "q-speed-01",
    conceptId: "cn-speed",
    bloom: "remember",
    difficulty: "easy",
    type: "mcq",
    estimatedTimeSec: 25,
    prompt: "Speed is defined as…",
    options: [
      { id: "a", text: "Distance × Time" },
      { id: "b", text: "Distance ÷ Time" },
      { id: "c", text: "Time ÷ Distance" },
      { id: "d", text: "Force × Mass" },
    ],
    correctAnswer: "b",
    explanation: "Speed = distance ÷ time.",
  },
  {
    id: "q-speed-02",
    conceptId: "cn-speed",
    bloom: "apply",
    difficulty: "medium",
    type: "mcq",
    estimatedTimeSec: 40,
    prompt: "A car covers 120 km in 2 hours. Its speed is:",
    options: [
      { id: "a", text: "30 km/h" },
      { id: "b", text: "60 km/h" },
      { id: "c", text: "120 km/h" },
      { id: "d", text: "240 km/h" },
    ],
    correctAnswer: "b",
    explanation: "120 ÷ 2 = 60 km/h.",
  },

  // ---------- Displacement (true/false) ----------
  {
    id: "q-disp-01",
    conceptId: "cn-displacement",
    bloom: "understand",
    difficulty: "easy",
    type: "true_false",
    estimatedTimeSec: 20,
    prompt: "Displacement can be zero even when distance is not zero.",
    options: [
      { id: "t", text: "True" },
      { id: "f", text: "False" },
    ],
    correctAnswer: "t",
    explanation:
      "If the object returns to its start, displacement is 0 even though it travelled some distance.",
  },

  // ---------- Units (mcq) ----------
  {
    id: "q-units-01",
    conceptId: "cn-units",
    bloom: "remember",
    difficulty: "easy",
    type: "mcq",
    estimatedTimeSec: 20,
    prompt: "The SI unit of time is:",
    options: [
      { id: "a", text: "Metre" },
      { id: "b", text: "Second" },
      { id: "c", text: "Kilogram" },
      { id: "d", text: "Hertz" },
    ],
    correctAnswer: "b",
    explanation: "The second (s) is the SI unit of time.",
  },

  // ---------- Motion graphs (image) ----------
  {
    id: "q-graph-01",
    conceptId: "cn-motion-graphs",
    bloom: "analyze",
    difficulty: "hard",
    type: "image",
    estimatedTimeSec: 60,
    prompt:
      "Look at the distance-time graph. Which section shows the object at rest?",
    options: [
      { id: "a", text: "Segment A (rising line)" },
      { id: "b", text: "Segment B (flat line)" },
      { id: "c", text: "Segment C (falling line)" },
    ],
    correctAnswer: "b",
    explanation: "A flat distance-time line means distance is not changing.",
  },

  // ---------- Photosynthesis (mcq + drag/drop) ----------
  {
    id: "q-photo-01",
    conceptId: "cn-photosynthesis",
    bloom: "remember",
    difficulty: "easy",
    type: "mcq",
    estimatedTimeSec: 25,
    prompt: "Plants make food using…",
    options: [
      { id: "a", text: "Sunlight" },
      { id: "b", text: "Moonlight" },
      { id: "c", text: "Wind" },
      { id: "d", text: "Sound" },
    ],
    correctAnswer: "a",
    explanation:
      "Photosynthesis uses sunlight energy to convert water and CO₂ into food.",
  },
  {
    id: "q-photo-02",
    conceptId: "cn-photosynthesis",
    bloom: "apply",
    difficulty: "medium",
    type: "drag_drop",
    estimatedTimeSec: 60,
    prompt: "Drag the ingredients of photosynthesis into the leaf.",
    options: [
      { id: "sun", text: "Sunlight" },
      { id: "water", text: "Water" },
      { id: "co2", text: "Carbon dioxide" },
      { id: "sugar", text: "Sugar" },
    ],
    correctAnswer: ["sun", "water", "co2"],
    explanation:
      "Sunlight, water and CO₂ are the inputs; sugar (glucose) is the output.",
  },

  // ---------- Plant transport (match) ----------
  {
    id: "q-transport-01",
    conceptId: "cn-plant-transport",
    bloom: "understand",
    difficulty: "medium",
    type: "match",
    estimatedTimeSec: 60,
    prompt: "Match each tissue to what it transports.",
    options: [
      { id: "xylem", text: "Xylem" },
      { id: "phloem", text: "Phloem" },
      { id: "water", text: "Water & minerals" },
      { id: "food", text: "Food (sugars)" },
    ],
    correctAnswer: { xylem: "water", phloem: "food" },
    explanation: "Xylem carries water; phloem carries food.",
  },

  // ---------- Motion (order sequence) ----------
  {
    id: "q-motion-order-01",
    conceptId: "cn-acceleration",
    bloom: "understand",
    difficulty: "medium",
    type: "order",
    estimatedTimeSec: 45,
    prompt: "Order these states of a car from slowest to fastest change:",
    options: [
      { id: "rest", text: "At rest" },
      { id: "steady", text: "Steady speed" },
      { id: "accel", text: "Accelerating" },
    ],
    correctAnswer: ["rest", "steady", "accel"],
    explanation:
      "Rest has no motion, steady speed is constant, acceleration is change in velocity.",
  },

  // ---------- Simple machines (sorting) ----------
  {
    id: "q-machines-01",
    conceptId: "cn-simple-machines",
    bloom: "apply",
    difficulty: "medium",
    type: "sort",
    estimatedTimeSec: 50,
    prompt: "Sort these tools into the correct simple-machine family.",
    options: [
      { id: "seesaw", text: "See-saw" },
      { id: "ramp", text: "Ramp" },
      { id: "flagpulley", text: "Flag pulley" },
    ],
    correctAnswer: ["seesaw", "ramp", "flagpulley"],
    explanation:
      "See-saw = lever, ramp = inclined plane, flag pulley = pulley.",
  },
];
