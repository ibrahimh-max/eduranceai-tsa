// Edu's pose registry — plain data, deliberately separate from the
// <EduAvatar /> component so non-avatar renderers (the learner scene's
// EduCharacter) read the same single source of truth without depending on
// a React component module. EduAvatar re-exports everything here, so every
// existing `import { type EduExpression } from "@/components/EduAvatar"`
// keeps working unchanged.
//
// Edu is never sad or disappointed — there is no "sad" pose in the
// registry on purpose, and nothing here may ever point at edu-sad.png.jpg.

export type EduExpression =
  | "happy"
  | "thinking"
  | "idea"
  | "focused"
  | "excited"
  | "greatjob"
  | "confused"
  | "awesome"
  | "solve"
  | "wave"
  | "study"
  | "reading"
  // Character states for the learner scene (see
  // modules/eduTutor/decideExpression.ts's eduStateForPhase). Backed by the
  // semantically-named pose set under public/edu/ that shipped unused.
  | "talking"
  | "idle"
  | "pointing"
  | "encouraging"
  | "listening"
  | "celebrating"
  | "waiting"
  | "helping";

export const EDU_FALLBACK_FILE = "edu-happy.png.jpg";

/** expression -> filename under public/edu/. Filenames are the literal names
 *  of the shipped artwork — the older set carries a ".png.jpg" suffix, and
 *  the registry must match what is on disk, not what a pose is nominally
 *  called. There is no "focused" artwork, so that pose borrows the studying
 *  image. There is no dedicated listening artwork either; "listening" uses
 *  the attentive hand-by-the-ear "wondering" pose. */
export const EDU_REGISTRY: Record<EduExpression, string> = {
  happy: "edu-happy.png.jpg",
  thinking: "edu-thinking.png.jpg",
  idea: "edu-idea.png.jpg",
  focused: "edu-study.png.jpg",
  excited: "edu-excited.png.jpg",
  greatjob: "edu-greatjob.png.jpg",
  confused: "edu-confused.png.jpg",
  awesome: "edu-awesome.png.jpg",
  solve: "edu-solving.png.jpg",
  wave: "edu-wave.png.jpg",
  study: "edu-study.png.jpg",
  reading: "edu-reading.png.jpg",
  talking: "greeting.jpeg",
  idle: "resting.jpeg",
  pointing: "reading.jpeg",
  encouraging: "encouraging.jpeg",
  listening: "wondering.jpeg",
  celebrating: "celebrating.jpeg",
  waiting: "waving.jpeg",
  helping: "practicing.jpeg",
};

/** Exported for the registry test, which asserts every pose resolves to a
 *  file that actually ships. A missing file silently degrades to the fallback
 *  at runtime, which is how the whole registry drifted out of sync before. */
export const EDU_ARTWORK = { registry: EDU_REGISTRY, fallback: EDU_FALLBACK_FILE } as const;

export function eduArtworkSrc(expression: EduExpression): string {
  return `/edu/${EDU_REGISTRY[expression] ?? EDU_FALLBACK_FILE}`;
}
