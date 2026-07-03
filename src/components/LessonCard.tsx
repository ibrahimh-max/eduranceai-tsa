import { Link } from "@tanstack/react-router";
import { Play, Sparkles } from "lucide-react";

interface LessonCardProps {
  title: string;
  description: string;
  progress: number;
  gradient: "time" | "plant";
  badge: string;
}

export function LessonCard({
  title,
  description,
  progress,
  gradient,
  badge,
}: LessonCardProps) {
  const gradientClass =
    gradient === "time" ? "gradient-time" : "gradient-plant";

  return (
    <article className="glass group flex flex-col overflow-hidden rounded-3xl transition-transform duration-300 hover:-translate-y-1 hover:shadow-xl">
      {/* Background image placeholder */}
      <div
        className={`relative h-48 w-full ${gradientClass} sm:h-56`}
        aria-label="Background Placeholder"
      >
        <div className="absolute inset-0 grid place-items-center">
          <div className="glass flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider text-foreground/80">
            <Sparkles className="h-4 w-4" />
            Background Placeholder
          </div>
        </div>
        <span className="absolute left-4 top-4 rounded-full bg-white/85 px-3 py-1 text-xs font-bold text-foreground shadow-sm">
          {badge}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
        <div className="flex flex-col gap-2">
          <h3 className="text-xl font-bold text-foreground sm:text-2xl">
            {title}
          </h3>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>

        <div className="mt-auto flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs font-semibold text-foreground/70">
            <span>Progress</span>
            <span>{progress}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/60">
            <div
              className={`h-full rounded-full ${gradientClass} transition-all duration-500`}
              style={{ width: `${progress}%` }}
            />
          </div>

          <Link
            to="/diagnostic"
            className="mt-2 inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98]"
            style={{ background: "var(--gradient-button)" }}
          >
            <Play className="h-4 w-4 fill-current" />
            Start Lesson
          </Link>
        </div>
      </div>
    </article>
  );
}
