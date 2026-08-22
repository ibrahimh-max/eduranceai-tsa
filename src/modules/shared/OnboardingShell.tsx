import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { EduAvatar } from "@/components/EduAvatar";

interface Props {
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  step?: { current: number; total: number };
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: string;
  /** Edu's speech-bubble line for this step. Every onboarding screen shows
   *  Edu guiding the child through — this is what changes step to step. */
  eduMessage?: string;
}

export function OnboardingShell({
  eyebrow,
  title,
  subtitle,
  step,
  children,
  footer,
  maxWidth = "max-w-lg",
  eduMessage,
}: Props) {
  return (
    <div className="min-h-screen px-4 py-6 sm:px-6 sm:py-10">
      <header className="mx-auto flex max-w-6xl items-center justify-between">
        <Link to="/welcome" className="flex items-center gap-2.5">
          <span className="relative grid h-10 w-10 place-items-center overflow-hidden rounded-2xl text-white shadow-lg">
            <span className="absolute inset-0 gradient-mint" />
            <Sparkles className="relative h-5 w-5" strokeWidth={2.5} />
          </span>
          <span className="font-display text-xl font-extrabold tracking-tight">Edurance</span>
        </Link>
        {step && (
          <div className="glass rounded-full px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            Step {step.current} · {step.total}
          </div>
        )}
      </header>

      <main className={`mx-auto mt-10 ${maxWidth}`}>
        {eduMessage && (
          <div className="mb-4 flex justify-center">
            <EduAvatar expression="happy" size="lg" message={eduMessage} />
          </div>
        )}
        <div className="glass floating rounded-[32px] p-6 sm:p-10">
          {eyebrow && (
            <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
              {eyebrow}
            </div>
          )}
          <h1 className="mt-4 font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
              {subtitle}
            </p>
          )}
          <div className="mt-6">{children}</div>
        </div>
        {footer && <div className="mt-4 text-center text-sm text-muted-foreground">{footer}</div>}
      </main>
    </div>
  );
}

export function PrimaryButton({
  children,
  disabled,
  type = "button",
  onClick,
}: {
  children: ReactNode;
  disabled?: boolean;
  type?: "button" | "submit";
  onClick?: () => void;
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex w-full items-center justify-center rounded-2xl px-5 py-3 font-display text-sm font-bold text-primary-foreground shadow-lg transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
      style={{ background: "var(--gradient-button)" }}
    >
      {children}
    </button>
  );
}

export function TextField({
  label,
  id,
  type = "text",
  value,
  onChange,
  placeholder,
  required,
  autoComplete,
}: {
  label: string;
  id: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
}) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <input
        id={id}
        type={type}
        value={value}
        required={required}
        placeholder={placeholder}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-2xl border border-white/60 bg-white/80 px-4 py-3 text-sm text-foreground shadow-sm outline-none ring-primary/50 transition focus:border-primary focus:ring-2"
      />
    </label>
  );
}

export function SelectableCard({
  active,
  onClick,
  title,
  subtitle,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`group relative flex w-full flex-col items-start gap-2 rounded-2xl border-2 p-5 text-left transition-all hover:-translate-y-0.5 ${
        active
          ? "border-primary bg-white shadow-lg"
          : "border-white/60 bg-white/70 hover:border-primary/40"
      }`}
    >
      {icon && (
        <div
          className={`grid h-10 w-10 place-items-center rounded-xl text-primary-foreground transition ${
            active ? "" : "opacity-90"
          }`}
          style={{ background: "var(--gradient-mint)" }}
        >
          {icon}
        </div>
      )}
      <div className="font-display text-lg font-bold text-foreground">{title}</div>
      {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
      {active && (
        <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground shadow">
          ✓
        </span>
      )}
    </button>
  );
}
