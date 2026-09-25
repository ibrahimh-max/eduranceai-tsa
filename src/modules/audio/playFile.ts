// The one low-level "play a static audio file" routine. Spoken clips
// (player.ts → playClip) and short interaction effects (sfx.ts → playSfx)
// both play through this, so there is a single playback mechanism.

/** Plays `src` once. Resolves `true` when it played to the end, `false` if it
 *  couldn't load or start (missing file, autoplay refusal, no Audio support)
 *  — the caller decides what, if anything, to fall back to. Never rejects. */
interface ActiveAudio {
  audio: HTMLAudioElement;
  settle: (played: boolean) => void;
}

const activeChannels = new Map<string, ActiveAudio>();

export function cancelAudioChannel(channel: string): void {
  const active = activeChannels.get(channel);
  if (!active) return;
  activeChannels.delete(channel);
  try {
    active.audio.pause();
    active.audio.currentTime = 0;
  } catch {
    /* the promise is still settled below */
  }
  active.settle(false);
}

export function playAudioFile(
  src: string,
  { volume = 1, channel }: { volume?: number; channel?: string } = {},
): Promise<boolean> {
  if (typeof Audio === "undefined") return Promise.resolve(false);
  if (channel) cancelAudioChannel(channel);
  return new Promise((resolve) => {
    let settled = false;
    let audio: HTMLAudioElement;
    const done = (played: boolean) => {
      if (settled) return;
      settled = true;
      if (channel && activeChannels.get(channel)?.audio === audio) activeChannels.delete(channel);
      resolve(played);
    };
    try {
      audio = new Audio(src);
      if (channel) activeChannels.set(channel, { audio, settle: done });
      audio.volume = volume;
      audio.onended = () => done(true);
      audio.onerror = () => done(false);
      void audio.play().catch(() => done(false));
    } catch {
      done(false);
    }
  });
}
