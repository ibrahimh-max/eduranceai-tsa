import { createFileRoute, Link } from "@tanstack/react-router";
import { AppLayout } from "@/components/AppLayout";
import { Stethoscope, ArrowRight, CheckCircle2 } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/diagnostic")({
  head: () => ({
    meta: [
      { title: "Diagnostic — Edurance" },
      {
        name: "description",
        content: "Quick check to see what you already know before we start.",
      },
    ],
  }),
  component: DiagnosticPage,
});

const questions = [
  {
    q: "What unit do we use to measure short periods of time?",
    options: ["Seconds", "Kilometers", "Liters", "Grams"],
    correct: 0,
  },
  {
    q: "Which is an example of motion?",
    options: ["A sleeping cat", "A rolling ball", "A stone on the ground", "A parked car"],
    correct: 1,
  },
  {
    q: "Plants make their food using...",
    options: ["Meat", "Sunlight", "Rocks", "Plastic"],
    correct: 1,
  },
];

function DiagnosticPage() {
  const [selected, setSelected] = useState<Record<number, number>>({});

  return (
    <AppLayout>
      <div className="flex flex-col gap-6">
        <div className="glass rounded-3xl p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div
              className="grid h-12 w-12 place-items-center rounded-2xl text-white shadow-md"
              style={{ background: "var(--gradient-time)" }}
            >
              <Stethoscope className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Step 1 of 3
              </p>
              <h1 className="text-2xl font-bold sm:text-3xl">
                Let&apos;s see what you know!
              </h1>
            </div>
          </div>
          <p className="mt-3 text-muted-foreground">
            Answer a few quick questions so we can tailor your lesson.
          </p>
        </div>

        <div className="flex flex-col gap-4">
          {questions.map((item, idx) => (
            <div key={idx} className="glass rounded-3xl p-5 sm:p-6">
              <h3 className="text-base font-bold sm:text-lg">
                {idx + 1}. {item.q}
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {item.options.map((opt, oi) => {
                  const picked = selected[idx] === oi;
                  return (
                    <button
                      key={oi}
                      onClick={() =>
                        setSelected((s) => ({ ...s, [idx]: oi }))
                      }
                      className={`flex items-center justify-between rounded-2xl border-2 px-4 py-3 text-left text-sm font-semibold transition-all ${
                        picked
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-transparent bg-white/60 text-foreground/80 hover:bg-white/80"
                      }`}
                    >
                      <span>{opt}</span>
                      {picked && (
                        <CheckCircle2 className="h-5 w-5 text-primary" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <Link
            to="/teaching"
            className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02]"
            style={{ background: "var(--gradient-button)" }}
          >
            Continue to Teaching
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </AppLayout>
  );
}
