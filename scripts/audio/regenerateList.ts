// Clips to make again with Edu's voice (ElevenLabs), with how each should be
// SAID. Reported on the Samsung test (pronunciation or noise you can hear but
// a script cannot measure), plus the new lines from this round. Each gets
// REGEN_VARIANTS takes to choose from by ear (scripts/build-audition.ts).
// A clip that still fails the measured checks after the local fix is added
// by scripts/regenerate-clips.ts from docs/audio/clip-report.json.

export const REGEN_VARIANTS = 3;

export interface RegenEntry {
  /** File under public/audio/. */
  file: string;
  /** Exactly what the voice is asked to say. */
  say: string;
  why: string;
}

export const REGENERATE: readonly RegenEntry[] = [
  { file: "letter-h.mp3", say: "Aitch", why: "letter H: poor pronunciation (reported)" },
  { file: "letter-k.mp3", say: "Kay", why: "letter K: poor pronunciation (reported)" },
  { file: "letter-o.mp3", say: "Oh", why: "letter O: poor pronunciation (reported)" },
  { file: "letter-p.mp3", say: "Pee", why: "letter P: poor pronunciation (reported)" },
  { file: "letter-y.mp3", say: "Why", why: "letter Y: poor pronunciation and background noise (reported)" },
  { file: "letter-v.mp3", say: "Vee", why: "letter V: background noise (reported)" },
  { file: "letter-w.mp3", say: "Double-you", why: "letter W: background noise (reported)" },
  { file: "letter-x.mp3", say: "Ex", why: "letter X: background noise (reported)" },
  { file: "number-4.mp3", say: "four", why: "number 4: silent or dead (reported; measured 6-8 dB quieter than the others)" },
  { file: "math-number-4.mp3", say: "four", why: "number 4 in Math: silent or dead (reported)" },
  { file: "number-5.mp3", say: "five", why: "number 5: sounds wrong (reported)" },
  { file: "math-number-5.mp3", say: "five", why: "number 5 in Math: sounds wrong (reported)" },
  { file: "math-number-10.mp3", say: "ten", why: "number 10: poor (reported)" },
  { file: "math-number-13.mp3", say: "thirteen", why: "number 13: poor (reported)" },
  {
    file: "edu-come-back-later-01.mp3",
    say: "Good trying! We'll come back to this one later.",
    why: "new line (G2): after the third supported try",
  },
  { file: "phrase-welcome-back.mp3", say: "Welcome back,", why: "new (G4): before the learner's name" },
  { file: "phrase-hi.mp3", say: "Hi,", why: "new (G4): before a new learner's name" },
];
