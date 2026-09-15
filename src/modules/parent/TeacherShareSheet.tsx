// Printable Reading/Writing summary for a teacher, using the same
// print-to-PDF mechanism as the diagnostic report's "Share with My Teacher"
// (components/PrintScope.tsx) — no second export format and no PDF library.
//
// Every label here comes from modules/parent/summary.ts, the same objects the
// parent sees on screen. Nothing is re-derived, re-worded or re-scored, so the
// printed sheet and the dashboard can never disagree.

import { PrintScope } from "../../components/PrintScope";
import type { TeacherUpdateSince } from "./teacherUpdate";
import type { TeacherExport } from "./summary";

/** Kept out of the print scope's own id so the two never collide. The
 *  plain export and the since-last-share update reuse this same id — they
 *  are never mounted at the same time (see routes/parent.tsx), so there is
 *  no collision to worry about. */
export const TEACHER_SHARE_SCOPE_ID = "reading-teacher-share";

function formatDate(iso: string): string {
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime())
    ? ""
    : parsed.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function TeacherShareSheet({
  teacherExport,
  childName,
  since,
}: {
  teacherExport: TeacherExport;
  childName: string;
  /** Present only for the "Share Update" action (Parent-Teacher Update
   *  System). Omitted entirely for the original one-off "Share with
   *  Teacher" export, which keeps behaving exactly as before. */
  since?: TeacherUpdateSince | null;
}) {
  const { activity, standings, confirmedStruggles } = teacherExport;
  const weekFrom = formatDate(activity.from);
  const weekTo = formatDate(activity.to);
  const sinceDate = since ? formatDate(new Date(since.sinceMs).toISOString()) : null;

  return (
    <PrintScope id={TEACHER_SHARE_SCOPE_ID} onScreen="hidden" className="flex flex-col gap-6">
      <header className="flex flex-col gap-1 border-b border-black/10 pb-3">
        <h1 className="text-xl font-bold text-foreground">
          Reading &amp; Writing {since ? "update" : "summary"}
        </h1>
        <p className="text-xs text-muted-foreground">
          <span className="font-bold text-foreground">{childName}</span>
          {" · "}
          {weekFrom} – {weekTo}
        </p>
        <p className="text-xs text-muted-foreground">
          Prepared by Edurance from {childName}&rsquo;s own practice. Shared by a parent.
        </p>
      </header>

      {since && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-bold text-foreground">
            What&rsquo;s changed since {sinceDate}
          </h2>
          {since.hasChanges ? (
            <ul className="flex flex-col gap-1.5">
              {since.resolvedConfusions.map((pattern, index) => (
                <li key={`resolved-${index}`} className="text-sm leading-relaxed text-foreground">
                  {childName} {pattern.message.charAt(0).toLowerCase() + pattern.message.slice(1)}
                </li>
              ))}
              {since.bandMovements.map((movement) => (
                <li key={movement.domain} className="text-sm leading-relaxed text-foreground">
                  <span className="font-bold">{movement.domainLabel}:</span>{" "}
                  {[
                    ...movement.improved.map((skill) => `${skill} moved up a level`),
                    ...movement.declined.map((skill) => `${skill} could use more practice now`),
                  ].join("; ")}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              No major changes since then — steady, ongoing practice.
            </p>
          )}
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-bold text-foreground">This week&rsquo;s practice</h2>
        <p className="text-sm text-foreground">
          {activity.sessionCount === 0 ? (
            <>No practice recorded in this period.</>
          ) : (
            <>
              {activity.sessionCount} {activity.sessionCount === 1 ? "session" : "sessions"} across{" "}
              {activity.dayCount} {activity.dayCount === 1 ? "day" : "days"}
              {activity.minutesPractised > 0 ? `, about ${activity.minutesPractised} minutes` : ""}.
            </>
          )}
        </p>
        {activity.practised.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Practised: {activity.practised.map((entry) => entry.label).join(", ")}.
          </p>
        )}
      </section>

      {standings.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-bold text-foreground">Where {childName} is right now</h2>
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-black/10">
                <th scope="col" className="py-1.5 pr-4 font-semibold text-muted-foreground">
                  Area
                </th>
                <th scope="col" className="py-1.5 pr-4 font-semibold text-muted-foreground">
                  How it&rsquo;s going
                </th>
                <th scope="col" className="py-1.5 font-semibold text-muted-foreground">
                  Direction
                </th>
              </tr>
            </thead>
            <tbody>
              {standings.map((standing) => (
                <tr key={standing.domain} className="border-b border-black/5">
                  <td className="py-1.5 pr-4 font-bold text-foreground">{standing.label}</td>
                  <td className="py-1.5 pr-4 text-foreground">{standing.bandLabel}</td>
                  <td className="py-1.5 text-foreground">{standing.trendLabel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {confirmedStruggles.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-bold text-foreground">What Edurance is helping with</h2>
          <ul className="flex flex-col gap-1.5">
            {confirmedStruggles.map((flag) => (
              <li key={flag.skillIds.join("-")} className="text-sm leading-relaxed text-foreground">
                {flag.message}
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="border-t border-black/10 pt-3 text-xs text-muted-foreground">
        This is a summary of practice inside Edurance, not an assessment or a diagnosis.
      </footer>
    </PrintScope>
  );
}
