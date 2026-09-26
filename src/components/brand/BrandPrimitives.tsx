import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
} from "react";
import { ArrowLeft, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { transitionMotion } from "@/modules/onboarding/flow";

export function BrandLogo({ className, onDark = true }: { className?: string; onDark?: boolean }) {
  return (
    <img
      src={onDark ? "/edurance-official-logo-dark.webp" : "/edurance-official-logo.png"}
      alt="Edurance AI"
      width="200"
      height="58"
      decoding="async"
      className={cn("block h-auto w-40 object-contain sm:w-44", className)}
    />
  );
}

export function BrandAuthShell({
  children,
  progress,
  compact = false,
}: {
  children: ReactNode;
  progress?: { current: number; total: number; label?: string };
  compact?: boolean;
}) {
  return (
    <div className="brand-surface min-h-dvh overflow-hidden bg-[var(--brand-black)] text-[var(--brand-text)]">
      <div className="brand-surface__glow" aria-hidden="true" />
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8 sm:py-7">
        <Link to="/welcome" aria-label="Edurance AI home" className="rounded-xl focus-visible:outline-none">
          <BrandLogo />
        </Link>
        {progress ? <BrandProgress {...progress} /> : null}
      </header>
      <main
        id="main-content"
        className={cn(
          "relative z-10 mx-auto flex w-full items-center px-5 pb-12 pt-3 sm:px-8 sm:pb-16",
          compact ? "max-w-xl" : "max-w-4xl",
        )}
      >
        <div className="w-full rounded-[var(--brand-radius-hero)] border border-white/12 bg-white/[0.055] p-5 shadow-[var(--brand-shadow-panel)] backdrop-blur-xl sm:p-8 lg:p-10">
          {children}
        </div>
      </main>
    </div>
  );
}

export function BrandProgress({
  current,
  total,
  label = "Setup progress",
}: {
  current: number;
  total: number;
  label?: string;
}) {
  const percent = Math.max(0, Math.min(100, (current / total) * 100));
  return (
    <div className="w-28 sm:w-40" aria-label={`${label}: step ${current} of ${total}`}>
      <div className="mb-1.5 flex justify-between text-[10px] font-bold uppercase tracking-[0.16em] text-white/60">
        <span>{label}</span>
        <span>{current}/{total}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/12">
        <div
          className="h-full rounded-full bg-[var(--brand-primary)] transition-[width] duration-[var(--brand-motion-component)]"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

export function BrandStepTransition({ stepKey, children }: { stepKey: string; children: ReactNode }) {
  const reducedMotion = useReducedMotion();
  const motionProps = transitionMotion(Boolean(reducedMotion));
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.section key={stepKey} {...motionProps}>
        {children}
      </motion.section>
    </AnimatePresence>
  );
}

export function BrandButton({ className, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        "inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--brand-radius-control)] bg-[var(--brand-primary)] px-5 py-3 font-display text-sm font-bold text-[var(--brand-on-primary)] shadow-[var(--brand-shadow-control)] transition duration-[var(--brand-motion-control)] hover:-translate-y-0.5 hover:bg-[#1ab493] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function BrandSecondaryButton({ className, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        "inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--brand-radius-control)] border border-white/16 bg-white/[0.06] px-5 py-3 font-display text-sm font-bold text-white transition duration-[var(--brand-motion-control)] hover:bg-white/10 focus-visible:outline-none disabled:opacity-45",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function BrandBackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mb-5 inline-flex items-center gap-2 rounded-lg text-sm font-semibold text-white/65 transition hover:text-white focus-visible:outline-none"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Back
    </button>
  );
}

export function BrandInput({
  label,
  hint,
  error,
  className,
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string | null;
}) {
  return (
    <label htmlFor={id} className="flex flex-col gap-2">
      <span className="font-display text-sm font-semibold text-white">{label}</span>
      {hint ? <span className="-mt-1 text-xs leading-relaxed text-white/55">{hint}</span> : null}
      <input
        id={id}
        className={cn(
          "min-h-12 w-full rounded-[var(--brand-radius-input)] border border-white/16 bg-white/[0.075] px-4 py-3 text-base text-white shadow-inner outline-none transition duration-[var(--brand-motion-control)] placeholder:text-white/35 focus:border-[var(--brand-primary)] focus:ring-2 focus:ring-[color:var(--brand-primary)]/35",
          error && "border-[var(--brand-error)]",
          className,
        )}
        aria-invalid={Boolean(error)}
        aria-describedby={error && id ? `${id}-error` : undefined}
        {...props}
      />
      {error && id ? (
        <span id={`${id}-error`} className="text-sm font-semibold text-[#ff9c9c]" role="alert">
          {error}
        </span>
      ) : null}
    </label>
  );
}

export function BrandSelectableCard({
  active,
  onClick,
  title,
  description,
  eyebrow,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  description?: string;
  eyebrow?: string;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "group relative flex min-h-28 w-full flex-col items-start rounded-[var(--brand-radius-card)] border p-5 text-left transition duration-[var(--brand-motion-control)] focus-visible:outline-none",
        active
          ? "border-[var(--brand-primary)] bg-[color:var(--brand-primary)]/12 shadow-[0_0_0_1px_var(--brand-primary)]"
          : "border-white/12 bg-white/[0.045] hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/[0.075]",
      )}
    >
      <div className="flex w-full items-start gap-3">
        {icon ? (
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)]">
            {icon}
          </span>
        ) : null}
        <span className="min-w-0">
          {eyebrow ? (
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--brand-primary)]">
              {eyebrow}
            </span>
          ) : null}
          <span className="block font-display text-lg font-bold text-white">{title}</span>
          {description ? (
            <span className="mt-1 block text-sm leading-relaxed text-white/58">{description}</span>
          ) : null}
        </span>
      </div>
      {active ? (
        <span className="absolute right-4 top-4 grid h-6 w-6 place-items-center rounded-full bg-[var(--brand-primary)] text-[var(--brand-on-primary)]">
          <Check className="h-4 w-4" aria-hidden="true" />
        </span>
      ) : null}
    </button>
  );
}

export function BrandHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
}) {
  return (
    <header className="mb-7">
      {eyebrow ? (
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[var(--brand-primary)]">
          {eyebrow}
        </p>
      ) : null}
      <h1 className="max-w-3xl font-display text-3xl font-extrabold leading-tight tracking-[-0.035em] text-white sm:text-4xl lg:text-5xl">
        {title}
      </h1>
      {description ? (
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/60 sm:text-base">{description}</p>
      ) : null}
    </header>
  );
}
