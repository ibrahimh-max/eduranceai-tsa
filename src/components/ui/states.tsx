import type { ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2 } from "lucide-react";

// ---------- Skeleton ----------
export function Skeleton({
  className = "",
  rounded = "rounded-2xl",
}: {
  className?: string;
  rounded?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`shimmer-loading ${rounded} ${className}`}
    />
  );
}

export function SkeletonText({ lines = 3 }: { lines?: number }) {
  return (
    <div className="flex flex-col gap-2" aria-hidden="true">
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          className={`h-3 ${i === lines - 1 ? "w-2/3" : "w-full"}`}
          rounded="rounded-full"
        />
      ))}
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="glass rounded-3xl p-5">
      <div className="flex items-center gap-3">
        <Skeleton className="h-12 w-12" />
        <div className="flex-1">
          <Skeleton className="mb-2 h-3 w-1/3" rounded="rounded-full" />
          <Skeleton className="h-3 w-2/3" rounded="rounded-full" />
        </div>
      </div>
      <div className="mt-4">
        <SkeletonText lines={3} />
      </div>
    </div>
  );
}

// ---------- Loading ----------
export function LoadingState({
  label = "Loading…",
  fullscreen = false,
}: {
  label?: string;
  fullscreen?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={
        fullscreen
          ? "flex min-h-[60dvh] items-center justify-center"
          : "flex items-center justify-center py-12"
      }
    >
      <div className="glass flex items-center gap-3 rounded-2xl px-4 py-3 shadow-md">
        <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
        <span className="text-sm font-semibold text-foreground/80">{label}</span>
      </div>
    </div>
  );
}

// ---------- Empty ----------
export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
}: {
  icon?: typeof Inbox;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="glass flex flex-col items-center justify-center gap-3 rounded-3xl p-10 text-center">
      <span
        className="grid h-14 w-14 place-items-center rounded-2xl text-white shadow-lg"
        style={{ background: "var(--gradient-hero)" }}
        aria-hidden="true"
      >
        <Icon className="h-6 w-6" strokeWidth={2.25} />
      </span>
      <div>
        <h3 className="font-display text-lg font-extrabold text-foreground">
          {title}
        </h3>
        {description && (
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

// ---------- Error ----------
export function ErrorState({
  title = "Something went wrong",
  description = "We couldn’t load this section. Please try again.",
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="glass flex flex-col items-center justify-center gap-3 rounded-3xl p-10 text-center"
    >
      <span
        className="grid h-14 w-14 place-items-center rounded-2xl text-white shadow-lg"
        style={{ background: "linear-gradient(135deg, var(--streak), var(--destructive))" }}
        aria-hidden="true"
      >
        <AlertTriangle className="h-6 w-6" strokeWidth={2.25} />
      </span>
      <div>
        <h3 className="font-display text-lg font-extrabold text-foreground">
          {title}
        </h3>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          {description}
        </p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-2xl px-4 py-2 text-sm font-bold text-primary-foreground shadow-lg hover:-translate-y-0.5 transition-transform"
          style={{ background: "var(--gradient-button)" }}
        >
          Try again
        </button>
      )}
    </div>
  );
}
