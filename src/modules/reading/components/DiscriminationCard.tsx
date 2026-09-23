import type { DiscriminationActivity } from "@/modules/adaptive";

export function DiscriminationCard({
  activity,
  disabled,
  message,
  onSelect,
}: {
  activity: DiscriminationActivity;
  disabled: boolean;
  message: string | null;
  onSelect: (choice: string) => void;
}) {
  return (
    <div className="glass relative flex w-full max-w-xl flex-col items-center gap-8 overflow-hidden rounded-[40px] px-8 py-12 text-center sm:py-16">
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-25 blur-3xl"
        style={{ background: "var(--gradient-hero)" }}
      />
      {/* --primary-on-light, not text-primary: the same low-contrast issue
          measured and fixed in ReadingCard.tsx applies here too — see
          docs/READING_SCENE_REDESIGN.md. */}
      <span
        className="relative text-sm font-bold uppercase tracking-[0.3em]"
        style={{ color: "var(--primary-on-light)" }}
      >
        Letter practice
      </span>
      <h2 className="relative font-display text-3xl font-extrabold text-foreground sm:text-4xl">
        {activity.prompt}
      </h2>
      <div className="relative flex w-full justify-center gap-6 sm:gap-10">
        {activity.choices.map((choice) => (
          <button
            key={choice}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(choice)}
            aria-label={`Choose lowercase ${choice}`}
            className="grid h-32 w-32 place-items-center rounded-[32px] bg-white/80 font-display text-7xl font-extrabold text-foreground shadow-lg transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40 disabled:opacity-60 disabled:hover:scale-100 sm:h-40 sm:w-40 sm:text-8xl"
          >
            {choice}
          </button>
        ))}
      </div>
      {message && (
        <div className="glass-deep absolute inset-0 grid animate-fade-in place-items-center rounded-[40px] px-6">
          <span className="font-display text-3xl font-extrabold text-white sm:text-4xl">
            {message}
          </span>
        </div>
      )}
    </div>
  );
}
