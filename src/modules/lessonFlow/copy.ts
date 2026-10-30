// What the child sees at each step of the try ladder (see itemFlow).

export const LADDER_COPY = {
  /** After the first wrong try, when no targeted hint fits. */
  hint: (sayAs: string) => `Here's a hint: listen, then say "${sayAs}".`,
  /** Shown while Edu demonstrates, after the second wrong try. */
  demonstrating: "Listen to me first.",
  /** After the demonstration: the child repeats it. */
  repeat: (sayAs: string) => `Now you say it: "${sayAs}"`,
  /** After the third supported try. */
  later: "Good trying! We'll come back to this one later.",
  skip: "Skip for now",
  /** The item is being tried again right after a miss (never a silent repeat). */
  tryAgain: "Try again",
} as const;

/** The review block at the end of a lesson. The child is always told: the
 *  screen shows the label and Edu says the line, so going back over earlier
 *  letters never looks like random skipping. */
export const REVIEW_BLOCK_COPY = {
  label: "Quick review",
  eduLine: "Quick review! Let's go over a few we already know.",
} as const;
