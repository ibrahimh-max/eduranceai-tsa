// Bounded waits for the lesson flow. A child's next try must never wait on the
// network or on an audio end event that a phone browser may never fire:
// progress saving and clip playback are awaited for at most a short while,
// then the screen moves on regardless. The work itself keeps running.

/** Waits for `work`, but never longer than `ms`. Resolves with its value, or
 *  `undefined` on timeout or failure. Never rejects. */
export async function settleWithin<T>(work: Promise<T> | T, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(work).catch(() => undefined),
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** How long a result screen waits for progress to be saved before it shows. */
export const PERSIST_WAIT_MS = 1500;
/** The longest a clip (or Edu's line) may hold the screen if playback never
 *  reports its end (a known speechSynthesis / mobile Audio quirk). */
export const PLAYBACK_MAX_MS = 6000;
