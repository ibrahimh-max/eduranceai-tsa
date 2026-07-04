import { useEffect, useRef, useState } from "react";
import { Mic, Play, Pause, RotateCcw, Sparkles, Volume2 } from "lucide-react";

type Status = "idle" | "listening" | "speaking" | "paused";

const scripts: Record<"time" | "plants", string> = {
  time:
    "Speed is how fast something moves. It equals distance divided by time. A car covering one hundred kilometres in two hours moves at fifty kilometres per hour.",
  plants:
    "Plants make food using sunlight, water and carbon dioxide. This amazing process is called photosynthesis and it also gives us oxygen to breathe.",
};

const SPEEDS = [0.75, 1, 1.25, 1.5] as const;

export function VoiceTutor({ topic }: { topic: "time" | "plants" }) {
  const [status, setStatus] = useState<Status>("idle");
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [wordIdx, setWordIdx] = useState(-1);
  const timers = useRef<number[]>([]);

  const script = scripts[topic];
  const words = script.split(" ");

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  useEffect(() => () => clearTimers(), []);
  useEffect(() => {
    clearTimers();
    setStatus("idle");
    setWordIdx(-1);
  }, [topic]);

  const startSpeaking = (fromWord = 0) => {
    clearTimers();
    setStatus("speaking");
    const perWord = 320 / speed;
    words.forEach((_, i) => {
      if (i < fromWord) return;
      const t = window.setTimeout(() => setWordIdx(i), (i - fromWord) * perWord);
      timers.current.push(t);
    });
    const done = window.setTimeout(
      () => {
        setStatus("idle");
        setWordIdx(-1);
      },
      (words.length - fromWord) * perWord + 400,
    );
    timers.current.push(done);
  };

  const handleMic = () => {
    clearTimers();
    setStatus("listening");
    setWordIdx(-1);
    const t = window.setTimeout(() => startSpeaking(0), 1800);
    timers.current.push(t);
  };

  const handlePlay = () => {
    if (status === "speaking") return;
    startSpeaking(status === "paused" ? Math.max(wordIdx, 0) : 0);
  };

  const handlePause = () => {
    if (status !== "speaking") return;
    clearTimers();
    setStatus("paused");
  };

  const handleReplay = () => {
    setWordIdx(-1);
    startSpeaking(0);
  };

  const statusLabel =
    status === "listening"
      ? "Listening…"
      : status === "speaking"
        ? "AI is explaining…"
        : status === "paused"
          ? "Paused"
          : "Idle · Tap the mic";

  const statusColor =
    status === "listening"
      ? "var(--streak, #ff7849)"
      : status === "speaking"
        ? "var(--mint, #2dd4a8)"
        : status === "paused"
          ? "var(--coin, #f5c518)"
          : "hsl(var(--muted-foreground))";

  return (
    <div className="glass relative flex flex-col overflow-hidden rounded-3xl">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-white/40 p-4">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="relative grid h-10 w-10 place-items-center rounded-2xl text-white shadow-md"
            style={{ background: "var(--gradient-button)" }}
          >
            <Sparkles className="h-5 w-5" />
            {status === "speaking" && (
              <span className="absolute inset-0 rounded-2xl border-2 border-white/70 animate-ping" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 truncate font-bold">
              <span>🎙</span> AI Teacher
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: statusColor,
                  boxShadow:
                    status !== "idle" ? `0 0 10px ${statusColor}` : undefined,
                  animation:
                    status !== "idle" ? "pulse 1.2s ease-in-out infinite" : undefined,
                }}
              />
              <span className="font-semibold" style={{ color: statusColor }}>
                {statusLabel}
              </span>
            </div>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-1 rounded-full bg-white/70 px-2 py-1 text-xs text-muted-foreground">
          <Volume2 className="h-3.5 w-3.5" /> Demo
        </div>
      </div>

      {/* Mic + waveform */}
      <div className="relative flex flex-col items-center gap-4 p-6">
        <div className="relative grid place-items-center">
          {/* pulse rings when active */}
          {(status === "listening" || status === "speaking") && (
            <>
              <span
                className="absolute h-28 w-28 rounded-full opacity-40 animate-ping"
                style={{ backgroundColor: statusColor }}
              />
              <span
                className="absolute h-24 w-24 rounded-full opacity-30"
                style={{
                  backgroundColor: statusColor,
                  animation: "pulse 1.6s ease-in-out infinite",
                }}
              />
            </>
          )}
          <button
            onClick={handleMic}
            aria-label="Talk to AI Teacher"
            className="relative grid h-20 w-20 place-items-center rounded-full text-white shadow-xl transition-transform hover:scale-105 active:scale-95"
            style={{
              background:
                status === "listening"
                  ? "linear-gradient(135deg,#ff7849,#ff4d6d)"
                  : "var(--gradient-button)",
            }}
          >
            <Mic className="h-8 w-8" />
          </button>
        </div>

        {/* Equalizer / waveform */}
        <div className="flex h-12 items-end gap-1">
          {Array.from({ length: 22 }).map((_, i) => {
            const active = status === "speaking" || status === "listening";
            const h = active ? 6 + ((i * 7) % 30) + 6 : 6;
            return (
              <span
                key={i}
                className="w-1.5 rounded-full"
                style={{
                  height: `${h}px`,
                  background: active
                    ? "linear-gradient(180deg,var(--mint,#2dd4a8),var(--lime,#73ffb8))"
                    : "hsl(var(--muted))",
                  animation: active
                    ? `eq-bar ${0.6 + (i % 5) * 0.12}s ease-in-out ${i * 0.04}s infinite alternate`
                    : undefined,
                  transition: "height 200ms",
                }}
              />
            );
          })}
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={handlePlay}
            className="grid h-10 w-10 place-items-center rounded-full bg-white/80 text-foreground shadow hover:bg-white transition-transform hover:scale-105"
            aria-label="Play"
          >
            <Play className="h-4 w-4" />
          </button>
          <button
            onClick={handlePause}
            className="grid h-10 w-10 place-items-center rounded-full bg-white/80 text-foreground shadow hover:bg-white transition-transform hover:scale-105"
            aria-label="Pause"
          >
            <Pause className="h-4 w-4" />
          </button>
          <button
            onClick={handleReplay}
            className="grid h-10 w-10 place-items-center rounded-full bg-white/80 text-foreground shadow hover:bg-white transition-transform hover:scale-105"
            aria-label="Replay"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        {/* Speed */}
        <div className="flex items-center gap-1 rounded-full bg-white/70 p-1 text-xs font-bold">
          {SPEEDS.map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`rounded-full px-2.5 py-1 transition-colors ${
                speed === s
                  ? "bg-primary text-primary-foreground shadow"
                  : "text-foreground/70 hover:bg-white"
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      {/* Subtitles */}
      <div className="border-t border-white/40 p-4">
        <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Subtitles
        </div>
        <p className="text-sm leading-relaxed">
          {words.map((w, i) => {
            const spoken = i <= wordIdx;
            const current = i === wordIdx;
            return (
              <span
                key={i}
                className="transition-all duration-150"
                style={{
                  color: spoken ? "var(--foreground)" : "hsl(var(--muted-foreground))",
                  fontWeight: current ? 800 : spoken ? 600 : 500,
                  background: current
                    ? "linear-gradient(120deg,var(--mint,#2dd4a8)33,var(--lime,#73ffb8)55)"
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
