// Learning Canvas content — progressively revealed lesson document.
//
// Each block is anchored to a narration segment index (from narration.ts).
// As the AI Teacher narrates, blocks with revealAt <= currentSegmentIdx
// become visible. Everything is placeholder content — a future backend can
// swap the block list without any UI change.

export type CanvasBlock =
  | { kind: "heading"; text: string; eyebrow?: string; revealAt: number }
  | { kind: "subheading"; text: string; revealAt: number }
  | {
      kind: "paragraph";
      text: string;
      revealAt: number;
      highlights?: string[];
    }
  | {
      kind: "definition";
      term: string;
      text: string;
      revealAt: number;
    }
  | {
      kind: "example";
      title?: string;
      text: string;
      revealAt: number;
    }
  | {
      kind: "callout";
      variant: "tip" | "note";
      title: string;
      text: string;
      revealAt: number;
    }
  | { kind: "formula"; expr: string; caption?: string; revealAt: number }
  | { kind: "bullets"; title?: string; items: string[]; revealAt: number }
  | {
      kind: "keywords";
      items: { term: string; def: string }[];
      revealAt: number;
    }
  | {
      kind: "table";
      caption?: string;
      headers: string[];
      rows: string[][];
      revealAt: number;
    }
  | {
      kind: "diagram";
      caption: string;
      label: string;
      gradient: string;
      revealAt: number;
    }
  | {
      kind: "image";
      caption: string;
      alt: string;
      /** Placeholder gradient used until a real asset is wired in. */
      gradient: string;
      /** Optional badge shown on the image, e.g. "Fig. 1". */
      badge?: string;
      revealAt: number;
    }
  | {
      kind: "takeaway";
      text: string;
      revealAt: number;
    }
  | {
      kind: "summary";
      title?: string;
      items: string[];
      revealAt: number;
    };

export type CanvasTopic = "time" | "plants";

const time: CanvasBlock[] = [
  {
    kind: "heading",
    eyebrow: "Chapter · Physics",
    text: "Measurement of Time & Motion",
    revealAt: 0,
  },
  {
    kind: "paragraph",
    text:
      "Motion is one of the most fundamental ideas in physics. Every moving object — a rolling ball, a walking person, a spinning planet — is described by the same three quantities: distance, time, and speed.",
    revealAt: 0,
    highlights: ["distance", "time", "speed"],
  },
  {
    kind: "definition",
    term: "Motion",
    text:
      "An object is in motion when its position changes with respect to a reference point over a period of time.",
    revealAt: 1,
  },
  {
    kind: "image",
    alt: "A car moving along a road from point A to point B.",
    caption: "A car moving from point A to point B — position changes with time.",
    badge: "Fig. 1",
    gradient:
      "bg-[radial-gradient(circle_at_20%_60%,theme(colors.sky.200),transparent_55%),radial-gradient(circle_at_80%_40%,theme(colors.emerald.200),transparent_60%),linear-gradient(180deg,theme(colors.slate.50),theme(colors.sky.50))]",
    revealAt: 2,
  },
  { kind: "subheading", text: "Measuring what moves", revealAt: 3 },
  {
    kind: "paragraph",
    text:
      "Each aspect of motion has its own instrument. You use a clock for time, a ruler for distance, and a speedometer for speed. These tools translate physical reality into numbers we can compare.",
    revealAt: 3,
    highlights: ["clock", "ruler", "speedometer"],
  },
  {
    kind: "table",
    caption: "Common instruments and what they measure.",
    headers: ["Instrument", "Measures", "Typical unit"],
    rows: [
      ["Stopwatch", "Time", "seconds"],
      ["Odometer", "Distance", "kilometres"],
      ["Speedometer", "Speed", "km/h"],
    ],
    revealAt: 4,
  },
  { kind: "subheading", text: "Units — the language of measurement", revealAt: 5 },
  {
    kind: "paragraph",
    text:
      'A number by itself means nothing. Saying "the car travelled 100" is meaningless — 100 what? Units give measurements meaning and let us compare across situations.',
    revealAt: 5,
  },
  {
    kind: "keywords",
    items: [
      { term: "Second", def: "SI unit of time — one tick of a stopwatch." },
      { term: "Metre", def: "SI unit of distance — roughly one long stride." },
      { term: "km/h", def: "Kilometres per hour — how far you travel in one hour." },
    ],
    revealAt: 6,
  },
  { kind: "subheading", text: "Fast vs slow — comparing motion", revealAt: 7 },
  {
    kind: "paragraph",
    text:
      "Speed tells us how quickly an object covers ground. A cheetah covers a football field in about 3 seconds, while a snail takes hours to cross a footpath. Same distance — very different speeds.",
    revealAt: 7,
  },
  {
    kind: "example",
    title: "Real-world example",
    text:
      "A commercial airplane cruises at about 900 km/h. That means in a single hour it covers the distance from Mumbai to Bengaluru.",
    revealAt: 8,
  },
  {
    kind: "takeaway",
    text: "Speed is nothing more than distance shared out across time.",
    revealAt: 9,
  },
  { kind: "subheading", text: "The golden formula", revealAt: 10 },
  {
    kind: "formula",
    expr: "Speed  =  Distance  ÷  Time",
    caption: "The single most important relation in this chapter.",
    revealAt: 10,
  },
  {
    kind: "bullets",
    title: "Rearranged forms",
    items: [
      "Distance = Speed × Time",
      "Time = Distance ÷ Speed",
      "If Speed doubles and Time stays the same, Distance doubles.",
    ],
    revealAt: 11,
  },
  {
    kind: "callout",
    variant: "tip",
    title: "Study tip",
    text:
      "Picture a triangle — Distance on top, Speed and Time at the bottom. Cover the quantity you want to find; the remaining two show you the operation.",
    revealAt: 11,
  },
  {
    kind: "summary",
    title: "What you've learned",
    items: [
      "Motion is a change of position over time.",
      "Time, distance and speed each have their own instruments and units.",
      "Speed = Distance ÷ Time — and the same triangle rearranges to find any of the three.",
      "Comparing speeds lets us say how fast or slow something moves.",
    ],
    revealAt: 12,
  },
];

const plants: CanvasBlock[] = [
  {
    kind: "heading",
    eyebrow: "Chapter · Biology",
    text: "Life Processes in Plants",
    revealAt: 0,
  },
  {
    kind: "paragraph",
    text:
      "Plants are the only living things on Earth that make their own food. They quietly power almost every ecosystem — including the one that keeps us alive.",
    revealAt: 0,
    highlights: ["make their own food"],
  },
  {
    kind: "definition",
    term: "Photosynthesis",
    text:
      "The process by which green plants use sunlight, water and carbon dioxide to produce glucose (food) and release oxygen.",
    revealAt: 1,
  },
  {
    kind: "formula",
    expr: "6 CO₂  +  6 H₂O  →  C₆H₁₂O₆  +  6 O₂",
    caption: "The chemical equation of photosynthesis.",
    revealAt: 2,
  },
  { kind: "subheading", text: "Parts of a plant, and what they do", revealAt: 3 },
  {
    kind: "image",
    alt: "Diagram of a plant showing roots, stem, leaves and flower.",
    caption: "Every part of a plant plays a specialized role.",
    badge: "Fig. 1",
    gradient:
      "bg-[radial-gradient(circle_at_50%_20%,theme(colors.amber.100),transparent_45%),radial-gradient(circle_at_50%_80%,theme(colors.emerald.200),transparent_55%),linear-gradient(180deg,theme(colors.sky.50),theme(colors.emerald.50))]",
    revealAt: 3,
  },
  {
    kind: "table",
    caption: "Plant parts and their functions.",
    headers: ["Part", "Function"],
    rows: [
      ["Roots", "Anchor the plant and absorb water + minerals"],
      ["Stem", "Transports water up, food down"],
      ["Leaves", "Make food via photosynthesis"],
      ["Flower", "Reproduction"],
    ],
    revealAt: 4,
  },
  { kind: "subheading", text: "Inputs and outputs", revealAt: 5 },
  {
    kind: "paragraph",
    text:
      "Think of a leaf as a tiny food factory. It takes in three raw materials and produces two useful outputs.",
    revealAt: 5,
  },
  {
    kind: "bullets",
    title: "In → Out",
    items: [
      "Inputs: sunlight, water (H₂O), carbon dioxide (CO₂)",
      "Outputs: glucose (C₆H₁₂O₆), oxygen (O₂)",
      "The oxygen you're breathing right now was produced by a leaf somewhere.",
    ],
    revealAt: 6,
  },
  {
    kind: "takeaway",
    text: "A leaf is a solar-powered kitchen — sunlight in, food and oxygen out.",
    revealAt: 6,
  },
  { kind: "subheading", text: "Key vocabulary", revealAt: 7 },
  {
    kind: "keywords",
    items: [
      { term: "Chlorophyll", def: "Green pigment in leaves that traps sunlight." },
      { term: "Transpiration", def: "Water evaporating from leaves into the air." },
      { term: "Stomata", def: "Tiny pores on leaves that exchange gases." },
    ],
    revealAt: 7,
  },
  {
    kind: "example",
    title: "Real-world example",
    text:
      "A single mature tree can release enough oxygen in a day to support two adults. Rainforests are literally the lungs of our planet.",
    revealAt: 8,
  },
  { kind: "subheading", text: "The full journey", revealAt: 9 },
  {
    kind: "bullets",
    title: "How a plant feeds itself, step by step",
    items: [
      "Roots absorb water and minerals from the soil.",
      "Water travels up through the stem to the leaves.",
      "Leaves take in CO₂ from the air and trap sunlight.",
      "Chlorophyll converts these into glucose + oxygen.",
      "Oxygen is released; glucose is stored or transported.",
    ],
    revealAt: 9,
  },
  {
    kind: "callout",
    variant: "note",
    title: "Why this matters",
    text:
      "Photosynthesis is the reason there is life on land. Every animal, including us, depends on it — either directly (eating plants) or indirectly (eating things that eat plants).",
    revealAt: 10,
  },
  {
    kind: "summary",
    title: "What you've learned",
    items: [
      "Plants make their own food through photosynthesis.",
      "Roots, stem, leaves and flower each play a distinct role.",
      "Sunlight + water + CO₂ → glucose + oxygen.",
      "Chlorophyll traps light; stomata handle gas exchange; transpiration moves water.",
    ],
    revealAt: 10,
  },
];

const canvases: Record<CanvasTopic, CanvasBlock[]> = { time, plants };

export function getCanvas(topic: CanvasTopic): CanvasBlock[] {
  return canvases[topic];
}
