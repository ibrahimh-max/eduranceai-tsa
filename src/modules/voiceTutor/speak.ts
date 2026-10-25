// The single canonical speechSynthesis wrapper. Previously duplicated
// verbatim in src/routes/reading.tsx and src/modules/audio/player.ts —
// both now import this instead of keeping their own copy. Byte-identical
// to both prior implementations (same lang/rate/pitch), so consolidating
// them changes nothing either caller says or sounds like.

/** Speaks `text`. The returned promise settles when the utterance ends,
 *  errors, or can't be started at all — it never rejects, so a caller
 *  awaiting "narration finished" can't be stranded by a TTS failure.
 *  Existing fire-and-forget callers can keep ignoring it. */
let speechGeneration = 0;
let settleActiveSpeech: (() => void) | null = null;

export function speak(text: string): Promise<void> {
  if (typeof window === "undefined" || !window.speechSynthesis) return Promise.resolve();
  cancelSpeech();
  const generation = speechGeneration;
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      if (settleActiveSpeech === done) settleActiveSpeech = null;
      resolve();
    };
    settleActiveSpeech = done;
    try {
      // Deferred by a tick — an immediate speak() right after cancel() can be
      // silently dropped in Chromium.
      window.setTimeout(() => {
        if (generation !== speechGeneration) return done();
        try {
          const u = new SpeechSynthesisUtterance(text);
          u.lang = "en-IN";
          u.rate = 0.85;
          u.pitch = 1.05;
          u.onend = done;
          u.onerror = done;
          window.speechSynthesis?.speak(u);
        } catch {
          done();
        }
      }, 0);
    } catch {
      done();
    }
  });
}

/** The device voice to use for `lang`: an exact match (en-IN), else any
 *  English voice, else none (the browser's default is used). */
export function preferredVoice(
  voices: readonly SpeechSynthesisVoice[],
  lang = "en-IN",
): SpeechSynthesisVoice | null {
  const base = lang.split("-")[0];
  return (
    voices.find((v) => v.lang?.replace("_", "-") === lang) ??
    voices.find((v) => v.lang?.toLowerCase().startsWith(`${base}-`)) ??
    null
  );
}

/** Speaks `text` with the preferred device voice (en-IN when available).
 *  Resolves true once spoken, false when the device has no speech voice or it
 *  failed. Never rejects. Used for the learner's name (edu/dialogue/nameVoice). */
export function speakPreferringVoice(text: string, lang = "en-IN"): Promise<boolean> {
  if (typeof window === "undefined" || !window.speechSynthesis) return Promise.resolve(false);
  cancelSpeech();
  return new Promise((resolve) => {
    // Some phones never fire `end`: never hold the lesson longer than this.
    const guard = window.setTimeout(() => resolve(true), 6000);
    const done = (spoken: boolean) => {
      window.clearTimeout(guard);
      resolve(spoken);
    };
    window.setTimeout(() => {
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang;
        u.rate = 0.85;
        u.pitch = 1.05;
        const voice = preferredVoice(window.speechSynthesis.getVoices?.() ?? [], lang);
        if (voice) u.voice = voice;
        u.onend = () => done(true);
        u.onerror = () => done(false);
        window.speechSynthesis.speak(u);
      } catch {
        done(false);
      }
    }, 0);
  });
}

/** Stops any in-progress narration. A plain top-level function (not a hook
 *  return value) so it stays referentially stable — safe to call from a
 *  cleanup effect's stale closure without needing it in a dependency array. */
export function cancelSpeech(): void {
  speechGeneration += 1;
  const settle = settleActiveSpeech;
  settleActiveSpeech = null;
  if (typeof window === "undefined") {
    settle?.();
    return;
  }
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* no-op */
  }
  settle?.();
}

/** Plays `src` if given, falling back to speechSynthesis reading
 *  `fallbackText` on any failure (missing src, load error, play()
 *  rejection). Generalizes what was routes/reading.tsx's private
 *  `playItemAudio(item)` — same precedence and same fallback text
 *  callers already computed (`item.spokenText ?? item.label`), just
 *  taking that text as a parameter instead of a ReadingItem so a
 *  non-reading caller can use it too. */
export function speakWithFallback(src: string | undefined, fallbackText: string): void {
  if (src) {
    try {
      const audio = new Audio(src);
      audio.onerror = () => speak(fallbackText);
      void audio.play().catch(() => speak(fallbackText));
      return;
    } catch {
      /* fall through to TTS */
    }
  }
  speak(fallbackText);
}
