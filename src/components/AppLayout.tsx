import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import type { ReactNode } from "react";
import {
  LayoutDashboard,
  Stethoscope,
  Target,
  Menu,
  Sparkles,
  LogOut,
  BookOpen,
  PenLine,
  Calculator,
  HeartHandshake,
  Compass,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { session, useSession } from "@/modules/auth/session";
import { NotificationBell } from "@/modules/notifications/NotificationBell";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/diagnostic", label: "Diagnostic", icon: Stethoscope },
  { to: "/queue", label: "Roadmap", icon: Target },
  // "Next Up" is the new Personalized Learning Roadmap — a pure consumer of
  // the Reading/Writing canonical mastery systems (see
  // modules/learningRoadmap/nextSteps.ts's header comment). Kept as a
  // separate nav entry from the existing "Roadmap" above, which is the
  // older Grades 6-10 diagnostic-driven system and stays exactly as-is —
  // nothing that already worked (queue.tsx, roadmapProgress, the Weekly
  // Pulse Check's question pool) changes.
  { to: "/roadmap", label: "Next Up", icon: Compass },
  { to: "/reading", label: "Reading", icon: BookOpen },
  { to: "/writing", label: "Writing", icon: PenLine },
  { to: "/math", label: "Numbers", icon: Calculator },
  { to: "/parent", label: "Parents", icon: HeartHandshake },
] as const;

function EduLogo() {
  return (
    <div className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-2xl text-white shadow-lg">
      <div className="absolute inset-0 gradient-mint" />
      <div
        className="absolute inset-0 opacity-30"
        style={{ background: "radial-gradient(circle at 30% 20%, white, transparent 50%)" }}
      />
      <Sparkles className="relative h-5 w-5" strokeWidth={2.5} />
    </div>
  );
}

export function AppLayout({
  children,
  sidebarCollapsed = false,
}: {
  children: ReactNode;
  /** Shrinks the desktop sidebar to an icon-only rail — nav stays reachable,
   *  just smaller, so an active practice session (e.g. /reading) can occupy
   *  the clear majority of the screen. Mobile's bottom nav is already
   *  compact and is unaffected. */
  sidebarCollapsed?: boolean;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const s = useSession();
  const studentName = s.onboarding.profile?.name ?? "Student";
  const studentAvatar = s.onboarding.profile?.avatar ?? studentName.charAt(0).toUpperCase();
  const parentEmail = s.user?.email ?? "";
  const parentName = s.user?.parentName ?? "Parent";

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [menuOpen]);

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await session.logout();
    } finally {
      setMenuOpen(false);
      setSigningOut(false);
      navigate({ to: "/login", replace: true });
    }
  };

  const isActive = (to: string) =>
    to === "/dashboard" ? pathname === "/dashboard" || pathname === "/" : pathname.startsWith(to);

  return (
    <div className="min-h-screen">
      {/* Top Nav */}
      <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="glass floating mx-auto flex max-w-7xl items-center gap-3 rounded-3xl px-3 py-2 sm:px-4 sm:py-2.5">
          <button
            className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/70 lg:hidden"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link to="/dashboard" className="flex min-w-0 items-center gap-2.5">
            <EduLogo />
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="truncate font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                Edurance
              </span>
              <span className="hidden text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground sm:inline">
                Learn · Play · Grow
              </span>
            </div>
          </Link>

          <div className="relative ml-auto flex items-center gap-2" ref={menuRef}>
            <NotificationBell />
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full font-bold text-white shadow-lg ring-2 ring-white transition hover:scale-105 focus:outline-none focus:ring-primary"
              style={{ background: "var(--gradient-hero)" }}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Account menu"
              title={studentName}
            >
              {studentAvatar}
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="glass floating absolute right-0 top-12 z-50 w-64 rounded-2xl p-2 shadow-xl animate-fade-up"
              >
                <div className="px-3 py-2">
                  <div className="truncate font-display text-sm font-bold text-foreground">
                    {parentName}
                  </div>
                  {parentEmail && (
                    <div className="truncate text-xs text-muted-foreground">{parentEmail}</div>
                  )}
                </div>
                <div className="my-1 h-px bg-white/50" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  disabled={signingOut}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold text-foreground transition hover:bg-white/60 disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" strokeWidth={2.5} />
                  {signingOut ? "Logging out…" : "Log out"}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-6 px-3 pb-28 pt-5 sm:px-6 sm:pt-6 lg:pb-10">
        {/* Sidebar (desktop) — an icon-only rail during an active practice
            session (sidebarCollapsed), full labels otherwise. Nav stays
            reachable either way; only the footprint changes. */}
        <aside className={`hidden shrink-0 lg:block ${sidebarCollapsed ? "w-[4.5rem]" : "w-60"}`}>
          <nav className="glass floating sticky top-24 rounded-3xl p-3">
            {!sidebarCollapsed && (
              <div className="px-3 pb-2 pt-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                Explore
              </div>
            )}
            <ul className="flex flex-col gap-1">
              {navItems.map(({ to, label, icon: Icon }) => {
                const active = isActive(to);
                return (
                  <li key={to}>
                    <Link
                      to={to}
                      title={sidebarCollapsed ? label : undefined}
                      aria-label={sidebarCollapsed ? label : undefined}
                      className={`group relative flex items-center gap-3 rounded-2xl text-sm font-semibold transition-all ${
                        sidebarCollapsed ? "justify-center px-0 py-3" : "px-3 py-2.5"
                      } ${
                        active
                          ? "text-primary-foreground shadow-lg"
                          : "text-foreground hover:bg-white/60"
                      }`}
                      style={active ? { background: "var(--gradient-button)" } : undefined}
                    >
                      <Icon className="h-4.5 w-4.5 shrink-0" strokeWidth={2.5} />
                      {!sidebarCollapsed && label}
                      {active && !sidebarCollapsed && (
                        <span className="ml-auto h-2 w-2 rounded-full bg-white/90" />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </aside>

        {/* Mobile sidebar drawer */}
        {mobileOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden animate-fade-up"
            onClick={() => setMobileOpen(false)}
          >
            <div className="absolute inset-0 bg-foreground/40 backdrop-blur-md" />
            <nav
              className="glass floating absolute left-3 top-3 w-64 rounded-3xl p-3"
              onClick={(e) => e.stopPropagation()}
            >
              <ul className="flex flex-col gap-1">
                {navItems.map(({ to, label, icon: Icon }) => {
                  const active = isActive(to);
                  return (
                    <li key={to}>
                      <Link
                        to={to}
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold ${
                          active ? "text-primary-foreground" : "text-foreground"
                        }`}
                        style={active ? { background: "var(--gradient-button)" } : undefined}
                      >
                        <Icon className="h-5 w-5" strokeWidth={2.5} />
                        {label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>
        )}

        {/* Main */}
        <main id="main-content" key={pathname} className="min-w-0 flex-1 animate-fade-up">
          <AuthGuard>{children}</AuthGuard>
        </main>
      </div>

      {/* Bottom nav (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-3 lg:hidden">
        <div className="glass floating mx-auto flex max-w-md items-center justify-around rounded-3xl px-2 py-2">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active = isActive(to);
            return (
              <Link
                key={to}
                to={to}
                className={`flex min-w-0 flex-col items-center gap-0.5 rounded-2xl px-3 py-1.5 text-[11px] font-semibold transition-all ${
                  active ? "text-primary-foreground shadow-md" : "text-foreground"
                }`}
                style={active ? { background: "var(--gradient-button)" } : undefined}
              >
                <Icon className="h-5 w-5" strokeWidth={2.5} />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
