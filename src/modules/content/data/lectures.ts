import type { Lecture } from "../types";

// Placeholder lectures. videoUrl is a stub — real video URLs plug in later.
const PLACEHOLDER_VIDEO = "https://placeholder.edurance.local/lectures";

export const lectures: Lecture[] = [
  {
    id: "lec-speed",
    conceptId: "cn-speed",
    title: "Understanding Speed",
    durationMin: 8,
    videoUrl: `${PLACEHOLDER_VIDEO}/speed.mp4`,
    learningOutcomes: [
      "Define speed in your own words",
      "Compute speed from distance and time",
      "Read speed off a real-world example",
    ],
  },
  {
    id: "lec-displacement",
    conceptId: "cn-displacement",
    title: "Distance vs Displacement",
    durationMin: 7,
    videoUrl: `${PLACEHOLDER_VIDEO}/displacement.mp4`,
    learningOutcomes: [
      "Contrast distance and displacement",
      "Identify when displacement is zero",
    ],
  },
  {
    id: "lec-acceleration",
    conceptId: "cn-acceleration",
    title: "What is Acceleration?",
    durationMin: 10,
    videoUrl: `${PLACEHOLDER_VIDEO}/acceleration.mp4`,
    learningOutcomes: [
      "Explain acceleration as change in velocity",
      "Spot acceleration in everyday motion",
    ],
  },
  {
    id: "lec-graphs",
    conceptId: "cn-motion-graphs",
    title: "Reading Motion Graphs",
    durationMin: 12,
    videoUrl: `${PLACEHOLDER_VIDEO}/graphs.mp4`,
    learningOutcomes: [
      "Interpret distance-time graphs",
      "Interpret velocity-time graphs",
    ],
  },
  {
    id: "lec-photosynthesis",
    conceptId: "cn-photosynthesis",
    title: "Photosynthesis Basics",
    durationMin: 9,
    videoUrl: `${PLACEHOLDER_VIDEO}/photosynthesis.mp4`,
    learningOutcomes: [
      "List the inputs and outputs of photosynthesis",
      "Explain the role of sunlight",
    ],
  },
  {
    id: "lec-transpiration",
    conceptId: "cn-transpiration",
    title: "Transpiration in Plants",
    durationMin: 6,
    videoUrl: `${PLACEHOLDER_VIDEO}/transpiration.mp4`,
    learningOutcomes: [
      "Describe transpiration",
      "State why transpiration matters for plants",
    ],
  },
  {
    id: "lec-plant-transport",
    conceptId: "cn-plant-transport",
    title: "Transport in Plants",
    durationMin: 8,
    videoUrl: `${PLACEHOLDER_VIDEO}/plant-transport.mp4`,
    learningOutcomes: [
      "Identify xylem and phloem",
      "Trace water and food movement",
    ],
  },
];
