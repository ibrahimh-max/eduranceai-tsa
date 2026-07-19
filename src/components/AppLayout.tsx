import { Link, useRouterState } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import type { ReactNode } from "react";
import {
  LayoutDashboard,
  Stethoscope,
  GraduationCap,
  ClipboardCheck,
  Trophy,
  Flame,
  Coins,
  Menu,
  Sparkles,
  Users,
} from "lucide-react";
import { useState } from "react";
import { useSession } from "@/modules/auth/session";


const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/diagnostic", label: "Diagnostic", icon: Stethoscope },
  { to: "/teaching", label: "Teaching", icon: GraduationCap },
  { to: "/assessment", label: "Assessment", icon: ClipboardCheck },
  { to: "/parent", label: "Parent", icon: Users },
] as const;

function StatChip({
  icon: Icon,
  value,
  label,
  color,
  pulse,
}: {
  icon: typeof Trophy;
  value: string | number;
  label: string;
  color: string;
  pulse?: boolean;
}) {
  return (
    <div
      className="glass flex items-center gap-2 rounded-full px-2.5 py-1.5 transition-transform hover:-translate-y-0.5"
      title={label}
    >
      <span
        className={`relative grid h-7 w-7 shrink-0 place-items-center rounded-full text-white ${pulse ? "animate-pulse-ring" : ""}`}
        style={{ backgroundColor: `var(--${color})` }}
      >
        <Icon className="h-3.5 w-3.5" strokeWidth={2.75} />
      </span>
      <div className="flex items-baseline gap-1">
        <span className="text-sm font-bold tabular-nums text-foreground">
          {value}
        </span>
        <span className="hidden text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:inline">
          {label}
        </span>
      </div>
    </div>
  );
}

function EduLogo() {
  return (
    <div className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-2xl text-white shadow-lg">
      <div className="absolute inset-0 gradient-mint" />
      <div className="absolute inset-0 opacity-30" style={{ background: "radial-gradient(circle at 30% 20%, white, transparent 50%)" }} />
      <Sparkles className="relative h-5 w-5" strokeWidth={2.5} />
    </div>
  );
}

export function AppLayout({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [mobileOpen, setMobileOpen] = useState(false);
  const s = useSession();
  const studentName = s.onboarding.profile?.name ?? "Student";
  const studentAvatar = s.onboarding.profile?.avatar ?? studentName.charAt(0).toUpperCase();


  const isActive = (to: string) =>
    to === "/dashboard"
      ? pathname === "/dashboard" || pathname === "/"
      : pathname.startsWith(to);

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

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <StatChip icon={Trophy} value="0" label="XP" color="xp" />
            <StatChip icon={Flame} value="0" label="Streak" color="streak" />
            <StatChip icon={Coins} value="0" label="Coins" color="coin" />
            <div
              className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full font-bold text-white shadow-lg ring-2 ring-white"
              style={{ background: "var(--gradient-hero)" }}
              aria-label="Student avatar"
              title={studentName}
            >
              {studentAvatar}
              <span className="absolute -bottom-0.5 -right-0.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-white">
                <span className="h-2 w-2 rounded-full" style={{ background: "var(--gradient-mint)" }} />
              </span>
            </div>

          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-6 px-3 pb-28 pt-5 sm:px-6 sm:pt-6 lg:pb-10">
        {/* Sidebar (desktop) */}
        <aside className="hidden w-60 shrink-0 lg:block">
          <nav className="glass floating sticky top-24 rounded-3xl p-3">
            <div className="px-3 pb-2 pt-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              Explore
            </div>
            <ul className="flex flex-col gap-1">
              {navItems.map(({ to, label, icon: Icon }) => {
                const active = isActive(to);
                return (
                  <li key={to}>
                    <Link
                      to={to}
                      className={`group relative flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold transition-all ${
                        active
                          ? "text-primary-foreground shadow-lg"
                          : "text-foreground hover:bg-white/60"
                      }`}
                      style={active ? { background: "var(--gradient-button)" } : undefined}
                    >
                      <Icon className="h-4.5 w-4.5" strokeWidth={2.5} />
                      {label}
                      {active && (
                        <span className="ml-auto h-2 w-2 rounded-full bg-white/90" />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 rounded-2xl p-3 text-white shadow-lg gradient-hero">
              <div className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                Daily quest
              </div>
              <div className="mt-1 text-sm font-bold">Finish 1 lesson</div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div className="h-full w-1/2 rounded-full" style={{ background: "var(--gradient-mint)" }} />
              </div>
              <div className="mt-2 flex items-center gap-1 text-[11px]">
                <Trophy className="h-3 w-3" style={{ color: "var(--lime)" }} />
                +80 XP reward
              </div>
            </div>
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
        <main
          id="main-content"
          key={pathname}
          className="min-w-0 flex-1 animate-fade-up"
        >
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
