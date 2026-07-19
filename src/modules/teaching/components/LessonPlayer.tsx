// AI Lesson Player — presents a generated lesson as short, narrated sections
// with a typewriter animation and speech synthesis. Emits `onComplete` when
// the whole lesson has finished playing.

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, SkipForward, Sparkles, Volume2, VolumeX } from "lucide-react";
import type { GeneratedLesson } from "@/lib/lesson.functions";

interface LessonPlayerProps {
  lesson: GeneratedLesson;
  concept: string;
  subject: string;
  onComplete: () => void;
}

interface Segment {
  key: string;
  heading: string | null;
  text: string;
}

function toSegments(lesson: GeneratedLesson): Segment[] {
  const out: Segment[] = [];
  out.push({ key: "intro", heading: null, text: lesson.intro });
  lesson.sections.forEach((s, si) => {
    s.paragraphs.forEach((p, pi) => {
      out.push({
        key: `s${si}-p${pi}`,
        heading: pi === 0 ? s.heading : null,
        text: p,
      });
    });
  });
  out.push({ key: "takeaway", heading: "Key takeaway", text: lesson.takeaway });
  return out;
}

const TYPE_MS_PER_CHAR = 25;
const PAUSE_MS_BETWEEN = 700;

export function LessonPlayer({ lesson, concept, subject, onComplete }: LessonPlayerProps) {
  const segments = useMemo(() => toSegments(lesson), [lesson]);
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState("");
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [done, setDone] = useState(false);
  const [rendered, setRendered] = useState<Segment[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef(false);
  const mutedRef = useRef(false);
  const playingRef = useRef(true);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    return () => {
      cancelRef.current = true;
      try {
        if (typeof window !== "undefined") window.speechSynthesis?.cancel();
      } catch {
        /* no-op */
      }
    };
  }, []);

  // Play current segment (typewriter + narration).
  useEffect(() => {
    if (index >= segments.length) {
      setDone(true);
      onComplete();
      return;
    }
    const seg = segments[index];
    let charIndex = 0;
    setTyped("");
    let raf = 0;
    let lastTick = performance.now();

    // Kick off narration in parallel.
    const speak = () => {
      if (mutedRef.current || typeof window === "undefined") return;
      try {
        window.speechSynthesis?.cancel();
        const u = new SpeechSynthesisUtterance(seg.text);
        u.rate = 0.95;
        u.pitch = 1;
        u.lang = "en-IN";
        window.speechSynthesis?.speak(u);
      } catch {
        /* no-op */
      }
    };
    speak();

    const tick = (now: number) => {
      if (cancelRef.current) return;
      if (!playingRef.current) {
        lastTick = now;
        raf = requestAnimationFrame(tick);
        return;
      }
      const delta = now - lastTick;
      const advance = Math.max(1, Math.floor(delta / TYPE_MS_PER_CHAR));
      if (delta >= TYPE_MS_PER_CHAR) {
        charIndex = Math.min(seg.text.length, charIndex + advance);
        setTyped(seg.text.slice(0, charIndex));
        lastTick = now;
      }
      if (charIndex < seg.text.length) {
        raf = requestAnimationFrame(tick);
      } else {
        // Segment fully typed — commit and pause before next.
        setRendered((r) => [...r, seg]);
        setTyped("");
        const wait = seg.text.length < 40 ? PAUSE_MS_BETWEEN / 2 : PAUSE_MS_BETWEEN;
        window.setTimeout(() => {
          if (!cancelRef.current) setIndex((i) => i + 1);
        }, wait);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      try {
        if (typeof window !== "undefined") window.speechSynthesis?.cancel();
      } catch {
        /* no-op */
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, segments]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [rendered, typed]);

  const skip = () => {
    if (index >= segments.length) return;
    try {
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    } catch {
      /* no-op */
    }
    const seg = segments[index];
    setRendered((r) => [...r, seg]);
    setTyped("");
    setIndex((i) => i + 1);
  };

  const togglePlay = () => {
    setPlaying((p) => {
      const next = !p;
      try {
        if (typeof window !== "undefined") {
          if (next) window.speechSynthesis?.resume();
          else window.speechSynthesis?.pause();
        }
      } catch {
        /* no-op */
      }
      return next;
    });
  };

  const toggleMute = () => {
    setMuted((m) => {
      const next = !m;
      try {
        if (next && typeof window !== "undefined") window.speechSynthesis?.cancel();
      } catch {
        /* no-op */
      }
      return next;
    });
  };

  const progress = Math.min(100, Math.round((rendered.length / segments.length) * 100));

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border/60 px-6 py-4">
        <div className="flex items-center gap-3">
          <div
            className="grid h-9 w-9 place-items-center rounded-xl text-primary-foreground shadow"
            style={{ background: "var(--gradient-button)" }}
          >
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-primary">
              AI Teacher · {subject}
            </div>
            <div className="text-sm font-bold">{lesson.title}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleMute}
            aria-label={muted ? "Unmute narration" : "Mute narration"}
            className="grid h-9 w-9 place-items-center rounded-xl bg-white/70 text-foreground hover:bg-white"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            onClick={togglePlay}
            aria-label={playing ? "Pause lesson" : "Resume lesson"}
            disabled={done}
            className="grid h-9 w-9 place-items-center rounded-xl bg-white/70 text-foreground hover:bg-white disabled:opacity-40"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button
            onClick={skip}
            aria-label="Skip to next paragraph"
            disabled={done}
            className="grid h-9 w-9 place-items-center rounded-xl bg-white/70 text-foreground hover:bg-white disabled:opacity-40"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="h-1.5 bg-muted/70">
        <div
          className="h-full transition-all"
          style={{ width: `${progress}%`, background: "var(--gradient-button)" }}
        />
      </div>

      <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto px-6 py-6 sm:px-10 sm:py-8">
        <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          Concept · {concept}
        </div>
        {rendered.map((seg) => (
          <div key={seg.key} className="animate-fade-in">
            {seg.heading && (
              <h3 className="mb-2 font-display text-lg font-extrabold text-foreground sm:text-xl">
                {seg.heading}
              </h3>
            )}
            <p className="text-[15px] leading-[1.85] text-foreground/90 sm:text-base">
              {seg.text}
            </p>
          </div>
        ))}
        {index < segments.length && (
          <div className="animate-fade-in">
            {segments[index].heading && (
              <h3 className="mb-2 font-display text-lg font-extrabold text-foreground sm:text-xl">
                {segments[index].heading}
              </h3>
            )}
            <p className="text-[15px] leading-[1.85] text-foreground/90 sm:text-base">
              {typed}
              <span className="ml-0.5 inline-block h-4 w-0.5 -translate-y-0.5 animate-pulse bg-primary align-middle" />
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
