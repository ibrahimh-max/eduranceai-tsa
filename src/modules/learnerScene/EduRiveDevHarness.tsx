import { useState } from "react";
import type { EduState } from "@/modules/eduTutor";
import { EduCharacter } from "./EduCharacter";
import { EDU_BEHAVIOR_STATES } from "./eduRiveContract";

/** Deliberately unlinked development fixture for visual state and sizing QA. */
export function EduRiveDevHarness() {
  const [state, setState] = useState<EduState>("idle");

  if (!import.meta.env.DEV) return null;

  return (
    <main className="edu-rive-dev" aria-label="Edu Rive development tester">
      <div className="edu-rive-dev__stage">
        <EduCharacter eduState={state} />
      </div>
      <div className="edu-rive-dev__controls" aria-label="Edu state controls">
        {EDU_BEHAVIOR_STATES.map((candidate) => (
          <button
            key={candidate}
            type="button"
            aria-pressed={state === candidate}
            onClick={() => setState(candidate)}
          >
            {candidate}
          </button>
        ))}
      </div>
    </main>
  );
}
