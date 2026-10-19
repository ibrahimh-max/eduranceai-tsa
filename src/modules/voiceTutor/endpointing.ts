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
  /** A frame this loud (RMS, 0..1) can be speech even in a silent room. Below
   *  the recorder's "quiet but audible" band so soft children still start it. */
  minSpeechRms: 0.005,
  /** In a noisy room, speech must stand this far above the quietest frame seen. */
  noiseMultiplier: 3,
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
    noiseFloor: null,
    stopped: null,
  };
  let run = 0;

  const thresholdFor = (floor: number | null) =>
    Math.max(c.minSpeechRms, Math.min(c.maxSpeechThreshold, (floor ?? 0) * c.noiseMultiplier));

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
        // Before speech: learn the room. The quietest frame is the floor.
        state.noiseFloor = state.noiseFloor === null ? level : Math.min(state.noiseFloor, level);
        state.threshold = thresholdFor(state.noiseFloor);
        if (level >= state.threshold) {
          run++;
          if (run >= c.speechStartFrames) {
            state.speechStartMs = tMs - (run - 1) * c.frameMs;
            state.lastVoicedMs = tMs;
            state.voicedFrames = run;
          }
        } else {
          run = 0;
        }
      } else if (level >= state.threshold) {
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
