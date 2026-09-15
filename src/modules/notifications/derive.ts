// Notification & Reminder System — FOUNDATION ONLY.
//
// ARCHITECTURAL CONTRACT — this module derives everything LIVE from
// already-canonical state. It recomputes no due-ness, no confusion
// severity, and no activity window — it only recognizes existing state
// changes in canonical systems as notification triggers:
//
//   - Spaced Repetition/decay  (modules/review/scheduler.ts)  -> ChildMasteryModel.signals.{dueReviews,overdueReviews,relearning}
//   - Weekly Pulse scheduling  (modules/pulse/scheduling.ts)  -> computePulseDueStatus()
//   - Confusion Detection      (via modules/parent/summary.ts's own struggle derivation, reused not reinvented)
//   - Parent weekly summary    (modules/parent/summary.ts)    -> ParentSummary.isEmpty
//
// There is NO persisted notification table and no scheduled job — a
// notification exists only for as long as the canonical state that
// produced it is true, recomputed on every render of the bell. This is the
// same "derive live" posture as everything else in this pass (Parent
// Dashboard, the Personalized Learning Roadmap).
//
// Delivery (WhatsApp/email/push) is explicitly out of scope — this is the
// in-app surface only. See modules/notifications/NotificationBell.tsx.

import type { ChildMasteryModel } from "../mastery/types";
import type { ParentSummary } from "../parent/summary";

export type NotificationKind =
  "practice_due" | "pulse_due" | "confusion_confirmed" | "weekly_summary_ready";

/** Deliberately a closed set of three EXISTING screens — no new destination
 *  screen is ever built for a notification to land on. */
export type NotificationRoute = "/roadmap" | "/pulse" | "/parent";

export interface NotificationItem {
  /** Stable per kind — at most one item per kind is ever shown, so this
   *  doubles as a natural React key with no counter needed. */
  id: NotificationKind;
  kind: NotificationKind;
  title: string;
  message: string;
  to: NotificationRoute;
}

export interface DeriveNotificationsInput {
  /** Null while unloaded/unavailable — practice-due and confirmed-confusion
   *  items simply don't appear rather than being guessed at. */
  model: ChildMasteryModel | null;
  /** The exact same projection Parent Dashboard already builds — reused,
   *  not re-derived, so confusion/activity logic exists in one place. */
  parentSummary: ParentSummary | null;
  pulseDue: boolean;
}

export function deriveNotifications(input: DeriveNotificationsInput): NotificationItem[] {
  const items: NotificationItem[] = [];

  if (input.model) {
    const dueSkillCount = new Set([
      ...input.model.signals.dueReviews,
      ...input.model.signals.overdueReviews,
      ...input.model.signals.relearning,
    ]).size;
    if (dueSkillCount > 0) {
      items.push({
        id: "practice_due",
        kind: "practice_due",
        title: "Practice is due",
        message:
          dueSkillCount === 1
            ? "One skill is ready for a quick review."
            : `${dueSkillCount} skills are ready for a quick review.`,
        to: "/roadmap",
      });
    }
  }

  if (input.pulseDue) {
    items.push({
      id: "pulse_due",
      kind: "pulse_due",
      title: "Weekly Pulse Check is ready",
      message: "A quick check-in to see this week's progress.",
      to: "/pulse",
    });
  }

  if (input.parentSummary) {
    // Same threshold as Parent Dashboard: only a CONFIRMED confusion is
    // worth a notification, never "emerging"/"isolated".
    const confirmed = input.parentSummary.struggles.filter(
      (struggle) => struggle.state === "confirmed",
    );
    if (confirmed.length > 0) {
      items.push({
        id: "confusion_confirmed",
        kind: "confusion_confirmed",
        title:
          confirmed.length === 1
            ? "A pattern worth knowing about"
            : "A couple of patterns worth knowing about",
        // Reuses the exact warm sentence Parent Dashboard already shows —
        // never a second wording for the same signal.
        message: confirmed[0].message,
        to: "/parent",
      });
    }

    if (!input.parentSummary.isEmpty) {
      items.push({
        id: "weekly_summary_ready",
        kind: "weekly_summary_ready",
        title: "This week's summary is ready",
        message: "See how the week went and what's helping.",
        to: "/parent",
      });
    }
  }

  return items;
}
