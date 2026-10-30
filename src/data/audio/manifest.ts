// Audio manifest — every clip Edurance ever needs to speak. Audio is
// PRE-GENERATED, never called at runtime: scripts/generate-audio.ts reads
// this manifest once (offline, with an ElevenLabs API key) and writes
// MP3s to public/audio/; src/modules/audio/player.ts only ever plays
// those static files. See that script's and that player's header
// comments for the full contract.
//
// The reading entries are derived from the reading practice registry's own
// data files (src/modules/reading/data/) so the two stay in sync
// automatically — a new item added there appears here with no separate
// edit. Every one of the registry's seven data files must be listed below:
// a file that is imported by modules/reading/index.ts but not here produces
// items with no clip at all, which playClip treats as "unknown id" and
// silently skips (no MP3, and no speechSynthesis either). manifest.test.ts
// asserts full coverage so that can't regress. Math
// (modules/math/data/numbers.ts) is included the same way, one clip per
// numeral value rather than per item — see MATH_NUMBER_CLIPS below.
// Writing item labels have no Listen affordance and therefore need no
// item-level clips. Shared Edu dialogue used by Writing is included below.
//
// Imports those data files directly with explicit .ts extensions rather
// than going through reading/index.ts's barrel export: scripts/generate-
// audio.ts loads this file directly via `node` (see that script's
// header), which needs an explicit extension on every relative import it
// resolves at runtime. reading/index.ts's own internal imports (e.g.
// "./data/letters") omit the extension — fine for Vite, but it means
// Node can't load index.ts directly, so this file reaches past it to the
// data files instead. Their own imports stay Node-resolvable: most are
// type-only (erased entirely), and letters.ts/words.ts reach for
// readingSkillIdForItem with an explicit .ts extension.

import { blendItems } from "../../modules/reading/data/blends.ts";
import { letterItems } from "../../modules/reading/data/letters.ts";
import { lowercaseItems } from "../../modules/reading/data/lowercase.ts";
import { numberItems } from "../../modules/reading/data/numbers.ts";
import { sentenceItems } from "../../modules/reading/data/sentences.ts";
import { soundItems } from "../../modules/reading/data/sounds.ts";
import { wordItems } from "../../modules/reading/data/words.ts";
import type { ReadingItemType } from "../../modules/reading/types.ts";
import { numberItems as mathNumberItems } from "../../modules/math/data/numbers.ts";
import { DIALOGUE_BANK } from "../../modules/edu/dialogue/dialogueBank.ts";

export type AudioClipCategory = ReadingItemType | "phrase" | "math_number" | "edu_dialogue";

export interface AudioClip {
  /** Stable id — also the progress/lookup key player.ts and any caller
   *  use, e.g. "letter-a", "great-job". Never reuse an id once a clip has
   *  been generated and shipped. */
  id: string;
  /** Exactly what ElevenLabs is asked to speak for this clip. */
  text: string;
  /** Filename under public/audio/. Normally `${id}.mp3`, but two items that
   *  are read aloud identically share one file rather than shipping byte-
   *  identical duplicates — see READING_CLIPS below. */
  file: string;
  category: AudioClipCategory;
  /** False means the reviewed filename is reserved but not shipped yet;
   * playback goes straight to the existing safe speech fallback. */
  available?: boolean;
}

// Order is not cosmetic here: where two items are read aloud identically the
// first one listed owns the filename (see the dedupe below). Letters,
// numbers and words come first because their MP3s already ship, so adding
// the remaining stages can never re-point an existing generated file onto a
// new name. Everything after them is new and unshipped, so its relative
// order is free and follows reading/index.ts's stage progression.
const READING_ITEMS = [
  ...letterItems,
  ...numberItems,
  ...wordItems,
  ...lowercaseItems,
  ...soundItems,
  ...blendItems,
  ...sentenceItems,
];

// Every item gets its own entry (playClip looks up by the item's id), but
// items that are read aloud identically share one MP3: uppercase "A" and
// lowercase "a" are both spoken as the letter name, and the blend
// "c · a · t" and the word "cat" are both spoken as "cat". Generating those
// twice would be byte-identical audio at double the ElevenLabs cost, the
// same reasoning MATH_NUMBER_CLIPS below applies to numerals. Case is
// folded for the comparison only — each entry keeps its own `text`, which
// is what the speechSynthesis fallback reads when the file is absent.
//
// A few respellings are needed. Sent bare, the letter "A" is read by a speech
// engine as the indefinite article — a schwa, "uh" — not the letter's name
// (measured: flat F2 around 1,500 Hz, against a rising glide past 2,500 Hz for
// the name). The respelling "ay" over-corrects: the voice reads it as the
// interjection "ayyy", with a wide, drawn-out vowel sweep. "Eigh" is the
// spelling that gave a short, clean letter name, chosen by listening.
//
// The shipped letter-a.mp3 is one specific take of "Eigh" (ElevenLabs
// eleven_multilingual_v2, stability 0.5, similarity 0.75, seed 2). The
// generator passes no seed, so regenerating with --force would give a
// different take — keep the committed file, or audition any new one first.
//
// This changes only what is SAID: the item's label, accepted transcripts and
// expected answer (all read from the reading data, not from here) are
// untouched, and the other letters — which read correctly bare — are not
// listed. The phonics sound for A is a separate item (sound-a, "ah") and is
// deliberately not affected.
const SPOKEN_RESPELLING: Readonly<Record<string, string>> = {
  "letter-a": "Eigh",
  "lowercase-a": "Eigh",
  // J and K read bare as "jei"/"kei" — a strongly closing vowel glide. The
  // plain spellings gave the standard names "jay" / "kay" (chosen by listening;
  // J1 and K1 of the review set, seed 11, same voice and settings as above).
  "letter-j": "Jay",
  "lowercase-j": "Jay",
  "letter-k": "Kay",
  "lowercase-k": "Kay",
  // Z read bare as "zaa" — a drawn-out vowel with no closing consonant
  // (Whisper heard the shipped clip as "Zo" on every listen). "Zed" gives the
  // letter name used in Indian and British schooling, which is also what
  // LETTER_SAY_AS tells the child to say; speech recognition accepts both
  // "zed" and "zee" (data/speech/spokenForms.ts). The shipped letter-z.mp3 is
  // one take of "Zed." (eleven_multilingual_v2, stability 0.6, similarity 0.8,
  // seed 3039), chosen by the measured checks in docs/LAUNCH_FIXES.md.
  "letter-z": "Zed",
  "lowercase-z": "Zed",
};

const fileForSpokenText = new Map<string, string>();
const READING_CLIPS: AudioClip[] = READING_ITEMS.map((item) => {
  const text = SPOKEN_RESPELLING[item.id] ?? item.spokenText ?? item.label;
  const key = text.toLowerCase();
  const file = fileForSpokenText.get(key) ?? `${item.id}.mp3`;
  fileForSpokenText.set(key, file);
  return { id: item.id, text, file, category: item.type };
});

// Edu's spoken encouragement lines — one clip per phrase, reused by
// whichever screen shows Edu rather than authored per-screen.
const EDU_PHRASE_TEXT: Record<string, string> = {
  "great-job": "Great job!",
  "try-again": "Let's try that again!",
  "lets-say-together": "Let's say it together!",
  "well-done": "Well done!",
  "nice-work": "Nice work!",
  "your-turn": "Your turn!",
  "listen-carefully": "Listen carefully.",
  ready: "Ready?",
  "all-done": "All done!",
  "keep-going": "Keep going!",
};

const PHRASE_CLIPS: AudioClip[] = Object.entries(EDU_PHRASE_TEXT).map(([id, text]) => ({
  id,
  text,
  file: `${id}.mp3`,
  category: "phrase",
}));

// The words Edu says before the learner's name ("Welcome back," + name, then
// the recorded greeting; see edu/dialogue/nameVoice). Not generated yet:
// scripts/regenerate-clips makes them. Until then the browser voice says the
// prefix together with the name.
const NAME_PREFIX_CLIPS: AudioClip[] = [
  { id: "phrase-welcome-back", text: "Welcome back,", file: "phrase-welcome-back.mp3", category: "phrase", available: false },
  { id: "phrase-hi", text: "Hi,", file: "phrase-hi.mp3", category: "phrase", available: false },
];

const EDU_DIALOGUE_CLIPS: AudioClip[] = DIALOGUE_BANK.map((entry) => ({
  id: entry.id,
  text: entry.text,
  file: entry.filename,
  category: "edu_dialogue",
  available: entry.clipExists,
}));

// Number Recognition & Counting (modules/math/) speaks the same word for
// every item that shares a numeral — "recognize", "count-spoken", and
// "count-tap" items for 6 all say "six". One clip per numeral value,
// keyed by `math-number-${label}` (routes/math.tsx calls
// voice.speakClip() with this id, not the item's own id, for exactly this
// reason), not one per item — three redundant identical MP3s per number
// would be wasted ElevenLabs usage for zero benefit.
const seenMathNumbers = new Set<string>();
const MATH_NUMBER_CLIPS: AudioClip[] = mathNumberItems.flatMap((item) => {
  if (seenMathNumbers.has(item.label)) return [];
  seenMathNumbers.add(item.label);
  const id = `math-number-${item.label}`;
  return [{ id, text: item.spokenText, file: `${id}.mp3`, category: "math_number" as const }];
});

export const AUDIO_MANIFEST: AudioClip[] = [
  ...READING_CLIPS,
  ...PHRASE_CLIPS,
  ...NAME_PREFIX_CLIPS,
  ...EDU_DIALOGUE_CLIPS,
  ...MATH_NUMBER_CLIPS,
];

export function getAudioClip(id: string): AudioClip | null {
  return AUDIO_MANIFEST.find((c) => c.id === id) ?? null;
}
