// The authenticated app shell: the bridge between the brand world (landing,
// auth, onboarding) and the immersive learner scenes. It stays on the light
// `.app-surface` — brighter than the dark auth shell, calmer than a lesson —
// and carries the brand through the official logo, #16A286 for identity and
// the primary action, Sora headings and the shared radius/motion tokens.
//
// Navigation is grouped rather than a flat list, and the same three groups
// drive both the desktop sidebar and the mobile tab bar:
//
//   LEARN   Dashboard · Reading · Writing · Numbers
//   PLAN    Diagnostic · Next Up · Roadmap
//   FAMILY  Parents
//
// Every route and label is exactly what it was before; only the grouping
// changed. `/queue` stays "Roadmap" — it is the diagnostic-driven roadmap
// (its title is "Personalized Learning Roadmap" and every in-app link to it
// says "Roadmap"). `/roadmap` stays "Next Up" — it is the literacy next-step
// view, and its own heading already reads "{child}'s learning plan", so
// "Learning plan" must not be reused for `/queue`.
//
// Mobile shows four tabs instead of eight cramped destinations: Home is a
// link, and Learn / Plan / More open a sheet holding that group. The sheet is
// Radix-backed (components/ui/sheet), so focus trapping, Escape and scroll
// locking come for free — the hand-rolled drawer this replaces had none.

import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { GraduationCap, Home, LogOut, MoreHorizontal, Route as RouteIcon } from "lucide-react";
import { session, useSession } from "@/modules/auth/session";
import { NotificationBell } from "@/modules/notifications/NotificationBell";
import { BrandLogo } from "@/components/brand/BrandPrimitives";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { isActivePath, NAV_GROUPS, type NavGroup, type NavItem, type NavTo } from "./appNav";

/** One sidebar / sheet destination. Active state is carried by the tinted
 *  surface, the darker green label AND the leading bar, never colour alone. */
function NavLink({
  item,
  active,
  onNavigate,
  showHint = false,
}: {
  item: NavItem;
  active: boolean;
  onNavigate?: () => void;
  showHint?: boolean;
}) {
  const { to, label, hint, icon: Icon } = item;
  return (
    <Link
      to={to}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`group relative flex min-h-11 items-center gap-3 rounded-[var(--brand-radius-control)] px-3 py-2.5 text-sm font-semibold transition-colors duration-[var(--brand-motion-control)] ${
        active
          ? "bg-[color:var(--brand-primary)]/10 text-[color:var(--brand-primary-on-light)]"
          : "text-[color:var(--app-ink)] hover:bg-[color:var(--app-panel-muted)]"
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-[color:var(--brand-primary)] transition-opacity ${
          active ? "opacity-100" : "opacity-0"
        }`}
      />
      <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{label}</span>
        {showHint && (
          <span className="mt-0.5 block truncate text-xs font-medium text-[color:var(--app-ink-soft)]">
            {hint}
          </span>
        )}
      </span>
    </Link>
  );
}

function AccountMenu() {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const s = useSession();
  const studentName = s.onboarding.profile?.name ?? "Student";
  const studentAvatar = s.onboarding.profile?.avatar ?? studentName.charAt(0).toUpperCase();
  const parentName = s.user?.parentName ?? "Parent";
  const parentEmail = s.user?.email ?? "";

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await session.logout();
    } finally {
      setOpen(false);
      setSigningOut(false);
      navigate({ to: "/login", replace: true });
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[color:var(--app-line)] bg-white text-base leading-none shadow-sm transition-colors hover:bg-[color:var(--app-panel-muted)]"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account — ${studentName}`}
      >
        <span aria-hidden="true">{studentAvatar}</span>
      </button>
      {open && (
        <div
          role="menu"
          className="app-panel absolute right-0 top-[calc(100%+0.5rem)] z-50 w-64 p-2 animate-fade-up"
        >
          <div className="px-3 py-2">
            <div className="truncate font-display text-sm font-bold">{studentName}</div>
            <div className="mt-0.5 truncate text-xs text-[color:var(--app-ink-soft)]">
              {parentName}
              {parentEmail ? ` · ${parentEmail}` : ""}
            </div>
          </div>
          <div className="my-1 h-px bg-[color:var(--app-line)]" />
          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            disabled={signingOut}
            className="flex min-h-11 w-full items-center gap-2 rounded-[var(--brand-radius-control)] px-3 py-2 text-left text-sm font-semibold transition-colors hover:bg-[color:var(--app-panel-muted)] disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" strokeWidth={2.2} />
            {signingOut ? "Logging out…" : "Log out"}
          </button>
        </div>
      )}
    </div>
  );
}

/** Mobile tab bar: four tabs, not eight. Home links; the rest open the
 *  matching group in a sheet. */
function MobileTabs({ pathname }: { pathname: string }) {
  const [openGroup, setOpenGroup] = useState<NavGroup["id"] | "more" | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const navigate = useNavigate();
  const s = useSession();
  const parentEmail = s.user?.email ?? "";
  const parentName = s.user?.parentName ?? "Parent";

  const learn = NAV_GROUPS[0];
  const plan = NAV_GROUPS[1];
  const family = NAV_GROUPS[2];
  const subjects = learn.items.filter((i) => i.to !== "/dashboard");

  const tabs = [
    { id: "home" as const, label: "Home", icon: Home, to: "/dashboard" as NavTo },
    { id: "learn" as const, label: "Learn", icon: GraduationCap, items: subjects },
    { id: "plan" as const, label: "Plan", icon: RouteIcon, items: plan.items },
    { id: "more" as const, label: "More", icon: MoreHorizontal, items: family.items },
  ];

  const sheetFor = openGroup;
  const sheetItems =
    sheetFor === "learn"
      ? subjects
      : sheetFor === "plan"
        ? plan.items
        : sheetFor === "more"
          ? family.items
          : [];
  const sheetTitle =
    sheetFor === "learn"
      ? "Learn"
      : sheetFor === "plan"
        ? "Plan"
        : sheetFor === "more"
          ? "More"
          : "";

  return (
    <>
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[color:var(--app-line)] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <ul className="mx-auto flex max-w-lg items-stretch">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active =
              tab.id === "home"
                ? isActivePath(pathname, "/dashboard")
                : (tab.items ?? []).some((i) => isActivePath(pathname, i.to));
            const inner = (
              <>
                <Icon className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
                <span className="text-[11px] font-semibold leading-none">{tab.label}</span>
              </>
            );
            const tone = active
              ? "text-[color:var(--brand-primary-on-light)]"
              : "text-[color:var(--app-ink-soft)]";
            return (
              <li key={tab.id} className="flex-1">
                {tab.to ? (
                  <Link
                    to={tab.to}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-[56px] short:min-h-12 flex-col items-center justify-center gap-1 px-1 py-2 ${tone}`}
                  >
                    {inner}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      openerRef.current = e.currentTarget;
                      setOpenGroup(tab.id);
                    }}
                    aria-haspopup="dialog"
                    aria-expanded={openGroup === tab.id}
                    className={`flex min-h-[56px] short:min-h-12 w-full flex-col items-center justify-center gap-1 px-1 py-2 ${tone}`}
                  >
                    {inner}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <Sheet open={openGroup !== null} onOpenChange={(v) => !v && setOpenGroup(null)}>
        <SheetContent
          side="bottom"
          className="app-sheet rounded-t-[var(--brand-radius-hero)] border-t border-[color:var(--app-line)] p-4 pb-8"
          // The tabs are plain buttons driving a controlled sheet, so Radix
          // has no Trigger to restore focus to and would drop it on <body>.
          // Hand it back to the tab that opened the sheet instead.
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            openerRef.current?.focus();
          }}
        >
          <SheetTitle className="px-1 pb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[color:var(--brand-primary-on-light)]">
            {sheetTitle}
          </SheetTitle>
          <ul className="flex flex-col gap-1">
            {sheetItems.map((item) => (
              <li key={item.to}>
                <NavLink
                  item={item}
                  active={isActivePath(pathname, item.to)}
                  onNavigate={() => setOpenGroup(null)}
                  showHint
                />
              </li>
            ))}
          </ul>
          {sheetFor === "more" && (
            <div className="mt-3 border-t border-[color:var(--app-line)] pt-3">
              <div className="px-3 pb-2 text-xs font-medium text-[color:var(--app-ink-soft)]">
                Signed in as {parentName}
                {parentEmail ? ` · ${parentEmail}` : ""}
              </div>
              <button
                type="button"
                onClick={async () => {
                  setOpenGroup(null);
                  try {
                    await session.logout();
                  } finally {
                    // Same exit as the desktop account menu.
                    navigate({ to: "/login", replace: true });
                  }
                }}
                className="flex min-h-11 w-full items-center gap-2 rounded-[var(--brand-radius-control)] px-3 py-2 text-left text-sm font-semibold transition-colors hover:bg-[color:var(--app-panel-muted)]"
              >
                <LogOut className="h-4 w-4" strokeWidth={2.2} />
                Log out
              </button>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

export function AppLayout({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="app-surface">
      <header className="sticky top-0 z-40 border-b border-[color:var(--app-line)] bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-3 py-2.5 sm:px-6 short:py-1.5">
          <Link
            to="/dashboard"
            className="flex min-h-11 min-w-0 items-center rounded-[var(--brand-radius-input)]"
            aria-label="Edurance — go to dashboard"
          >
            {/* The official logo ships as an opaque plate with generous
                built-in padding. Like the landing nav (.edu-brand--official),
                it is cover-cropped into a chip so the wordmark stays legible
                instead of shrinking with the plate. */}
            <BrandLogo
              onDark={false}
              className="h-10 w-[138px] rounded-[7px] object-cover object-center sm:h-[46px] sm:w-40 short:h-9 short:w-[124px]"
            />
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <NotificationBell />
            <AccountMenu />
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-8 px-3 pb-28 pt-6 sm:px-6 lg:pb-12 short:pt-3">
        <aside className="hidden w-56 shrink-0 lg:block">
          <nav aria-label="Sections" className="sticky top-24 flex flex-col gap-5">
            {NAV_GROUPS.map((group) => (
              <div key={group.id}>
                <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[color:var(--app-ink-soft)]">
                  {group.label}
                </div>
                <ul className="flex flex-col gap-0.5">
                  {group.items.map((item) => (
                    <li key={item.to}>
                      <NavLink item={item} active={isActivePath(pathname, item.to)} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </aside>

        <main id="main-content" key={pathname} className="min-w-0 flex-1">
          <AuthGuard>{children}</AuthGuard>
        </main>
      </div>

      <MobileTabs pathname={pathname} />
    </div>
  );
}
