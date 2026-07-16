// Simulation Stage — the center of the Teaching screen.
// Renders the current lesson activity and exposes navigation callbacks so
// the parent page can track lesson progress.

import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import {
  ClickableHotspots,
  DragDrop,
  InteractiveCards,
  MatchPairs,
  OrderSequence,
  SortBuckets,
} from "@/modules/teaching/interactions";
import { MotionSim } from "@/components/teaching/MotionSim";
import { PlantSim } from "@/components/teaching/PlantSim";
import type { Activity } from "@/modules/teaching/data/lessons";

interface SimulationStageProps {
  activity: Activity;
  index: number;
  total: number;
  onNext: () => void;
  onPrev: () => void;
  onComplete: () => void;
}

export function SimulationStage({
  activity,
  index,
  total,
  onNext,
  onPrev,
  onComplete,
}: SimulationStageProps) {
  return (
    <div className="glass overflow-hidden rounded-3xl">
      {/* Stage header */}
      <div
        className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6"
        style={{ background: "var(--gradient-hero)" }}
      >
        <div className="min-w-0 text-white">
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] opacity-90">
            Activity {index + 1} of {total} · {activity.kind}
          </div>
          <h3 className="mt-0.5 truncate font-display text-lg font-extrabold sm:text-xl">
            {activity.title}
          </h3>
        </div>
        <Sparkles className="h-5 w-5 shrink-0 text-white/90" />
      </div>

      {/* Stage body */}
      <div className="p-5 sm:p-6">{renderActivity(activity, onComplete)}</div>

      {/* Stage nav */}
      <div className="flex items-center justify-between gap-3 border-t border-white/60 bg-white/60 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={onPrev}
          disabled={index === 0}
          className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-xs font-bold text-foreground/80 shadow-sm disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Previous
        </button>
        <div className="flex items-center gap-1">
          {Array.from({ length: total }).map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${
                i === index ? "w-6 bg-primary" : "w-1.5 bg-primary/30"
              }`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={onNext}
          disabled={index === total - 1}
          className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold text-primary-foreground shadow disabled:opacity-40"
          style={{ background: "var(--gradient-button)" }}
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function renderActivity(activity: Activity, onComplete: () => void) {
  switch (activity.kind) {
    case "dragDrop":
      return (
        <DragDrop
          prompt={activity.prompt}
          items={activity.items}
          zones={activity.zones}
          onComplete={onComplete}
        />
      );
    case "match":
      return (
        <MatchPairs
          prompt={activity.prompt}
          pairs={activity.pairs}
          onComplete={onComplete}
        />
      );
    case "sort":
      return (
        <SortBuckets
          prompt={activity.prompt}
          items={activity.items}
          buckets={activity.buckets}
          onComplete={onComplete}
        />
      );
    case "order":
      return (
        <OrderSequence
          prompt={activity.prompt}
          items={activity.items}
          onComplete={onComplete}
        />
      );
    case "cards":
      return (
        <InteractiveCards
          prompt={activity.prompt}
          cards={activity.cards}
          onComplete={onComplete}
        />
      );
    case "hotspots":
      return (
        <ClickableHotspots
          prompt={activity.prompt}
          hotspots={activity.hotspots}
          placeholderLabel={activity.placeholderLabel}
          bgGradient={activity.bgGradient}
          onComplete={onComplete}
        />
      );
    case "simulation":
      return (
        <div className="flex flex-col gap-3">
          {activity.prompt && (
            <p className="text-sm font-semibold text-foreground/85">
              {activity.prompt}
            </p>
          )}
          {activity.sim === "motion" ? <MotionSim /> : <PlantSim />}
        </div>
      );
  }
}
