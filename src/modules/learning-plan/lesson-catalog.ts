// Lesson catalog — maps diagnostic topics to demo-ready lesson content.
// Each entry powers one queue item and the Teaching Screen (title, embedded
// video, notes, reflection). Math entries are flagged coming-soon.

import type { DiagnosticSubject } from "@/data/diagnostics";

export interface CatalogLesson {
  /** Stable slug used in the URL (?lecture=<id>). */
  id: string;
  subjectId: DiagnosticSubject;
  subject: string;
  concept: string;
  title: string;
  videoUrl: string; // YouTube embed URL
  notes: string[];
  reflectionPrompt: string;
  comingSoon?: boolean;
}

// Fallback for topics we haven't authored yet — still gives a valid lesson.
const FALLBACK_VIDEO = "https://www.youtube.com/embed/wo_e0EvEZn8";

function slug(subject: DiagnosticSubject, topic: string): string {
  return `${subject}-${topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`;
}

const SCIENCE: Record<string, Omit<CatalogLesson, "id" | "subjectId" | "subject" | "concept">> = {
  Motion: {
    title: "Motion, Speed and Time",
    videoUrl: "https://www.youtube.com/embed/oRQxLQEshBc",
    notes: [
      "Motion is a change in position of an object with respect to time.",
      "Speed = Distance ÷ Time. Its SI unit is metre per second (m/s).",
      "Uniform motion means equal distance in equal intervals of time.",
      "A distance-time graph is a straight line for uniform motion.",
    ],
    reflectionPrompt: "In your own words, what is the difference between speed and velocity?",
  },
  "Force & Laws": {
    title: "Force and Laws of Motion",
    videoUrl: "https://www.youtube.com/embed/kKKM8Y-u7ds",
    notes: [
      "A force is a push or pull that can change an object's state of motion.",
      "Newton's First Law: an object stays at rest or in uniform motion unless a force acts on it.",
      "Newton's Second Law: Force = mass × acceleration (F = ma).",
      "Newton's Third Law: every action has an equal and opposite reaction.",
    ],
    reflectionPrompt: "Give one everyday example that shows Newton's Third Law.",
  },
  Electricity: {
    title: "Electric Current and Circuits",
    videoUrl: "https://www.youtube.com/embed/mc979OhitAg",
    notes: [
      "Electric current is the flow of electric charge, measured in amperes (A).",
      "Voltage is the energy per unit charge, measured in volts (V).",
      "Ohm's Law: V = I × R.",
      "A closed circuit is required for current to flow.",
    ],
    reflectionPrompt: "Why does a bulb glow when connected in a closed circuit?",
  },
  Magnetism: {
    title: "Magnets and Magnetic Fields",
    videoUrl: "https://www.youtube.com/embed/hFAOXdXZ5TM",
    notes: [
      "A magnet has two poles: north and south.",
      "Like poles repel, unlike poles attract.",
      "Magnetic field lines run from north to south outside the magnet.",
      "A compass needle aligns with Earth's magnetic field.",
    ],
    reflectionPrompt: "Why does a compass always point north?",
  },
  Light: {
    title: "Light — Reflection and Refraction",
    videoUrl: "https://www.youtube.com/embed/-Y15uP8JHYo",
    notes: [
      "Light travels in straight lines called rays.",
      "Reflection: angle of incidence = angle of reflection.",
      "Refraction is the bending of light when it moves between media.",
      "Convex lenses converge light; concave lenses diverge it.",
    ],
    reflectionPrompt: "Why does a pencil appear bent when placed in a glass of water?",
  },
  "Heat & Sound": {
    title: "Heat and Sound",
    videoUrl: "https://www.youtube.com/embed/TDsvGkTIUdc",
    notes: [
      "Heat flows from a hotter body to a cooler body until they reach the same temperature.",
      "Temperature is measured in degrees Celsius (°C) or Kelvin (K).",
      "Sound is produced by vibrating objects and needs a medium to travel.",
      "Pitch depends on frequency; loudness depends on amplitude.",
    ],
    reflectionPrompt: "Why can't sound travel through outer space?",
  },
  Plants: {
    title: "Life Processes in Plants",
    videoUrl: "https://www.youtube.com/embed/UPBMG5EYydo",
    notes: [
      "Plants make food through photosynthesis using sunlight, water and CO₂.",
      "Chlorophyll in the leaves absorbs sunlight for photosynthesis.",
      "Roots absorb water and minerals from the soil.",
      "Xylem transports water upward; phloem transports food.",
    ],
    reflectionPrompt: "What would happen to a plant kept in a dark room for a week?",
  },
  "Human Body": {
    title: "The Human Body — Key Systems",
    videoUrl: "https://www.youtube.com/embed/Ae4MadKPJC0",
    notes: [
      "The heart pumps blood through arteries and veins.",
      "Lungs exchange oxygen and carbon dioxide with the blood.",
      "The digestive system breaks food into nutrients the body can absorb.",
      "The nervous system carries signals between the brain and the body.",
    ],
    reflectionPrompt: "Name two organs that work together during breathing.",
  },
  "Living Organisms": {
    title: "Cells and Living Organisms",
    videoUrl: "https://www.youtube.com/embed/8IlzKri08kk",
    notes: [
      "The cell is the basic structural and functional unit of life.",
      "Plant cells have a cell wall and chloroplasts; animal cells do not.",
      "Organisms are classified as prokaryotes or eukaryotes.",
      "Living things grow, respire, reproduce and respond to stimuli.",
    ],
    reflectionPrompt: "List two ways a plant cell differs from an animal cell.",
  },
  Matter: {
    title: "States and Nature of Matter",
    videoUrl: "https://www.youtube.com/embed/qMSNsSHR3vs",
    notes: [
      "Matter exists in three common states: solid, liquid and gas.",
      "The particles of matter are always in motion.",
      "Elements are made of one type of atom; compounds are made of two or more.",
      "A mixture contains substances that are not chemically combined.",
    ],
    reflectionPrompt: "Why does ice float on water?",
  },
  Chemistry: {
    title: "Acids, Bases and Chemical Reactions",
    videoUrl: "https://www.youtube.com/embed/D3pyO0Xs5PA",
    notes: [
      "Acids turn blue litmus red; bases turn red litmus blue.",
      "The pH scale runs from 0 (strong acid) to 14 (strong base).",
      "A neutralisation reaction produces salt and water.",
      "Reactions are represented by balanced chemical equations.",
    ],
    reflectionPrompt: "Why do we add baking soda when we have an acidic stomach?",
  },
  Environment: {
    title: "Environment and Ecosystems",
    videoUrl: "https://www.youtube.com/embed/sGP-nrb-fjs",
    notes: [
      "An ecosystem is a community of living things interacting with their environment.",
      "Producers, consumers and decomposers form the food chain.",
      "Pollution damages air, water and soil quality.",
      "Reducing, reusing and recycling protect the environment.",
    ],
    reflectionPrompt: "How does deforestation affect the water cycle?",
  },
};

const SOCIAL: Record<string, Omit<CatalogLesson, "id" | "subjectId" | "subject" | "concept">> = {
  History: {
    title: "Understanding History",
    videoUrl: "https://www.youtube.com/embed/Yocja_N5s1I",
    notes: [
      "History is the study of the human past through evidence.",
      "Primary sources are first-hand records; secondary sources interpret them.",
      "Empires such as the Mauryas and Mughals shaped South Asia.",
      "Colonial rule ended for India in 1947 after decades of struggle.",
    ],
    reflectionPrompt: "Why is it important to study history?",
  },
  Geography: {
    title: "Physical and Human Geography",
    videoUrl: "https://www.youtube.com/embed/0K_2Q5nbwbg",
    notes: [
      "Geography studies the Earth's landscapes, people and environments.",
      "Latitude and longitude form a grid for locating places.",
      "Landforms include mountains, plateaus and plains.",
      "The monsoon shapes climate and agriculture in South Asia.",
    ],
    reflectionPrompt: "How does climate influence the food people eat in a region?",
  },
  "Democracy & Civics": {
    title: "Democracy and the Constitution",
    videoUrl: "https://www.youtube.com/embed/9G5UeSlL9Vk",
    notes: [
      "Democracy is a form of government where citizens elect their leaders.",
      "The Constitution of India came into force on 26 January 1950.",
      "Fundamental Rights protect citizens from arbitrary state action.",
      "Free and fair elections are the backbone of a democracy.",
    ],
    reflectionPrompt: "Why is the right to vote important for a democracy?",
  },
  Economics: {
    title: "Introduction to Economics",
    videoUrl: "https://www.youtube.com/embed/3ez10ADR_gM",
    notes: [
      "Economics studies how societies use scarce resources.",
      "Producers make goods and services; consumers use them.",
      "Markets bring buyers and sellers together to exchange goods.",
      "Income, savings and investment shape economic growth.",
    ],
    reflectionPrompt: "Give one example of a scarce resource in your daily life.",
  },
  "Society & Culture": {
    title: "Society, Culture and Community",
    videoUrl: "https://www.youtube.com/embed/8suz-XLl1XM",
    notes: [
      "Culture includes language, food, festivals and traditions.",
      "Societies are shaped by family, community and shared beliefs.",
      "Diversity strengthens a society when everyone is treated equally.",
      "Discrimination weakens communities and must be addressed.",
    ],
    reflectionPrompt: "Name one tradition from your family that is important to you.",
  },
};

function makeMathsLesson(topic: string): Omit<CatalogLesson, "id" | "subjectId" | "subject" | "concept"> {
  return {
    title: `${topic} — Coming Soon`,
    videoUrl: "",
    notes: [],
    reflectionPrompt: "",
    comingSoon: true,
  };
}

export function lookupLesson(
  subjectId: DiagnosticSubject,
  topic: string,
): Omit<CatalogLesson, "id" | "subjectId" | "subject" | "concept"> {
  if (subjectId === "maths") return makeMathsLesson(topic);
  if (subjectId === "science") {
    return (
      SCIENCE[topic] ?? {
        title: `${topic} — Science Foundations`,
        videoUrl: FALLBACK_VIDEO,
        notes: [
          `We'll build up ${topic} from the basics.`,
          "Watch the short lesson, then read the key ideas below.",
          "Use the AI Doubt Box on the right whenever something is unclear.",
        ],
        reflectionPrompt: `What was one new thing you learned about ${topic}?`,
      }
    );
  }
  return (
    SOCIAL[topic] ?? {
      title: `${topic} — Social Studies`,
      videoUrl: FALLBACK_VIDEO,
      notes: [
        `We'll cover ${topic} in this short lesson.`,
        "Watch the video, then read the key points.",
        "Ask any doubts to your AI teacher on the right.",
      ],
      reflectionPrompt: `What did you find most interesting about ${topic}?`,
    }
  );
}

const SUBJECT_LABEL: Record<DiagnosticSubject, string> = {
  maths: "Mathematics",
  science: "Science",
  social: "Social Studies",
};

export function buildCatalogLesson(
  subjectId: DiagnosticSubject,
  topic: string,
): CatalogLesson {
  const base = lookupLesson(subjectId, topic);
  return {
    id: slug(subjectId, topic),
    subjectId,
    subject: SUBJECT_LABEL[subjectId],
    concept: topic,
    ...base,
  };
}
