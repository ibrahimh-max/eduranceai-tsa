import { Link } from "@tanstack/react-router";
import { Play, Clock, Leaf } from "lucide-react";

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
  const Icon = gradient === "time" ? Clock : Leaf;

  return (
    <article className="glass floating card-hover group flex flex-col overflow-hidden rounded-[28px]">
      {/* Placeholder background container */}
      <div
        className={`relative h-56 w-full placeholder-bg ${gradientClass} sm:h-60`}
        aria-label="Background Placeholder"
      >
        <div className="absolute inset-0 grid place-items-center">
          <div className="glass flex items-center gap-2 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-foreground/80">
            Background Placeholder
          </div>
        </div>

        {/* Floating decorative icon */}
        <div className="absolute right-4 top-4 grid h-12 w-12 place-items-center rounded-2xl bg-white/85 text-foreground shadow-lg backdrop-blur animate-float-slow">
          <Icon className="h-5 w-5" strokeWidth={2.5} />
        </div>

        <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-foreground shadow-sm">
          {badge}
        </span>

        <div className="absolute bottom-3 left-4 flex items-center gap-1.5 text-[11px] font-semibold text-white/95 drop-shadow">
          <span className="h-1.5 w-1.5 rounded-full bg-white" />
          {progress > 0 ? "In progress" : "New lesson"}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-5 p-6">
        <div className="flex flex-col gap-2">
          <h3 className="font-display text-2xl font-bold leading-tight tracking-tight text-foreground">
            {title}
          </h3>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>

        <div className="mt-auto flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-foreground/60">
            <span>Progress</span>
            <span className="tabular-nums text-foreground">{progress}%</span>
          </div>
          <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/70 ring-1 ring-inset ring-black/5">
            <div
              className={`relative h-full rounded-full ${gradientClass} transition-[width] duration-1000 ease-out`}
              style={{ width: `${progress}%` }}
            >
              <span className="absolute inset-0 opacity-40 shimmer-loading" />
            </div>
          </div>

          <Link
            to="/diagnostic"
            className="btn-primary mt-2 inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm"
          >
            <Play className="h-4 w-4 fill-current" />
            Start Lesson
          </Link>
        </div>
      </div>
    </article>
  );
}
