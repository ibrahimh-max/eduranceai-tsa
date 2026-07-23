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
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { session, useSession } from "@/modules/auth/session";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/diagnostic", label: "Diagnostic", icon: Stethoscope },
  { to: "/queue", label: "Roadmap", icon: Target },
] as const;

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

          <div className="ml-auto flex items-center gap-2">
            <div
              className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full font-bold text-white shadow-lg ring-2 ring-white"
              style={{ background: "var(--gradient-hero)" }}
              aria-label="Student avatar"
              title={studentName}
            >
              {studentAvatar}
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
