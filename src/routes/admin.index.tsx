import { createFileRoute, Link } from "@tanstack/react-router";
import { AdminLayout, adminNav } from "@/modules/admin/AdminLayout";
import {
  seedBoards,
  seedGrades,
  seedSubjects,
  seedChapters,
  seedConcepts,
  seedQuestions,
  seedLectures,
  seedStudents,
  seedReports,
  seedWaitlist,
  seedFlaggedAttempts,
  seedModerationLog,
} from "@/modules/admin/data";
import { ArrowRight } from "lucide-react";

export const Route = createFileRoute("/admin/")({
  component: AdminOverview,
});

const stats = [
  { label: "Boards", count: seedBoards.length, to: "/admin/boards" },
  { label: "Grades", count: seedGrades.length, to: "/admin/grades" },
  { label: "Subjects", count: seedSubjects.length, to: "/admin/subjects" },
  { label: "Chapters", count: seedChapters.length, to: "/admin/chapters" },
  { label: "Concepts", count: seedConcepts.length, to: "/admin/concepts" },
  { label: "Questions", count: seedQuestions.length, to: "/admin/questions" },
  { label: "Lectures", count: seedLectures.length, to: "/admin/lectures" },
  { label: "Students", count: seedStudents.length, to: "/admin/students" },
  { label: "Reports", count: seedReports.length, to: "/admin/reports" },
  { label: "Waitlist", count: seedWaitlist.length, to: "/admin/waitlist" },
  { label: "Flagged Attempts", count: seedFlaggedAttempts.length, to: "/admin/flagged-attempts" },
  { label: "Moderation Log", count: seedModerationLog.length, to: "/admin/moderation-log" },
] as const;

function AdminOverview() {
  return (
    <AdminLayout
      title="Overview"
      subtitle="Content and people at a glance — placeholder data."
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {stats.map((s) => (
          <Link
            key={s.label}
            to={s.to as "/"}
            className="glass floating flex flex-col rounded-3xl p-4 transition-transform hover:-translate-y-0.5"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              {s.label}
            </span>
            <span className="mt-1 font-display text-3xl font-extrabold text-foreground">
              {s.count}
            </span>
            <span className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-primary">
              Manage <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        ))}
      </div>

      <div className="mt-6 glass rounded-3xl p-5">
        <h2 className="font-display text-lg font-extrabold text-foreground">
          Modules
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Every module supports Create, Edit, Delete, Search, and Filter.
          Nothing here is connected to a backend — all changes stay in memory.
        </p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {adminNav
            .filter((n) => n.to !== "/admin")
            .map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <Link
                  to={to as "/"}
                  className="flex items-center gap-3 rounded-2xl bg-white/50 px-3 py-2.5 text-sm font-semibold text-foreground/80 hover:bg-white/80"
                >
                  <span
                    className="grid h-8 w-8 place-items-center rounded-xl text-white shadow-sm"
                    style={{ background: "var(--gradient-hero)" }}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  {label}
                  <ArrowRight className="ml-auto h-4 w-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
        </ul>
      </div>
    </AdminLayout>
  );
}
