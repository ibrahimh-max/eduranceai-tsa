// Short interaction sound effects — deliberately separate from
// AUDIO_MANIFEST (manifest.ts), which scripts/generate-audio.ts turns into
// ElevenLabs speech; effects are never synthesized.
//
// `file: null` = not supplied yet: the effect is skipped silently (no
// request, no 404). Files go in public/audio/sfx/ and must be very short
// (< 1s), non-musical, and licensed for commercial use — see
// docs/AUDIO_FIXES_AND_SFX.md for the proposed CC0 set awaiting approval.

export type SfxId = "correct" | "gentle" | "milestone";

export interface SfxDefinition {
  /** Path under public/audio/, or null while unsupplied. */
  file: string | null;
  /** Kept well below spoken-word audio (1.0) so effects never compete with
   *  the learning content. */
  volume: number;
}

export const SFX: Record<SfxId, SfxDefinition> = {
  // Soft positive "ding" on a measured correct answer.
  correct: { file: null, volume: 0.35 },
  // Gentle neutral tone on incorrect / technical failure — never harsh.
  gentle: { file: null, volume: 0.28 },
  // Small chime on finishing a lesson set.
  milestone: { file: null, volume: 0.35 },
};
