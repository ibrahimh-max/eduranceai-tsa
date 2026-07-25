// Evaluation Engine — configuration resolution.
//
// Configuration is layered, most-general first:
//
//   engine defaults  ←  tenant/school overrides  ←  per-assessment overrides
//
// Resolution is a pure function over those layers, so two schools evaluated
// concurrently can never observe each other's settings. Nothing here mutates
// module-level state.

import type {
  EvaluationEngineConfig,
  EvaluationEngineConfigOverrides,
} from "./types";
import { DEFAULT_EVALUATION_ENGINE_CONFIG } from "./defaults";

/**
 * Merge override layers onto the engine defaults.
 *
 * Merge depth is deliberate: sections merge field-by-field, but arrays
 * (grading bands, class bands, mastery bands) replace wholesale. A partial
 * array merge would produce a silently invalid ladder — half the old bands
 * interleaved with half the new — which is far harder to debug than an
 * explicit full replacement.
 */
export function resolveEvaluationConfig(
  ...layers: readonly (EvaluationEngineConfigOverrides | undefined | null)[]
): EvaluationEngineConfig {
  let config: EvaluationEngineConfig = DEFAULT_EVALUATION_ENGINE_CONFIG;

  for (const layer of layers) {
    if (!layer) continue;
    config = {
      classAnalysis: { ...config.classAnalysis, ...(layer.classAnalysis ?? {}) },
      boardAnalysis: { ...config.boardAnalysis, ...(layer.boardAnalysis ?? {}) },
      conceptAnalysis: {
        ...config.conceptAnalysis,
        ...(layer.conceptAnalysis ?? {}),
      },
      careerEngine: {
        ...config.careerEngine,
        ...(layer.careerEngine ?? {}),
        weights: {
          ...config.careerEngine.weights,
          ...(layer.careerEngine?.weights ?? {}),
        },
      },
    };
  }

  return config;
}

/**
 * Supplies configuration for a given scope.
 *
 * Implemented against a database in production (per-school settings rows);
 * the in-memory implementation below covers tests and single-tenant use.
 */
export interface EvaluationConfigProvider {
  /**
   * Overrides for a school, or undefined for none. `schoolId` is null for
   * individual (non-school) students, who use engine defaults.
   */
  getOverrides(schoolId: string | null): EvaluationEngineConfigOverrides | undefined;
}

export class InMemoryConfigProvider implements EvaluationConfigProvider {
  private readonly overridesBySchool: Map<string, EvaluationEngineConfigOverrides>;
  private readonly globalOverrides: EvaluationEngineConfigOverrides | undefined;

  constructor(options?: {
    global?: EvaluationEngineConfigOverrides;
    bySchool?: Record<string, EvaluationEngineConfigOverrides>;
  }) {
    this.globalOverrides = options?.global;
    this.overridesBySchool = new Map(
      Object.entries(options?.bySchool ?? {}).map(([id, value]) => [
        id.trim().toLowerCase(),
        value,
      ]),
    );
  }

  getOverrides(schoolId: string | null): EvaluationEngineConfigOverrides | undefined {
    if (!schoolId) return this.globalOverrides;
    return (
      this.overridesBySchool.get(schoolId.trim().toLowerCase()) ??
      this.globalOverrides
    );
  }
}

/** Provider that never overrides anything — the safe default. */
export const NULL_CONFIG_PROVIDER: EvaluationConfigProvider = {
  getOverrides: () => undefined,
};
