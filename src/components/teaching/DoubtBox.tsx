import { useState, useRef, useEffect } from "react";
import { Send, Bot, User, Mic, Square } from "lucide-react";


interface Msg {
  from: "user" | "bot";
  text: string;
}

const demoAnswers = (topic: "time" | "plants", q: string): string => {
  const lower = q.toLowerCase();
  if (topic === "time") {
    if (lower.includes("speed"))
      return "Speed = Distance ÷ Time. If a car covers 100 km in 2 hours, its speed is 50 km/h. Try changing the sliders!";
    if (lower.includes("motion"))
      return "Motion happens when an object changes its position over time. A rolling ball is in motion; a book on your desk is not.";
    if (lower.includes("time"))
      return "We measure short time with a stopwatch (seconds) and long time with clocks and calendars.";
    return "Great question! Time and motion are all about position changing. Try dragging the car and pressing Start to see it in action.";
  }
  if (lower.includes("photo"))
    return "Photosynthesis is how leaves make food using sunlight, water and CO₂. It produces glucose and oxygen!";
  if (lower.includes("water"))
    return "Roots pull water from the soil. The water travels up the stem to the leaves — like a natural straw.";
  if (lower.includes("root"))
    return "Roots anchor the plant and absorb water and nutrients from the soil.";
  return "Cool question! Try dragging Sunlight, Water and CO₂ onto the plant — watch the food meter fill up.";
};

export function DoubtBox({ topic }: { topic: "time" | "plants" }) {
  const [messages, setMessages] = useState<Msg[]>([
    {
      from: "bot",
      text:
        topic === "time"
          ? "Hi! I'm Edu 🤖. Ask me anything about time, motion or speed."
          : "Hi! I'm Edu 🤖. Ask me anything about plants and how they live.",
    },
  ]);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [recording, setRecording] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 99999, behavior: "smooth" });
  }, [messages, typing]);

  // Voice-record UI only — real transcription will hook in later.
  const toggleRecord = () => {
    setRecording((r) => {
      const next = !r;
      if (r) {
        // Stopping — drop a placeholder transcript into the input.
        setText((t) => (t ? t : "🎙️ Voice doubt (placeholder transcript)"));
      }
      return next;
    });
  };


  const send = () => {
    const q = text.trim();
    if (!q) return;
    setMessages((m) => [...m, { from: "user", text: q }]);
    setText("");
    setTyping(true);
    setTimeout(() => {
      setMessages((m) => [...m, { from: "bot", text: demoAnswers(topic, q) }]);
      setTyping(false);
    }, 700);
  };

  const suggestions =
    topic === "time"
      ? ["What is speed?", "What is motion?", "How do we measure time?"]
      : ["What is photosynthesis?", "How do roots work?", "Why do leaves need sunlight?"];

  return (
    <div className="glass flex h-full min-h-96 flex-col overflow-hidden rounded-3xl">
      <div className="flex items-center gap-3 border-b border-white/40 p-4">
        <div
          className="grid h-10 w-10 place-items-center rounded-2xl text-primary-foreground shadow-md"
          style={{ background: "var(--gradient-button)" }}
        >
          <Bot className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="truncate font-bold">Ask Edu — AI Doubt Box</div>
          <div className="text-xs text-muted-foreground">Demo responses · not real AI</div>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4 min-h-64 max-h-96">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`flex gap-2 animate-fade-in ${m.from === "user" ? "justify-end" : ""}`}
          >
            {m.from === "bot" && (
              <div
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-white"
                style={{ background: "var(--gradient-plant)" }}
              >
                <Bot className="h-4 w-4" />
              </div>
            )}
            <div
              className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                m.from === "user"
                  ? "bg-primary text-primary-foreground font-medium"
                  : "bg-white/85 text-foreground"
              }`}
            >
              {m.text}
            </div>
            {m.from === "user" && (
              <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/80">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
        ))}
        {typing && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <div
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-white"
              style={{ background: "var(--gradient-plant)" }}
            >
              <Bot className="h-4 w-4" />
            </div>
            <span className="flex gap-1">
              <span className="h-2 w-2 animate-bounce rounded-full bg-primary" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-primary" style={{ animationDelay: "120ms" }} />
              <span className="h-2 w-2 animate-bounce rounded-full bg-primary" style={{ animationDelay: "240ms" }} />
            </span>
          </div>
        )}
      </div>

      <div className="border-t border-white/40 p-3">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {suggestions.map((s) => (
            <button
              key={s}
              onClick={() => {
                setText(s);
              }}
              className="rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-semibold text-foreground/70 hover:bg-white"
            >
              {s}
            </button>
          ))}
        </div>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={recording ? "🎙️ Recording… tap stop when done" : "Type your doubt…"}
            disabled={recording}
            className="min-w-0 flex-1 rounded-2xl border border-white/60 bg-white/80 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary disabled:opacity-70"
          />
          <button
            type="button"
            onClick={toggleRecord}
            aria-label={recording ? "Stop recording" : "Record voice doubt"}
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl shadow-md transition-transform hover:scale-105 ${
              recording ? "bg-red-500 text-white animate-pulse" : "bg-white/80 text-foreground"
            }`}
          >
            {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="submit"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow-md transition-transform hover:scale-105"
            style={{ background: "var(--gradient-button)" }}
            aria-label="Send"
          >
            <Send className="h-4 w-4" />
          </button>

        </form>
      </div>
    </div>
  );
}
