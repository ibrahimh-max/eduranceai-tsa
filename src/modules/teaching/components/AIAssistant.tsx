// AI Learning Assistant — persistent right-panel companion. Cursor / Raycast
// inspired: quick actions, message thread, minimal composer. Placeholder
// responses only — real model calls plug in later without UI changes.

import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  BookOpen,
  Mic,
  MicOff,
  RotateCcw,
  Sparkles,
  Wand2,
  HelpCircle,
} from "lucide-react";

type QuickActionId = "explain" | "example" | "simplify" | "quiz";
type Role = "user" | "assistant";
interface AssistantMsg {
  id: string;
  role: Role;
  text: string;
}

interface AIAssistantProps {
  topic: "time" | "plants";
  currentSubtitle?: string;
}

const QUICK_ACTIONS: {
  id: QuickActionId;
  label: string;
  icon: React.ReactNode;
}[] = [
  { id: "explain", label: "Explain again", icon: <RotateCcw className="h-3.5 w-3.5" /> },
  { id: "example", label: "Give an example", icon: <Sparkles className="h-3.5 w-3.5" /> },
  { id: "simplify", label: "Simplify", icon: <Wand2 className="h-3.5 w-3.5" /> },
  { id: "quiz", label: "Quiz me", icon: <HelpCircle className="h-3.5 w-3.5" /> },
];

function makeReply(topic: "time" | "plants", intent: QuickActionId | "chat", input: string): string {
  const isTime = topic === "time";
  if (intent === "explain") {
    return isTime
      ? "Here's the shorter version — motion means position changes over time. Speed simply tells you how quickly. Distance divided by time gives you speed. That's the whole idea."
      : "Plants take three things — sunlight, water, and CO₂ — and combine them inside their leaves to build glucose. Oxygen is released as a by-product. That's photosynthesis in one line.";
  }
  if (intent === "example") {
    return isTime
      ? "Imagine a bicycle covering 20 km in 2 hours. Speed = 20 ÷ 2 = 10 km/h. Change either number and the speed changes with it."
      : "Look at a money plant on a windowsill. Sunlight hits the leaves, roots pull water, air provides CO₂ — every leaf is quietly running a food factory.";
  }
  if (intent === "simplify") {
    return isTime
      ? "Speed = how far you go, divided by how long it took. That's it."
      : "Plants eat sunlight — with water and air — and give back oxygen. That's photosynthesis.";
  }
  if (intent === "quiz") {
    return isTime
      ? "Quick check: a train covers 240 km in 3 hours. What is its speed? (Type your answer.)"
      : "Quick check: which gas do plants take in during photosynthesis — oxygen or carbon dioxide? (Type your answer.)";
  }
  // Free-form chat placeholder.
  const q = input.toLowerCase();
  if (isTime) {
    if (q.includes("speed")) return "Speed is distance divided by time. If you cover more ground in less time, your speed is higher.";
    if (q.includes("motion")) return "Anything whose position changes with time is in motion. A rolling ball, a walking person, a spinning fan blade.";
    if (q.includes("unit")) return "Time in seconds, distance in metres, speed in metres per second (m/s) or kilometres per hour (km/h).";
    return "Great question. This lesson is about how time, distance and speed connect. Ask me for an example if you'd like one.";
  }
  if (q.includes("photo")) return "Photosynthesis is how leaves make food using sunlight, water and CO₂ — producing glucose and oxygen.";
  if (q.includes("root")) return "Roots anchor the plant and pull water and minerals up from the soil.";
  if (q.includes("leaf") || q.includes("leaves")) return "Leaves are the plant's food factories — they contain chlorophyll, which traps sunlight.";
  return "Good question. This lesson covers how plants stay alive. Ask me to simplify, or say 'quiz me' to test yourself.";
}

export function AIAssistant({ topic, currentSubtitle }: AIAssistantProps) {
  const [messages, setMessages] = useState<AssistantMsg[]>(() => [
    {
      id: "welcome",
      role: "assistant",
      text:
        topic === "time"
          ? "I'm your learning assistant. Ask me anything about time, motion or speed — or use a quick action below."
          : "I'm your learning assistant. Ask me anything about plants and how they live — or use a quick action below.",
    },
  ]);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [recording, setRecording] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 99999, behavior: "smooth" });
  }, [messages, typing]);

  const push = (role: Role, msg: string) =>
    setMessages((m) => [...m, { id: crypto.randomUUID(), role, text: msg }]);

  const respond = (intent: QuickActionId | "chat", userText: string) => {
    setTyping(true);
    window.setTimeout(() => {
      push("assistant", makeReply(topic, intent, userText));
      setTyping(false);
    }, 550);
  };

  const runAction = (id: QuickActionId) => {
    const label = QUICK_ACTIONS.find((a) => a.id === id)?.label ?? "";
    push("user", label);
    respond(id, label);
  };

  const send = () => {
    const q = text.trim();
    if (!q) return;
    push("user", q);
    setText("");
    respond("chat", q);
    inputRef.current?.focus();
  };

  const toggleRecord = () => {
    setRecording((r) => {
      const next = !r;
      if (r) setText((t) => (t ? t : "Voice doubt (placeholder transcript)"));
      return next;
    });
  };

  return (
    <div className="flex h-full flex-col bg-white/40 backdrop-blur">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="grid h-8 w-8 place-items-center rounded-xl bg-foreground text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold">Learning Assistant</div>
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Ready to help
            </div>
          </div>
        </div>
      </div>

      {/* Context strip */}
      {currentSubtitle && (
        <div className="border-b border-border/60 bg-muted/30 px-4 py-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Teacher is saying
          </div>
          <div className="mt-1 line-clamp-2 text-xs text-foreground/75">
            {currentSubtitle}
          </div>
        </div>
      )}

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={
                m.role === "user"
                  ? "max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground"
                  : "max-w-[92%] rounded-2xl rounded-tl-sm border border-border/60 bg-white/80 px-3.5 py-2 text-sm text-foreground/90"
              }
            >
              {m.text}
            </div>
          </div>
        ))}
        {typing && (
          <div className="flex justify-start">
            <div className="rounded-2xl border border-border/60 bg-white/80 px-3.5 py-2">
              <span className="flex gap-1">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary" />
                <span
                  className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary"
                  style={{ animationDelay: "120ms" }}
                />
                <span
                  className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary"
                  style={{ animationDelay: "240ms" }}
                />
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Quick actions */}
      <div className="border-t border-border/60 px-3 pt-3">
        <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Quick actions
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {QUICK_ACTIONS.map((a) => (
            <button
              key={a.id}
              onClick={() => runAction(a.id)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border/60 bg-white/70 px-2.5 py-2 text-[12px] font-semibold text-foreground/80 transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
            >
              {a.icon}
              {a.label}
            </button>
          ))}
        </div>
      </div>

      {/* Composer */}
      <form
        className="border-t border-border/60 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <div className="relative flex items-end gap-2 rounded-xl border border-border/60 bg-white/90 focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/20">
          <textarea
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            placeholder={recording ? "Listening…" : "Ask anything about this lesson…"}
            disabled={recording}
            className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-3 py-2.5 text-sm outline-none placeholder:text-muted-foreground disabled:opacity-60"
          />
          <div className="flex items-center gap-1 pr-1.5 pb-1.5">
            <button
              type="button"
              onClick={toggleRecord}
              aria-label={recording ? "Stop recording" : "Record voice doubt"}
              className={`grid h-8 w-8 place-items-center rounded-lg transition-colors ${
                recording
                  ? "bg-red-500 text-white"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {recording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <button
              type="submit"
              disabled={!text.trim()}
              aria-label="Send"
              className="grid h-8 w-8 place-items-center rounded-lg bg-foreground text-white transition-opacity hover:opacity-90 disabled:opacity-30"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <BookOpen className="h-3 w-3" />
            {topic === "time" ? "Time & Motion" : "Life Processes in Plants"}
          </span>
          <span>Enter to send · Shift+Enter for a new line</span>
        </div>
      </form>
    </div>
  );
}
