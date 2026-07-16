import { useEffect, useMemo, useRef, useState } from "react";
import {
  Pause,
  Play,
  RotateCcw,
  Gauge,
  Globe2,
  GraduationCap,
  ChevronDown,
} from "lucide-react";

type Status = "teaching" | "paused" | "finished";

const lessons: Record<"time" | "plants", string[]> = {
  time: [
    "Hello! Welcome to today's lesson.",
    "Today we're going to learn about the Measurement of Time and Motion.",
    "Let's first understand what Motion means. Motion is a change in position over time.",
    "Look at the city road on your left — that's our playground for today.",
    "Now, drag the car onto the road. Go ahead, give it a try.",
    "Excellent! Now press the Start button and watch the car move.",
    "Notice how increasing the speed slider makes the car cover more distance every second.",
    "Speed is calculated as distance divided by time. Try increasing the speed yourself.",
    "Great job! You've just experienced how physics describes the world around you.",
  ],
  plants: [
    "Hello! Welcome to today's lesson.",
    "Today we'll discover the amazing Life Processes in Plants.",
    "Look at the forest scene on your left — a plant is waiting to grow.",
    "Plants need three special things to make their food.",
    "First, drag the Sunlight onto the plant. Go ahead, try it now.",
    "Wonderful! Now drag the Water drop onto the plant.",
    "Perfect! Finally, drag the Carbon Dioxide onto the plant.",
    "Look closely — the plant is growing and producing food. This process is called photosynthesis.",
    "Amazing! You now understand how plants feed themselves and give us oxygen.",
  ],
};

const SPEEDS = [0.75, 1, 1.25, 1.5] as const;

type VoiceOpt = {
  id: string;
  label: string;
  flag: string;
  lang: string;
  gender: "female" | "male";
};

const VOICES: VoiceOpt[] = [
  { id: "en-GB-f", label: "British English · Emma", flag: "🇬🇧", lang: "en-GB", gender: "female" },
  { id: "en-GB-m", label: "British English · Oliver", flag: "🇬🇧", lang: "en-GB", gender: "male" },
  { id: "en-US-f", label: "American English · Ava", flag: "🇺🇸", lang: "en-US", gender: "female" },
  { id: "en-IN-f", label: "Indian English · Priya", flag: "🇮🇳", lang: "en-IN", gender: "female" },
];

function pickBrowserVoice(opt: VoiceOpt): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return undefined;
  const all = window.speechSynthesis.getVoices();
  const byLang = all.filter((v) => v.lang?.toLowerCase().startsWith(opt.lang.toLowerCase()));
  const femaleHint = /female|woman|emma|ava|priya|zira|samantha|karen|kate|libby|sonia|neerja/i;
  const maleHint = /male|man|oliver|daniel|george|ryan|david|alex/i;
  const hint = opt.gender === "female" ? femaleHint : maleHint;
  return (
    byLang.find((v) => hint.test(v.name)) ??
    byLang[0] ??
    all.find((v) => v.lang?.toLowerCase().startsWith("en"))
  );
}

export function VoiceTutor({ topic }: { topic: "time" | "plants" }) {
  const sentences = lessons[topic];

  // Flatten to words + compute char offsets for boundary sync
  const { words, wordStarts, fullText } = useMemo(() => {
    const ws: { w: string; si: number }[] = [];
    const starts: number[] = [];
    let pos = 0;
    sentences.forEach((s, si) => {
      const parts = s.split(" ");
      parts.forEach((w, wi) => {
        ws.push({ w, si });
        starts.push(pos);
        pos += w.length + 1; // + space
      });
      // sentence break already counted by trailing space
    });
    return { words: ws, wordStarts: starts, fullText: sentences.join(" ") };
  }, [sentences]);
  const totalWords = words.length;

  const [status, setStatus] = useState<Status>("teaching");
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [voice, setVoice] = useState<VoiceOpt>(VOICES[0]);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [wordIdx, setWordIdx] = useState(0);
  const [ttsAvailable, setTtsAvailable] = useState(true);

  // Fallback timer machinery (when speechSynthesis is not available)
  const timers = useRef<number[]>([]);
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  // Track whether user has interacted (some browsers require it for TTS)
  const startedRef = useRef(false);

  const stopAll = () => {
    clearTimers();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  };

  const wordIdxFromChar = (charIndex: number) => {
    // binary-ish linear search — small array
    let idx = 0;
    for (let i = 0; i < wordStarts.length; i++) {
      if (wordStarts[i] <= charIndex) idx = i;
      else break;
    }
    return idx;
  };

  const speakFrom = (fromWord: number) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setTtsAvailable(false);
      scheduleFallback(fromWord);
      return;
    }
    stopAll();
    setStatus("teaching");

    const text = words
      .slice(fromWord)
      .map((x) => x.w)
      .join(" ");
    const offsetChars = wordStarts[fromWord] ?? 0;

    const u = new SpeechSynthesisUtterance(text);
    u.rate = speed;
    u.pitch = 1;
    u.lang = voice.lang;
    const bv = pickBrowserVoice(voice);
    if (bv) u.voice = bv;

    u.onboundary = (e: SpeechSynthesisEvent) => {
      if (e.name && e.name !== "word") return;
      const absChar = offsetChars + (e.charIndex ?? 0);
      const idx = wordIdxFromChar(absChar);
      setWordIdx(idx);
    };
    u.onend = () => {
      setWordIdx(totalWords - 1);
      setStatus("finished");
    };
    u.onerror = () => {
      // fall back to timer-driven highlighting so the UI still animates
      setTtsAvailable(false);
      scheduleFallback(fromWord);
    };

    try {
      window.speechSynthesis.speak(u);
    } catch {
      setTtsAvailable(false);
      scheduleFallback(fromWord);
    }
  };

  const scheduleFallback = (fromWord: number) => {
    clearTimers();
    setStatus("teaching");
    const perWord = 320 / speed;
    for (let i = fromWord; i < totalWords; i++) {
      const t = window.setTimeout(() => setWordIdx(i), (i - fromWord) * perWord);
      timers.current.push(t);
    }
    const done = window.setTimeout(
      () => setStatus("finished"),
      (totalWords - fromWord) * perWord + 400,
    );
    timers.current.push(done);
  };

  // Auto-start on mount / topic change
  useEffect(() => {
    setWordIdx(0);
    const t = window.setTimeout(() => {
      startedRef.current = true;
      speakFrom(0);
    }, 400);
    return () => {
      window.clearTimeout(t);
      stopAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic]);

  // Load voices lazily (Chrome loads asynchronously)
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const handler = () => {
      // trigger re-render pickup by touching voice state
      setVoice((v) => ({ ...v }));
    };
    window.speechSynthesis.addEventListener?.("voiceschanged", handler);
    return () =>
      window.speechSynthesis.removeEventListener?.("voiceschanged", handler);
  }, []);

  // Re-speak from current word when speed or voice changes mid-lesson
  useEffect(() => {
    if (status === "teaching" && startedRef.current) {
      speakFrom(wordIdx);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speed, voice.id]);

  const handlePause = () => {
    if (status !== "teaching") return;
    if (ttsAvailable && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.pause();
      } catch {}
    } else {
      clearTimers();
    }
    setStatus("paused");
  };
  const handleResume = () => {
    if (status === "teaching") return;
    if (
      ttsAvailable &&
      "speechSynthesis" in window &&
      window.speechSynthesis.paused &&
      status === "paused"
    ) {
      try {
        window.speechSynthesis.resume();
        setStatus("teaching");
        return;
      } catch {}
    }
    speakFrom(status === "finished" ? 0 : wordIdx);
  };
  const handleReplay = () => {
    setWordIdx(0);
    speakFrom(0);
  };

  useEffect(() => () => stopAll(), []);

  const progress = Math.min(100, ((wordIdx + 1) / totalWords) * 100);
  const currentSentenceIdx = words[wordIdx]?.si ?? 0;
  const visibleSentences = sentences.slice(
    Math.max(0, currentSentenceIdx - 1),
    currentSentenceIdx + 2,
  );

  const statusLabel =
    status === "teaching"
      ? "Teaching…"
      : status === "paused"
        ? "Paused"
        : "Lesson complete";
  const statusColor =
    status === "teaching"
      ? "var(--mint, #2dd4a8)"
      : status === "paused"
        ? "var(--coin, #f5c518)"
        : "var(--lime, #73ffb8)";

  return (
    <div className="glass relative flex flex-col overflow-hidden rounded-3xl">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-white/40 p-4">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="relative grid h-11 w-11 place-items-center rounded-2xl text-primary-foreground shadow-md"
            style={{ background: "var(--gradient-button)" }}
          >
            <GraduationCap className="h-5 w-5" />
            {status === "teaching" && (
              <span className="absolute inset-0 rounded-2xl border-2 border-white/70 animate-ping" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 truncate font-bold">
              <span>🤖</span> AI Teacher
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: statusColor,
                  boxShadow: `0 0 10px ${statusColor}`,
                  animation:
                    status === "teaching"
                      ? "pulse 1.2s ease-in-out infinite"
                      : undefined,
                }}
              />
              <span className="font-semibold" style={{ color: statusColor }}>
                Status: {statusLabel}
              </span>
            </div>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-1 rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
          <Globe2 className="h-3.5 w-3.5" />
          {voice.flag} {voice.lang.startsWith("en-GB") ? "British" : voice.lang.startsWith("en-IN") ? "Indian" : "English"}
        </div>
      </div>

      {/* Teaching panel */}
      <div className="relative flex flex-col gap-4 p-5">
        {/* Speaking animation orb + waveform */}
        <div className="relative flex items-center gap-4 rounded-2xl bg-white/60 p-4">
          <div className="relative grid h-16 w-16 shrink-0 place-items-center">
            {status === "teaching" && (
              <>
                <span
                  className="absolute h-16 w-16 rounded-full opacity-40 animate-ping"
                  style={{ backgroundColor: "var(--mint, #2dd4a8)" }}
                />
                <span
                  className="absolute h-14 w-14 rounded-full opacity-30"
                  style={{
                    backgroundColor: "var(--mint, #2dd4a8)",
                    animation: "pulse 1.6s ease-in-out infinite",
                  }}
                />
              </>
            )}
            <div
              className="relative grid h-14 w-14 place-items-center rounded-full text-primary-foreground shadow-lg"
              style={{ background: "var(--gradient-button)" }}
            >
              <span className="text-2xl">🤖</span>
            </div>
          </div>

          <div className="flex h-14 flex-1 items-end gap-1">
            {Array.from({ length: 28 }).map((_, i) => {
              const active = status === "teaching";
              const h = active ? 6 + ((i * 11) % 34) + 6 : 6;
              return (
                <span
                  key={i}
                  className="w-1.5 flex-1 rounded-full"
                  style={{
                    height: `${h}px`,
                    background: active
                      ? "linear-gradient(180deg,var(--mint,#2dd4a8),var(--lime,#73ffb8))"
                      : "hsl(var(--muted))",
                    animation: active
                      ? `eq-bar ${0.55 + (i % 6) * 0.11}s ease-in-out ${i * 0.03}s infinite alternate`
                      : undefined,
                    transition: "height 200ms",
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Progress */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            <span>Lesson narration</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/70">
            <div
              className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-200"
              style={{
                width: `${progress}%`,
                background:
                  "linear-gradient(90deg,var(--mint,#2dd4a8),var(--lime,#73ffb8))",
                boxShadow: "0 0 12px var(--mint,#2dd4a8)",
              }}
            />
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {status === "teaching" ? (
            <button
              onClick={handlePause}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-2 text-xs font-bold shadow hover:bg-white transition-transform hover:scale-105"
            >
              <Pause className="h-3.5 w-3.5" /> Pause
            </button>
          ) : (
            <button
              onClick={handleResume}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-primary-foreground shadow transition-transform hover:scale-105"
              style={{ background: "var(--gradient-button)" }}
            >
              <Play className="h-3.5 w-3.5" /> Resume
            </button>
          )}
          <button
            onClick={handleReplay}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-2 text-xs font-bold shadow hover:bg-white transition-transform hover:scale-105"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Replay
          </button>

          {/* Speed dropdown */}
          <div className="relative">
            <button
              onClick={() => {
                setSpeedOpen((v) => !v);
                setVoiceOpen(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-2 text-xs font-bold shadow hover:bg-white"
            >
              <Gauge className="h-3.5 w-3.5" /> {speed}x
              <ChevronDown className="h-3 w-3" />
            </button>
            {speedOpen && (
              <div className="absolute right-0 z-20 mt-1 flex flex-col overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-black/5 animate-scale-in">
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    onClick={() => {
                      setSpeed(s);
                      setSpeedOpen(false);
                    }}
                    className={`px-4 py-2 text-left text-xs font-bold hover:bg-muted ${
                      s === speed ? "text-primary" : ""
                    }`}
                  >
                    {s}x {s === 1 ? "· Normal" : ""}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Voice dropdown */}
          <div className="relative">
            <button
              onClick={() => {
                setVoiceOpen((v) => !v);
                setSpeedOpen(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-2 text-xs font-bold shadow hover:bg-white"
            >
              <Globe2 className="h-3.5 w-3.5" /> {voice.flag} Voice
              <ChevronDown className="h-3 w-3" />
            </button>
            {voiceOpen && (
              <div className="absolute right-0 z-20 mt-1 flex w-56 flex-col overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-black/5 animate-scale-in">
                {VOICES.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => {
                      setVoice(v);
                      setVoiceOpen(false);
                    }}
                    className={`flex items-center gap-2 px-3 py-2 text-left text-xs font-semibold hover:bg-muted ${
                      v.id === voice.id ? "text-primary" : ""
                    }`}
                  >
                    <span className="text-base">{v.flag}</span>
                    {v.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Live subtitles */}
      <div className="border-t border-white/40 bg-white/40 p-4">
        <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          <span>Live subtitles</span>
          <span>
            {currentSentenceIdx + 1} / {sentences.length}
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          {visibleSentences.map((sentence, offset) => {
            const si =
              Math.max(0, currentSentenceIdx - 1) + offset;
            const isCurrent = si === currentSentenceIdx;
            return (
              <p
                key={si}
                className="text-sm leading-relaxed transition-opacity"
                style={{ opacity: isCurrent ? 1 : 0.45 }}
              >
                {sentence.split(" ").map((w, wi) => {
                  const globalIdx = words.findIndex(
                    (x, idx) =>
                      x.si === si &&
                      words
                        .slice(0, idx)
                        .filter((y) => y.si === si).length === wi,
                  );
                  const spoken = globalIdx <= wordIdx && globalIdx !== -1;
                  const current = globalIdx === wordIdx;
                  return (
                    <span
                      key={wi}
                      className="transition-all duration-150"
                      style={{
                        color: spoken
                          ? "var(--foreground)"
                          : "hsl(var(--muted-foreground))",
                        fontWeight: current ? 800 : spoken ? 600 : 500,
                        background: current
                          ? "linear-gradient(120deg,var(--mint,#2dd4a8)44,var(--lime,#73ffb8)66)"
                          : "transparent",
                        padding: current ? "1px 4px" : undefined,
                        borderRadius: 6,
                      }}
                    >
                      {w}{" "}
                    </span>
                  );
                })}
              </p>
            );
          })}
        </div>
      </div>

      <style>{`
        @keyframes eq-bar {
          0% { transform: scaleY(0.35); }
          100% { transform: scaleY(1); }
        }
      `}</style>
    </div>
  );
}
