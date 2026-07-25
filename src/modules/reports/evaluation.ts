// Report ↔ Evaluation Engine integration point.
//
// This is the ONLY place the report layer talks to the Evaluation Engine.
// The report UI renders whatever this returns and computes nothing itself —
// no thresholds, no grades, no comparisons live in components.
//
// Why the engine input is rebuilt from the MRI rather than persisted:
//
//   * It requires no database migration. `learning_mri_reports` keeps its
//     existing columns and every stored row stays valid.
//   * It works uniformly for reports created before the engine existed.
//     There is no "legacy report" branch anywhere in the UI.
//   * Class and board dimensions are recomputed at render time, so a report
//     picks up cohort data and published benchmarks as they arrive, without
//     the student having to retake the diagnostic.
//
// The rebuild re-expands attempt/correct counts the MRI actually recorded;
// it invents nothing. See `fromLearningMRI` for its accuracy characteristics.

import { useEffect, useState } from "react";
import {
  evaluate,
  fromLearningMRI,
  type EvaluationProviders,
  type EvaluationReport,
} from "@/modules/evaluation";
import type { LearningMRI } from "@/modules/diagnostic/mri";

/**
 * Providers available to the report today.
 *
 * Deliberately empty. Each dimension therefore reports itself unavailable
 * with a precise reason, and the UI renders the corresponding placeholder.
 * Wiring a real provider here is the single change needed to switch a
 * dimension on — no UI edit required.
 *
 * Next steps, in order of value:
 *   cohort      → Supabase aggregate over classmates' scores  (Class Performance)
 *   benchmarks  → published board/state/national averages     (Board Analysis)
 *   conceptGraph→ tagged question taxonomy                    (Concept mastery)
 *   careers     → concept → career mapping dataset            (Talent Intelligence)
 */
const REPORT_PROVIDERS: EvaluationProviders = {};

/**
 * Build the evaluation report for a stored MRI.
 *
 * Never throws: on any failure the caller receives null and the report falls
 * back to its MRI-only sections, so a problem here can never take down a
 * report that previously rendered.
 */
export async function buildEvaluationForMRI(mri: LearningMRI): Promise<EvaluationReport | null> {
  try {
    const score = fromLearningMRI(mri);

    return await evaluate({
      score,
      query: {
        board: score.board,
        grade: score.grade,
        // No cohort identity is captured yet (school / section / sitting are
        // not collected during onboarding). Until they are, Class Performance
        // correctly reports `no_class_data` and the UI shows its placeholder.
        cohortKey: null,
      },
      providers: REPORT_PROVIDERS,
    });
  } catch {
    return null;
  }
}

export interface EvaluationReportState {
  readonly report: EvaluationReport | null;
  readonly loading: boolean;
}

/**
 * React binding for the report page.
 *
 * Returns `loading` only while an MRI is present and the engine is running,
 * so the UI never flashes a spinner for a report that has no MRI at all.
 */
export function useEvaluationReport(mri: LearningMRI | null): EvaluationReportState {
  const [report, setReport] = useState<EvaluationReport | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!mri) {
      setReport(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    void buildEvaluationForMRI(mri).then((next) => {
      if (cancelled) return;
      setReport(next);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [mri]);

  return { report, loading };
}
