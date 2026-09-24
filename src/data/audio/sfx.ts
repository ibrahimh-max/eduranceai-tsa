// Short interaction sound effects — deliberately separate from
// AUDIO_MANIFEST (manifest.ts), which scripts/generate-audio.ts turns into
// ElevenLabs speech; effects are never synthesized.
//
// Source: Kenney "Interface Sounds" (https://kenney.nl/assets/interface-sounds),
// License: Creative Commons Zero (CC0) — free for personal, educational and
// commercial use, no attribution required (credited here anyway). Converted
// from the pack's .ogg originals to .mp3 (Safari/iOS does not play Ogg
// Vorbis) with ffmpeg, no other processing. See
// docs/AUDIO_FIXES_AND_SFX.md for the audition notes, including the one
// swap made after listening (pluck_001 → bong_001).
//
// `file: null` = not supplied yet: the effect is skipped silently (no
// request, no 404).

export type SfxId = "correct" | "gentle" | "milestone";

export interface SfxDefinition {
  /** Path under public/audio/, or null while unsupplied. */
  file: string | null;
  /** Kept well below spoken-word audio (1.0) so effects never compete with
   *  the learning content. */
  volume: number;
  /** Kenney source filename, for attribution/traceability. */
  source: string;
}

export const SFX: Record<SfxId, SfxDefinition> = {
  // Soft positive "ding" on a measured correct answer.
  correct: { file: "sfx/correct.mp3", volume: 0.35, source: "confirmation_001.ogg" },
  // Gentle neutral tone on incorrect / technical failure — never harsh.
  gentle: { file: "sfx/gentle.mp3", volume: 0.28, source: "bong_001.ogg" },
  // Small chime on finishing a lesson set.
  milestone: { file: "sfx/milestone.mp3", volume: 0.35, source: "confirmation_004.ogg" },
};
