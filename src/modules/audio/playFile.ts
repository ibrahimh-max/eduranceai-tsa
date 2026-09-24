// The one low-level "play a static audio file" routine. Spoken clips
// (player.ts → playClip) and short interaction effects (sfx.ts → playSfx)
// both play through this, so there is a single playback mechanism.

/** Plays `src` once. Resolves `true` when it played to the end, `false` if it
 *  couldn't load or start (missing file, autoplay refusal, no Audio support)
 *  — the caller decides what, if anything, to fall back to. Never rejects. */
export function playAudioFile(
  src: string,
  { volume = 1 }: { volume?: number } = {},
): Promise<boolean> {
  if (typeof Audio === "undefined") return Promise.resolve(false);
  return new Promise((resolve) => {
    let settled = false;
    const done = (played: boolean) => {
      if (settled) return;
      settled = true;
      resolve(played);
    };
    try {
      const audio = new Audio(src);
      audio.volume = volume;
      audio.onended = () => done(true);
      audio.onerror = () => done(false);
      void audio.play().catch(() => done(false));
    } catch {
      done(false);
    }
  });
}
