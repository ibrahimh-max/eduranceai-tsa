import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  Home,
  Stethoscope,
  GraduationCap,
  ClipboardCheck,
  Trophy,
  Flame,
  Coins,
  Menu,
} from "lucide-react";
import { useState } from "react";

const navItems = [
  { to: "/", label: "Home", icon: Home },
  { to: "/diagnostic", label: "Diagnostic", icon: Stethoscope },
  { to: "/teaching", label: "Teaching", icon: GraduationCap },
  { to: "/assessment", label: "Assessment", icon: ClipboardCheck },
] as const;

function StatChip({
  icon: Icon,
  value,
  label,
  color,
}: {
  icon: typeof Trophy;
  value: string | number;
  label: string;
  color: string;
}) {
  return (
    <div
      className="glass flex items-center gap-2 rounded-full px-3 py-1.5 shadow-sm"
      title={label}
    >
      <span
        className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-white"
        style={{ backgroundColor: `var(--${color})` }}
      >
        <Icon className="h-4 w-4" strokeWidth={2.5} />
      </span>
      <span className="text-sm font-bold text-foreground">{value}</span>
    </div>
  );
}

export function AppLayout({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (to: string) =>
    to === "/" ? pathname === "/" : pathname.startsWith(to);

  return (
    <div className="min-h-screen">
      {/* Top Nav */}
      <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="glass mx-auto flex max-w-7xl items-center gap-3 rounded-3xl px-3 py-2 sm:px-5 sm:py-3">
          <button
            className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/60 lg:hidden"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link to="/" className="flex min-w-0 items-center gap-2">
            <div
              className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-white font-black text-lg shadow-md"
              style={{ background: "var(--gradient-button)" }}
            >
              E
            </div>
            <span className="truncate font-display text-xl font-bold text-foreground sm:text-2xl">
              Edurance
            </span>
          </Link>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <StatChip icon={Trophy} value="1,240" label="XP" color="xp" />
            <StatChip icon={Flame} value="7" label="Streak" color="streak" />
            <StatChip icon={Coins} value="320" label="Coins" color="coin" />
            <div
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full font-bold text-white shadow-md ring-2 ring-white/80"
              style={{ background: "var(--gradient-time)" }}
              aria-label="Student avatar"
              title="Aarav"
            >
              A
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-6 px-3 pb-24 pt-4 sm:px-6 lg:pb-8">
        {/* Sidebar (desktop) */}
        <aside className="hidden w-60 shrink-0 lg:block">
          <nav className="glass sticky top-24 rounded-3xl p-3">
            <ul className="flex flex-col gap-1">
              {navItems.map(({ to, label, icon: Icon }) => {
                const active = isActive(to);
                return (
                  <li key={to}>
                    <Link
                      to={to}
                      className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold transition-all ${
                        active
                          ? "text-white shadow-md"
                          : "text-foreground/70 hover:bg-white/50 hover:text-foreground"
                      }`}
                      style={
                        active
                          ? { background: "var(--gradient-button)" }
                          : undefined
                      }
                    >
                      <Icon className="h-5 w-5" strokeWidth={2.5} />
                      {label}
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
            className="fixed inset-0 z-50 lg:hidden animate-fade-in"
            onClick={() => setMobileOpen(false)}
          >
            <div className="absolute inset-0 bg-foreground/30 backdrop-blur-sm" />
            <nav
              className="glass absolute left-3 top-3 w-64 rounded-3xl p-3 animate-scale-in"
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
                          active ? "text-white" : "text-foreground/70"
                        }`}
                        style={
                          active
                            ? { background: "var(--gradient-button)" }
                            : undefined
                        }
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
        <main className="min-w-0 flex-1">{children}</main>
      </div>

      {/* Bottom nav (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-3 lg:hidden">
        <div className="glass mx-auto flex max-w-md items-center justify-around rounded-3xl px-2 py-2">
          {navItems.map(({ to, label, icon: Icon }) => {
            const active = isActive(to);
            return (
              <Link
                key={to}
                to={to}
                className={`flex min-w-0 flex-col items-center gap-0.5 rounded-2xl px-3 py-1.5 text-[11px] font-semibold transition-all ${
                  active ? "text-white" : "text-foreground/60"
                }`}
                style={
                  active ? { background: "var(--gradient-button)" } : undefined
                }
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
