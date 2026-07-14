// AI Teacher hook — engine-agnostic narration controller.
//
// Today: uses window.speechSynthesis with mock scripts.
// Tomorrow: swap the internals of `speakSegment` for a call to a backend
// route that streams OpenAI gpt-4o-mini-tts audio. The rest of the UI does
// not change — it consumes the same state and callbacks exposed below.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getNarration, type NarrationTopic } from "./narration";

export type TeacherStatus = "idle" | "teaching" | "paused" | "awaiting" | "finished";

export interface TeacherVoice {
  id: string;
  label: string;
  flag: string;
  /** BCP-47 tag used to pick a matching browser voice. */
  lang: string;
  gender: "female" | "male";
}

export const TEACHER_VOICES: TeacherVoice[] = [
  { id: "en-GB-f", label: "British English · Emma", flag: "🇬🇧", lang: "en-GB", gender: "female" },
  { id: "en-GB-m", label: "British English · Oliver", flag: "🇬🇧", lang: "en-GB", gender: "male" },
  { id: "en-US-f", label: "American English · Ava", flag: "🇺🇸", lang: "en-US", gender: "female" },
  { id: "en-IN-f", label: "Indian English · Priya", flag: "🇮🇳", lang: "en-IN", gender: "female" },
];

export const TEACHER_SPEEDS = [0.75, 1, 1.25, 1.5] as const;
export type TeacherSpeed = (typeof TEACHER_SPEEDS)[number];

interface UseAITeacherArgs {
  topic: NarrationTopic;
  activityIndex: number;
  /** Bumped by the parent whenever the current activity is marked complete. */
  interactionCompleteToken: number;
}

function pickBrowserVoice(v: TeacherVoice): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return undefined;
  const all = window.speechSynthesis.getVoices();
  const byLang = all.filter((x) => x.lang?.toLowerCase().startsWith(v.lang.toLowerCase()));
  const female = /female|woman|emma|ava|priya|zira|samantha|karen|kate|libby|sonia|neerja/i;
  const male = /male|man|oliver|daniel|george|ryan|david|alex/i;
  const hint = v.gender === "female" ? female : male;
  return (
    byLang.find((x) => hint.test(x.name)) ??
    byLang[0] ??
    all.find((x) => x.lang?.toLowerCase().startsWith("en"))
  );
}

export function useAITeacher({ topic, activityIndex, interactionCompleteToken }: UseAITeacherArgs) {
  const segments = useMemo(() => getNarration(topic), [topic]);

  const [status, setStatus] = useState<TeacherStatus>("idle");
  const [segmentIdx, setSegmentIdx] = useState(0);
  const [speed, setSpeed] = useState<TeacherSpeed>(1);
  const [voice, setVoice] = useState<TeacherVoice>(TEACHER_VOICES[0]);

  const cursorRef = useRef(0);
  const fallbackTimers = useRef<number[]>([]);
  const cancelledRef = useRef(false);

  const clearFallback = () => {
    fallbackTimers.current.forEach((t) => window.clearTimeout(t));
    fallbackTimers.current = [];
  };

  const stopEngine = useCallback(() => {
    cancelledRef.current = true;
    clearFallback();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
  }, []);

  // Speak a single segment. Returns a promise that resolves on end.
  // TODO(openai): replace body with fetch → /api/ai-teacher/tts SSE and play PCM.
  const speakSegment = useCallback((text: string): Promise<void> => {
    return new Promise((resolve) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        // Fallback: fake duration based on words × speed
        const words = text.split(/\s+/).length;
        const ms = Math.max(1200, (words / 2.6) * 1000 / speed);
        const t = window.setTimeout(resolve, ms);
        fallbackTimers.current.push(t);
        return;
      }
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.rate = speed;
        u.pitch = 1;
        u.lang = voice.lang;
        const bv = pickBrowserVoice(voice);
        if (bv) u.voice = bv;
        u.onend = () => resolve();
        u.onerror = () => resolve();
        window.speechSynthesis.speak(u);
      } catch {
        resolve();
      }
    });
  }, [speed, voice]);

  // The playback loop. Reads from cursorRef so pause/resume just re-enters.
  const runFrom = useCallback(async (startIdx: number) => {
    cancelledRef.current = false;
    cursorRef.current = startIdx;
    setStatus("teaching");
    while (cursorRef.current < segments.length && !cancelledRef.current) {
      const i = cursorRef.current;
      setSegmentIdx(i);
      const seg = segments[i];
      await speakSegment(seg.text);
      if (cancelledRef.current) return;
      cursorRef.current = i + 1;
      if (seg.awaitInteraction) {
        setStatus("awaiting");
        return;
      }
    }
    if (!cancelledRef.current) setStatus("finished");
  }, [segments, speakSegment]);

  // Auto-start when topic changes.
  useEffect(() => {
    stopEngine();
    setSegmentIdx(0);
    cursorRef.current = 0;
    const t = window.setTimeout(() => { void runFrom(0); }, 350);
    return () => {
      window.clearTimeout(t);
      stopEngine();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic]);

  // Rebuild the utterance when speed / voice change mid-lesson.
  useEffect(() => {
    if (status === "teaching") {
      stopEngine();
      void runFrom(cursorRef.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speed, voice.id]);

  // Load browser voices lazily.
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const h = () => setVoice((v) => ({ ...v }));
    window.speechSynthesis.addEventListener?.("voiceschanged", h);
    return () => window.speechSynthesis.removeEventListener?.("voiceschanged", h);
  }, []);

  // Auto-pause when the student navigates to a different activity manually.
  useEffect(() => {
    // If narration is ahead of the current activity, that's fine — do nothing.
    // If the student jumped forward, fast-forward the cursor to that activity.
    const currentSegActivity = segments[cursorRef.current]?.activityIndex ?? 0;
    if (activityIndex > currentSegActivity) {
      stopEngine();
      const jump = segments.findIndex((s) => s.activityIndex === activityIndex);
      if (jump >= 0) {
        cursorRef.current = jump;
        setSegmentIdx(jump);
        void runFrom(jump);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activityIndex]);

  // Resume narration when the current activity is marked complete.
  useEffect(() => {
    if (interactionCompleteToken === 0) return;
    if (status === "awaiting") {
      void runFrom(cursorRef.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactionCompleteToken]);

  useEffect(() => () => stopEngine(), [stopEngine]);

  const pause = useCallback(() => {
    if (status !== "teaching") return;
    stopEngine();
    setStatus("paused");
  }, [status, stopEngine]);

  const resume = useCallback(() => {
    if (status === "teaching") return;
    void runFrom(status === "finished" ? 0 : cursorRef.current);
  }, [status, runFrom]);

  const replay = useCallback(() => {
    stopEngine();
    cursorRef.current = 0;
    setSegmentIdx(0);
    void runFrom(0);
  }, [stopEngine, runFrom]);

  const progress = segments.length ? ((segmentIdx + 1) / segments.length) * 100 : 0;

  return {
    segments,
    segmentIdx,
    current: segments[segmentIdx],
    status,
    progress,
    speed,
    setSpeed,
    voice,
    setVoice,
    pause,
    resume,
    replay,
  };
}
