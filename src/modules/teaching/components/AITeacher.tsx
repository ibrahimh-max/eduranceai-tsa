// AI Teacher panel — auto-narrating, self-controlling lesson companion.
// Subtitle panel · Waveform · Progress · Status · Voice / Speed / Replay / Pause.

import { useState } from "react";
import {
  ChevronDown,
  Gauge,
  Globe2,
  GraduationCap,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import {
  TEACHER_SPEEDS,
  TEACHER_VOICES,
  useAITeacher,
  type TeacherSpeed,
  type TeacherStatus,
} from "../ai/useAITeacher";
import type { NarrationTopic } from "../ai/narration";

interface AITeacherProps {
  topic: NarrationTopic;
  activityIndex: number;
  /** Bumped whenever the student completes the current activity. */
  interactionCompleteToken: number;
}

const STATUS_LABEL: Record<TeacherStatus, string> = {
  idle: "Getting ready…",
  teaching: "Teaching…",
  paused: "Paused",
  awaiting: "Your turn — try the activity",
  finished: "Lesson complete",
};

const STATUS_COLOR: Record<TeacherStatus, string> = {
  idle: "var(--muted-foreground)",
  teaching: "var(--mint, #2dd4a8)",
  paused: "var(--coin, #f5c518)",
  awaiting: "var(--coin, #f5c518)",
  finished: "var(--lime, #73ffb8)",
};

export function AITeacher({ topic, activityIndex, interactionCompleteToken }: AITeacherProps) {
  const {
    segments,
    segmentIdx,
    current,
    status,
    progress,
    speed,
    setSpeed,
    voice,
    setVoice,
    pause,
    resume,
    replay,
  } = useAITeacher({ topic, activityIndex, interactionCompleteToken });

  const [voiceOpen, setVoiceOpen] = useState(false);
  const [speedOpen, setSpeedOpen] = useState(false);

  const speaking = status === "teaching";
  const prev = segmentIdx > 0 ? segments[segmentIdx - 1] : undefined;
  const next = segmentIdx < segments.length - 1 ? segments[segmentIdx + 1] : undefined;

  return (
    <div className="glass relative flex flex-col overflow-hidden rounded-3xl">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-white/40 p-4">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="relative grid h-11 w-11 place-items-center rounded-2xl text-primary-foreground shadow-md"
            style={{ background: "var(--gradient-button)" }}
          >
            <GraduationCap className="h-5 w-5" />
            {speaking && (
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
                  backgroundColor: STATUS_COLOR[status],
                  boxShadow: `0 0 10px ${STATUS_COLOR[status]}`,
                  animation: speaking ? "pulse 1.2s ease-in-out infinite" : undefined,
                }}
              />
              <span className="font-semibold" style={{ color: STATUS_COLOR[status] }}>
                {STATUS_LABEL[status]}
              </span>
            </div>
          </div>
        </div>
        <div className="hidden items-center gap-1 rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground sm:flex">
          <Globe2 className="h-3.5 w-3.5" />
          {voice.flag}{" "}
          {voice.lang.startsWith("en-GB")
            ? "British"
            : voice.lang.startsWith("en-IN")
              ? "Indian"
              : "English"}
        </div>
      </div>

      {/* Waveform + orb */}
      <div className="flex flex-col gap-4 p-5">
        <div className="relative flex items-center gap-4 rounded-2xl bg-white/60 p-4">
          <div className="relative grid h-16 w-16 shrink-0 place-items-center">
            {speaking && (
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
              const active = speaking;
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

        {/* Narration progress */}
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
                background: "linear-gradient(90deg,var(--mint,#2dd4a8),var(--lime,#73ffb8))",
                boxShadow: "0 0 12px var(--mint,#2dd4a8)",
              }}
            />
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {speaking ? (
            <button
              onClick={pause}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-2 text-xs font-bold shadow transition-transform hover:scale-105 hover:bg-white"
            >
              <Pause className="h-3.5 w-3.5" /> Pause
            </button>
          ) : (
            <button
              onClick={resume}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-primary-foreground shadow transition-transform hover:scale-105"
              style={{ background: "var(--gradient-button)" }}
            >
              <Play className="h-3.5 w-3.5" /> Resume
            </button>
          )}
          <button
            onClick={replay}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-2 text-xs font-bold shadow transition-transform hover:scale-105 hover:bg-white"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Replay
          </button>

          {/* Speed */}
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
              <div className="animate-scale-in absolute right-0 z-20 mt-1 flex flex-col overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-black/5">
                {TEACHER_SPEEDS.map((s) => (
                  <button
                    key={s}
                    onClick={() => {
                      setSpeed(s as TeacherSpeed);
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

          {/* Voice */}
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
              <div className="animate-scale-in absolute right-0 z-20 mt-1 flex w-56 flex-col overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-black/5">
                {TEACHER_VOICES.map((v) => (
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

      {/* Subtitle panel */}
      <div className="border-t border-white/40 bg-white/50 p-4">
        <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
          Live subtitles
        </div>
        <div className="flex flex-col gap-1.5 text-sm leading-relaxed">
          {prev && (
            <p className="text-foreground/40 line-clamp-1">{prev.text}</p>
          )}
          <p className="font-semibold text-foreground">{current?.text ?? "…"}</p>
          {next && (
            <p className="text-foreground/45 line-clamp-1">{next.text}</p>
          )}
        </div>
      </div>
    </div>
  );
}
