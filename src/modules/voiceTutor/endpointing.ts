// End-of-speech detection for one short spoken answer, fed one analyser frame
// at a time while the recorder runs. It only ever SHORTENS a recording: when it
// cannot find speech (or the analyser never runs) the recorder falls back to
// the hard maximum, which is what every recording did before (a fixed window).
//
// Why it matters: a fixed 4.5 s window meant a child who said "A" at 0.4 s was
// followed by ~4 s of room tone, and long silent tails are where Whisper
// invents "Thank you." It also made the child wait.
//
// Pure: no Web Audio, no timers. useMicRecorder calls `push` from its sampler.

export const ENDPOINT = {
  /** The recorder samples the analyser every 30 ms. */
  frameMs: 30,
  /** The quietest a speech onset can be (RMS, 0..1): the recorder's own
   *  silence gate. Preview showed a very quiet mic peaking at 0.0047-0.0080,
   *  so the old fixed 0.005 never saw speech start on two clips. */
  minSpeechRms: 0.002,
  /** The room's noise floor is measured over this first stretch (median of its
   *  frames, never more than twice its quietest frame, so early speech cannot
   *  inflate it); quieter frames later can only lower it. */
  noiseWindowMs: 350,
  /** Speech starts at this multiple of the noise floor... */
  noiseMultiplier: 3,
  /** ...and is over below this multiple (hysteresis). A fixed end level is why
   *  "end of speech" was never detected on two preview clips: room noise sat
   *  above it, so every frame counted as speech until the 4 s limit. */
  endNoiseMultiplier: 2,
  /** Never treat a frame below this as speech, even in digital silence. */
  minEndRms: 0.0015,
  /** ...and, after onset, a frame must also be at least this fraction of the
   *  loudest speech so far (-12 dB) to keep speech going. Noise that RISES
   *  after the word (auto gain pumping the room up) is then still "quiet",
   *  where a floor-relative level alone would never see the end. */
  endPeakRatio: 0.25,
  /** But never demand more than this for an onset (a loud room must not make
   *  speech undetectable; the hard maximum covers the rest). */
  maxSpeechThreshold: 0.02,
  /** Consecutive loud frames that count as speech starting (60 ms). */
  speechStartFrames: 2,
  /** Stop after this much quiet once speech has started. */
  endSilenceMs: 700,
  /** Never stop before this, so a clip always has some context around a word. */
  minClipMs: 800,
  /** Hard stop, speech or not. */
  maxMs: 4000,
} as const;

export type EndpointReason = "speech_end" | "max_duration";

export interface EndpointerState {
  /** ms from recording start when speech began (first loud frame), or null. */
  speechStartMs: number | null;
  /** ms from recording start of the last loud frame after onset, or null. */
  lastVoicedMs: number | null;
  /** Number of loud frames after onset. */
  voicedFrames: number;
  /** Current onset threshold. */
  threshold: number;
  /** Level below which a frame after onset counts as quiet (hysteresis). */
  endThreshold: number;
  noiseFloor: number | null;
  stopped: EndpointReason | null;
}

export interface Endpointer {
  /** Feed one frame's RMS at `tMs` since recording start. Returns the reason to
   *  stop now, or null to keep recording. */
  push(rms: number, tMs: number): EndpointReason | null;
  readonly state: EndpointerState;
  /** Voiced span (onset to last loud frame, inclusive), or null if no speech. */
  speechMs(): number | null;
}

export function createEndpointer(config: Partial<typeof ENDPOINT> = {}): Endpointer {
  const c = { ...ENDPOINT, ...config };
  const state: EndpointerState = {
    speechStartMs: null,
    lastVoicedMs: null,
    voicedFrames: 0,
    threshold: c.minSpeechRms,
    endThreshold: c.minEndRms,
    noiseFloor: null,
    stopped: null,
  };
  let run = 0;
  let speechPeak = 0;
  const windowFrames: number[] = [];
  let quietest = Infinity;

  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  /** Median of the first noiseWindowMs, at most twice its quietest frame;
   *  any quieter frame seen later lowers it. */
  const estimateFloor = (): number => {
    const sorted = [...windowFrames].sort((a, b) => a - b);
    const median = sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : 0;
    const windowMin = sorted.length ? sorted[0] : 0;
    return Math.min(median, windowMin * 2, quietest);
  };

  return {
    state,
    speechMs() {
      if (state.speechStartMs === null || state.lastVoicedMs === null) return null;
      return state.lastVoicedMs - state.speechStartMs + c.frameMs;
    },
    push(rms, tMs) {
      if (state.stopped) return state.stopped;
      const level = Number.isFinite(rms) && rms > 0 ? rms : 0;

      if (state.speechStartMs === null) {
        // Before speech: learn the room from its first ~350 ms.
        if (tMs <= c.noiseWindowMs || windowFrames.length === 0) windowFrames.push(level);
        quietest = Math.min(quietest, level);
        state.noiseFloor = estimateFloor();
        state.threshold = clamp(
          state.noiseFloor * c.noiseMultiplier,
          c.minSpeechRms,
          c.maxSpeechThreshold,
        );
        state.endThreshold = clamp(
          state.noiseFloor * c.endNoiseMultiplier,
          c.minEndRms,
          state.threshold,
        );
        if (level >= state.threshold) {
          run++;
          if (run >= c.speechStartFrames) {
            state.speechStartMs = tMs - (run - 1) * c.frameMs;
            state.lastVoicedMs = tMs;
            state.voicedFrames = run;
            speechPeak = level;
          }
        } else {
          run = 0;
        }
      } else if (level >= Math.max(state.endThreshold, speechPeak * c.endPeakRatio)) {
        speechPeak = Math.max(speechPeak, level);
        // After onset, speech continues until it drops below the (lower) end
        // level: a word's quieter tail does not end it early.
        state.lastVoicedMs = tMs;
        state.voicedFrames++;
      }

      if (tMs >= c.maxMs) {
        state.stopped = "max_duration";
      } else if (
        state.lastVoicedMs !== null &&
        tMs - state.lastVoicedMs >= c.endSilenceMs &&
        tMs >= c.minClipMs
      ) {
        state.stopped = "speech_end";
      }
      return state.stopped;
    },
  };
}
