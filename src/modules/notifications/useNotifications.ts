// Wires deriveNotifications() to the canonical reads it needs. No new
// persistence — the same Supabase reads Parent Dashboard and the Weekly
// Pulse Check already perform, recomputed on mount. Never blocks or throws
// into the caller: any failed read just leaves that source's items out,
// same "degrade to nothing" posture as the rest of this pass.

import { useEffect, useState } from "react";
import { loadChildLearningSnapshot } from "../mastery/repository";
import type { ChildMasteryModel } from "../mastery/types";
import { buildParentSummary, type ParentSummary } from "../parent/summary";
import { computePulseDueStatus, loadPulseSchedule } from "../pulse/scheduling";
import { deriveNotifications, type NotificationItem } from "./derive";

export function useNotifications(): { items: NotificationItem[]; loading: boolean } {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let model: ChildMasteryModel | null = null;
    let parentSummary: ParentSummary | null = null;
    let pulseDue = false;

    const recompute = () => {
      if (!active) return;
      setItems(deriveNotifications({ model, parentSummary, pulseDue }));
    };

    void (async () => {
      try {
        const snapshot = await loadChildLearningSnapshot();
        if (!active) return;
        model = snapshot.model;
        parentSummary = buildParentSummary({
          model: snapshot.model,
          history: snapshot.history,
          asOf: snapshot.model.generatedAt,
        });
        recompute();
      } catch {
        // No mastery evidence available yet (or an unauthenticated moment
        // during a route transition) — those two notification kinds just
        // don't appear this render.
      } finally {
        if (active) setLoading(false);
      }
    })();

    const checkPulse = (schedule: Awaited<ReturnType<typeof loadPulseSchedule>>) => {
      pulseDue = computePulseDueStatus(schedule).due;
      recompute();
    };
    loadPulseSchedule({ onRemote: checkPulse })
      .then(checkPulse)
      .catch(() => {
        /* pulse due-ness just stays false */
      });

    return () => {
      active = false;
    };
  }, []);

  return { items, loading };
}
