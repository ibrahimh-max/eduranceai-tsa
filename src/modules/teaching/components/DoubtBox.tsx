// DoubtBox — chat panel scoped to the current lesson. Talks to the
// askDoubt server function which calls the OpenAI-compatible Lovable AI
// Gateway. Only answers about the current lesson and concept.

import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUp, BookOpen, Bot, Mic, MicOff, Sparkles, User } from "lucide-react";
import { askDoubt } from "@/lib/doubt.functions";

// Minimal typing for the Web Speech API — supported in Chromium browsers.
interface SpeechRecognitionResultLike extends ArrayLike<{ transcript: string }> {
  isFinal: boolean;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;
function getSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

interface Msg {
  id: string;
  role: "user" | "assistant";
  content: string;
}

interface DoubtBoxProps {
  lessonTitle: string;
  subject: string;
  concept: string;
  notes: string[];
}

export function DoubtBox({ lessonTitle, subject, concept, notes }: DoubtBoxProps) {
  const ask = useServerFn(askDoubt);
  const [messages, setMessages] = useState<Msg[]>([
    {
      id: "welcome",
      role: "assistant",
      content: `Hi! I'm your AI teacher for "${lessonTitle}". Ask anything about ${concept}.`,
    },
  ]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  // Tracks whether the user explicitly asked recognition to stop. Without
  // this, we can't tell an intentional stop apart from the engine ending
  // the session on its own (long silence, network hiccup) — the latter
  // should restart transparently, per `continuous` actually meaning
  // "keep listening until I say stop," not "stop after a few seconds."
  const manualStopRef = useRef(false);
  const [listening, setListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);

  useEffect(() => {
    setVoiceSupported(!!getSpeechRecognition());
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 99999, behavior: "smooth" });
  }, [messages, busy]);

  // Stop listening for good on unmount — otherwise the onend-restart loop
  // below would keep the mic open after the panel is gone.
  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      recognitionRef.current?.stop();
    };
  }, []);

  const toggleVoice = () => {
    const Ctor = getSpeechRecognition();
    if (!Ctor) return;
    if (listening) {
      manualStopRef.current = true;
      recognitionRef.current?.stop();
      return;
    }
    manualStopRef.current = false;
    const rec = new Ctor();
    rec.lang = "en-IN";
    // continuous + interim keeps the mic open across natural pauses in
    // speech instead of the engine cutting off after a couple of seconds
    // of silence, which is what continuous=false/interimResults=false did.
    rec.interimResults = true;
    rec.continuous = true;
    rec.onresult = (e) => {
      // Only commit FINAL results — interim ones repeat/grow across
      // callbacks and would duplicate text if appended directly.
      let finalText = "";
      const start = e.resultIndex ?? 0;
      for (let i = start; i < e.results.length; i++) {
        const result = e.results[i];
        if (result?.isFinal) finalText += result[0]?.transcript ?? "";
      }
      if (finalText) {
        setText((t) => (t ? `${t} ${finalText}` : finalText).trim());
      }
    };
    rec.onerror = () => {
      // A persistent error (e.g. permission denied) shouldn't loop forever.
      manualStopRef.current = true;
      setListening(false);
    };
    rec.onend = () => {
      if (manualStopRef.current) {
        setListening(false);
        return;
      }
      // Engine ended the session on its own — restart transparently so
      // "continuous" actually holds until the user stops it themselves.
      try {
        rec.start();
      } catch {
        setListening(false);
      }
    };
    recognitionRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const send = async () => {
    const q = text.trim();
    if (!q || busy) return;
    const userMsg: Msg = { id: crypto.randomUUID(), role: "user", content: q };
    const history = messages
      .filter((m) => m.id !== "welcome")
      .map((m) => ({ role: m.role, content: m.content }));
    setMessages((m) => [...m, userMsg]);
    setText("");
    setBusy(true);
    setError(null);
    try {
      const { answer } = await ask({
        data: {
          lessonTitle,
          subject,
          concept,
          notes,
          question: q,
          history,
        },
      });
      setMessages((m) => [
        ...m,
        { id: crypto.randomUUID(), role: "assistant", content: answer },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  return (
    <div className="flex h-full min-h-[420px] flex-col bg-white/60 backdrop-blur">
      <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="grid h-8 w-8 place-items-center rounded-xl bg-foreground text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold">AI Doubt Box</div>
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Ready to help
            </div>
          </div>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex gap-2 ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            {m.role === "assistant" && (
              <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-foreground text-white">
                <Bot className="h-3.5 w-3.5" />
              </div>
            )}
            <div
              className={
                m.role === "user"
                  ? "max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground whitespace-pre-wrap"
                  : "max-w-[85%] rounded-2xl rounded-tl-sm border border-border/60 bg-white/80 px-3.5 py-2 text-sm text-foreground/90 whitespace-pre-wrap"
              }
            >
              {m.content}
            </div>
            {m.role === "user" && (
              <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/80">
                <User className="h-3.5 w-3.5" />
              </div>
            )}
          </div>
        ))}
        {busy && (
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
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}
      </div>

      <form
        className="border-t border-border/60 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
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
                void send();
              }
            }}
            rows={1}
            placeholder={`Ask about ${concept}…`}
            disabled={busy}
            className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-3 py-2.5 text-sm outline-none placeholder:text-muted-foreground disabled:opacity-60"
          />
          {voiceSupported && (
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={listening ? "Stop voice input" : "Start voice input"}
              className={`mb-1.5 grid h-8 w-8 place-items-center rounded-lg transition-colors ${
                listening
                  ? "bg-rose-500 text-white animate-pulse"
                  : "bg-white/70 text-foreground hover:bg-white"
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}
          <button
            type="submit"
            disabled={!text.trim() || busy}
            aria-label="Send"
            className="mb-1.5 mr-1.5 grid h-8 w-8 place-items-center rounded-lg bg-foreground text-white transition-opacity hover:opacity-90 disabled:opacity-30"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <BookOpen className="h-3 w-3" />
            {concept}
          </span>
          <span>Only answers about this lesson</span>
        </div>
      </form>
    </div>
  );
}
