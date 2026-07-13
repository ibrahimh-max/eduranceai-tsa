// Lesson content model + placeholder lessons.
// Real content (Canva backgrounds, expert-authored questions, teacher videos)
// will replace this later without touching the Teaching UI.

import type {
  DragItem,
  DropZone,
  FlipCard,
  Hotspot,
  MatchPair,
  OrderItem,
  SortBucket,
  SortItem,
} from "../interactions";

export type Activity =
  | {
      kind: "dragDrop";
      title: string;
      prompt: string;
      items: DragItem[];
      zones: DropZone[];
    }
  | {
      kind: "match";
      title: string;
      prompt: string;
      pairs: MatchPair[];
    }
  | {
      kind: "sort";
      title: string;
      prompt: string;
      items: SortItem[];
      buckets: SortBucket[];
    }
  | {
      kind: "order";
      title: string;
      prompt: string;
      items: OrderItem[];
    }
  | {
      kind: "cards";
      title: string;
      prompt: string;
      cards: FlipCard[];
    }
  | {
      kind: "hotspots";
      title: string;
      prompt: string;
      hotspots: Hotspot[];
      placeholderLabel?: string;
      bgGradient?: string;
    }
  | {
      kind: "simulation";
      title: string;
      /** Which built-in simulation to render. */
      sim: "motion" | "plant";
      prompt?: string;
    };

export interface Lesson {
  id: string;
  conceptId: string;
  conceptName: string;
  subject: string;
  learningObjective: string;
  keyTakeaways: string[];
  /** Tailwind gradient utility used behind the teacher video placeholder. */
  heroGradient: string;
  /** Human-readable placeholder label ("Canva asset goes here"). */
  heroPlaceholderLabel: string;
  activities: Activity[];
}

// ---------------- Placeholder lessons ----------------
export const lessons: Record<string, Lesson> = {
  time: {
    id: "lesson-time-motion",
    conceptId: "cn-speed",
    conceptName: "Measurement of Time and Motion",
    subject: "Science · Grade 7",
    learningObjective:
      "Understand how motion, time and speed connect — and calculate speed from distance and time.",
    keyTakeaways: [
      "Motion is a change in position over time.",
      "Speed = Distance ÷ Time.",
      "Time is measured in seconds, minutes and hours.",
      "Faster objects cover more distance in the same time.",
    ],
    heroGradient: "bg-gradient-to-br from-indigo-300 via-sky-300 to-cyan-200",
    heroPlaceholderLabel: "Teacher Video · Canva asset will replace this",
    activities: [
      {
        kind: "simulation",
        title: "Live simulation — pick a vehicle",
        sim: "motion",
        prompt: "Drag a vehicle onto the road, adjust speed and watch it move.",
      },
      {
        kind: "dragDrop",
        title: "Drag & drop — instruments of measurement",
        prompt: "Drop each tool into what it actually measures.",
        items: [
          { id: "i-stopwatch", label: "Stopwatch", emoji: "⏱️", correctZoneId: "z-time" },
          { id: "i-clock", label: "Wall clock", emoji: "🕒", correctZoneId: "z-time" },
          { id: "i-speedometer", label: "Speedometer", emoji: "🏎️", correctZoneId: "z-speed" },
          { id: "i-odometer", label: "Odometer", emoji: "🛣️", correctZoneId: "z-distance" },
          { id: "i-ruler", label: "Ruler", emoji: "📏", correctZoneId: "z-distance" },
        ],
        zones: [
          { id: "z-time", label: "Measures TIME" },
          { id: "z-speed", label: "Measures SPEED" },
          { id: "z-distance", label: "Measures DISTANCE" },
        ],
      },
      {
        kind: "match",
        title: "Match — units to what they measure",
        prompt: "Pair each unit on the left with what it measures on the right.",
        pairs: [
          { id: "p1", left: "Seconds", right: "Time", leftEmoji: "⏳" },
          { id: "p2", left: "Kilometres", right: "Distance", leftEmoji: "📐" },
          { id: "p3", left: "km/h", right: "Speed", leftEmoji: "💨" },
          { id: "p4", left: "Hours", right: "Longer time", leftEmoji: "🕰️" },
        ],
      },
      {
        kind: "sort",
        title: "Sort — fast vs slow",
        prompt: "Sort each mover into the correct speed bucket.",
        items: [
          { id: "s1", label: "Cheetah", emoji: "🐆", correctBucketId: "fast" },
          { id: "s2", label: "Snail", emoji: "🐌", correctBucketId: "slow" },
          { id: "s3", label: "Aeroplane", emoji: "✈️", correctBucketId: "fast" },
          { id: "s4", label: "Turtle", emoji: "🐢", correctBucketId: "slow" },
          { id: "s5", label: "Rocket", emoji: "🚀", correctBucketId: "fast" },
          { id: "s6", label: "Sloth", emoji: "🦥", correctBucketId: "slow" },
        ],
        buckets: [
          { id: "fast", label: "Fast movers", hint: "High speed" },
          { id: "slow", label: "Slow movers", hint: "Low speed" },
        ],
      },
      {
        kind: "order",
        title: "Order — from slowest to fastest",
        prompt: "Arrange these from the slowest to the fastest speed.",
        items: [
          { id: "o1", label: "Walking", correctOrder: 1, emoji: "🚶" },
          { id: "o2", label: "Cycling", correctOrder: 2, emoji: "🚲" },
          { id: "o3", label: "Car on highway", correctOrder: 3, emoji: "🚗" },
          { id: "o4", label: "Jet plane", correctOrder: 4, emoji: "✈️" },
        ],
      },
      {
        kind: "cards",
        title: "Flip cards — key formulas",
        prompt: "Tap each card to reveal the formula.",
        cards: [
          { id: "c1", front: "Speed", back: "Distance ÷ Time", frontEmoji: "💨" },
          { id: "c2", front: "Distance", back: "Speed × Time", frontEmoji: "📐" },
          { id: "c3", front: "Time", back: "Distance ÷ Speed", frontEmoji: "⏱️" },
        ],
      },
    ],
  },

  plants: {
    id: "lesson-life-plants",
    conceptId: "cn-photosynthesis",
    conceptName: "Life Processes in Plants",
    subject: "Science · Grade 7",
    learningObjective:
      "Learn how plants make food, transport water and breathe — and identify the parts that do each job.",
    keyTakeaways: [
      "Plants make food using sunlight, water and CO₂ — photosynthesis.",
      "Roots absorb water and minerals from the soil.",
      "Stems transport water up and food down.",
      "Leaves are the food factories of the plant.",
    ],
    heroGradient: "bg-gradient-to-br from-emerald-300 via-lime-200 to-teal-200",
    heroPlaceholderLabel: "Teacher Video · Canva asset will replace this",
    activities: [
      {
        kind: "simulation",
        title: "Live simulation — grow a plant",
        sim: "plant",
        prompt: "Play with sunlight, water and CO₂ and watch the plant respond.",
      },
      {
        kind: "hotspots",
        title: "Clickable — parts of a plant",
        prompt: "Tap each glowing spot to learn what that part of the plant does.",
        placeholderLabel: "Plant Diagram · Canva asset will replace this",
        bgGradient: "bg-gradient-to-b from-sky-200 via-emerald-100 to-amber-100",
        hotspots: [
          { id: "h-leaf", label: "Leaves", description: "Leaves capture sunlight and make food via photosynthesis.", x: 55, y: 25 },
          { id: "h-stem", label: "Stem", description: "The stem transports water up and food down the plant.", x: 50, y: 55 },
          { id: "h-root", label: "Roots", description: "Roots absorb water and minerals from the soil.", x: 45, y: 85 },
          { id: "h-flower", label: "Flower", description: "Flowers help the plant reproduce.", x: 72, y: 30 },
        ],
      },
      {
        kind: "dragDrop",
        title: "Drag & drop — inputs vs outputs of photosynthesis",
        prompt: "Drop each item into whether it goes IN or comes OUT of photosynthesis.",
        items: [
          { id: "p-sun", label: "Sunlight", emoji: "☀️", correctZoneId: "in" },
          { id: "p-water", label: "Water", emoji: "💧", correctZoneId: "in" },
          { id: "p-co2", label: "Carbon dioxide", emoji: "🫧", correctZoneId: "in" },
          { id: "p-glucose", label: "Glucose (food)", emoji: "🍬", correctZoneId: "out" },
          { id: "p-o2", label: "Oxygen", emoji: "🌬️", correctZoneId: "out" },
        ],
        zones: [
          { id: "in", label: "Inputs", hint: "Goes IN" },
          { id: "out", label: "Outputs", hint: "Comes OUT" },
        ],
      },
      {
        kind: "match",
        title: "Match — plant part to its job",
        prompt: "Pair each plant part with the job it does.",
        pairs: [
          { id: "m1", left: "Roots", right: "Absorb water", leftEmoji: "🌱" },
          { id: "m2", left: "Leaves", right: "Make food", leftEmoji: "🍃" },
          { id: "m3", left: "Stem", right: "Transport water", leftEmoji: "🌾" },
          { id: "m4", left: "Flower", right: "Reproduction", leftEmoji: "🌸" },
        ],
      },
      {
        kind: "order",
        title: "Order — how photosynthesis works",
        prompt: "Arrange the steps of photosynthesis in the correct order.",
        items: [
          { id: "st1", label: "Roots absorb water from soil", correctOrder: 1, emoji: "🌱" },
          { id: "st2", label: "Water travels up the stem to the leaves", correctOrder: 2, emoji: "💧" },
          { id: "st3", label: "Leaves trap sunlight and take in CO₂", correctOrder: 3, emoji: "☀️" },
          { id: "st4", label: "Plant makes glucose and releases oxygen", correctOrder: 4, emoji: "🍬" },
        ],
      },
      {
        kind: "cards",
        title: "Flip cards — plant vocabulary",
        prompt: "Flip each card to learn the meaning.",
        cards: [
          { id: "cc1", front: "Photosynthesis", back: "How plants make food using sunlight, water and CO₂.", frontEmoji: "☀️" },
          { id: "cc2", front: "Transpiration", back: "Water evaporating from leaves.", frontEmoji: "💦" },
          { id: "cc3", front: "Chlorophyll", back: "Green pigment in leaves that captures sunlight.", frontEmoji: "🍃" },
        ],
      },
    ],
  },
};

export function getLesson(topic: "time" | "plants"): Lesson {
  return lessons[topic];
}
