import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  LayoutDashboard,
  BookOpen,
  GraduationCap,
  Layers,
  ListTree,
  Lightbulb,
  HelpCircle,
  Video,
  Tags,
  Brain,
  Users,
  FileBarChart2,
  Clock3,
  Shield,
  ShieldAlert,
  MessageSquareWarning,
  ArrowLeft,
} from "lucide-react";

type NavItem = {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
};

export const adminNav: readonly NavItem[] = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/admin/boards", label: "Boards", icon: BookOpen },
  { to: "/admin/grades", label: "Grades", icon: GraduationCap },
  { to: "/admin/subjects", label: "Subjects", icon: Layers },
  { to: "/admin/chapters", label: "Chapters", icon: ListTree },
  { to: "/admin/concepts", label: "Concepts", icon: Lightbulb },
  { to: "/admin/questions", label: "Questions", icon: HelpCircle },
  { to: "/admin/lectures", label: "Lectures", icon: Video },
  { to: "/admin/tags", label: "Question Tags", icon: Tags },
  { to: "/admin/bloom", label: "Bloom Levels", icon: Brain },
  { to: "/admin/students", label: "Students", icon: Users },
  { to: "/admin/reports", label: "Reports", icon: FileBarChart2 },
  { to: "/admin/waitlist", label: "Content Waitlist", icon: Clock3 },
  { to: "/admin/flagged-attempts", label: "Flagged Attempts", icon: ShieldAlert },
  { to: "/admin/moderation-log", label: "Moderation Log", icon: MessageSquareWarning },
];


export function AdminLayout({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const isActive = (to: string, end?: boolean) =>
    end ? pathname === to : pathname === to || pathname.startsWith(to + "/");

  return (
    <div className="min-h-screen">
      {/* Top bar */}
      <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="glass floating mx-auto flex max-w-[1400px] items-center gap-3 rounded-3xl px-3 py-2 sm:px-4 sm:py-2.5">
          <Link
            to="/dashboard"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/70"
            title="Back to app"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-white shadow-lg"
              style={{ background: "var(--gradient-hero)" }}
            >
              <Shield className="h-5 w-5" strokeWidth={2.5} />
            </div>
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="truncate font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                Admin Console
              </span>
              <span className="hidden text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground sm:inline">
                Edurance · Content & People
              </span>
            </div>
          </div>
          <div className="ml-auto text-xs font-semibold text-muted-foreground">
            Placeholder data
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1400px] gap-6 px-3 pb-10 pt-5 sm:px-6 sm:pt-6">
        {/* Sidebar */}
        <aside className="hidden w-60 shrink-0 lg:block">
          <nav className="glass floating sticky top-24 rounded-3xl p-3">
            <div className="px-3 pb-2 pt-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              Admin
            </div>
            <ul className="flex flex-col gap-1">
              {adminNav.map(({ to, label, icon: Icon, end }) => {
                const active = isActive(to, end);
                return (
                  <li key={to}>
                    <Link
                      to={to as "/"}
                      className={`group flex items-center gap-3 rounded-2xl px-3 py-2 text-sm font-semibold transition-all ${
                        active
                          ? "text-primary-foreground shadow-lg"
                          : "text-foreground hover:bg-white/60"
                      }`}
                      style={active ? { background: "var(--gradient-button)" } : undefined}
                    >
                      <Icon className="h-4.5 w-4.5" strokeWidth={2.5} />
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </aside>

        <main id="main-content" className="min-w-0 flex-1 animate-fade-up">
          {/* Mobile nav pills */}
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {adminNav.map(({ to, label, icon: Icon, end }) => {
              const active = isActive(to, end);
              return (
                <Link
                  key={to}
                  to={to as "/"}
                  className={`glass flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
                    active ? "text-primary-foreground" : "text-foreground"
                  }`}
                  style={active ? { background: "var(--gradient-button)" } : undefined}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </Link>
              );
            })}
          </div>

          {/* Page header */}
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
              )}
            </div>
            {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
          </div>

          {children}
        </main>
      </div>
    </div>
  );
}
