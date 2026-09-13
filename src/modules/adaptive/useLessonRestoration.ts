import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { restoreAdaptiveLesson } from "./restoration";
import type { AdaptiveCandidate, LearningDomain, SkillPrerequisite } from "./types";

export function useLessonRestoration(input: {
  domain: LearningDomain;
  candidates: AdaptiveCandidate[];
  prerequisites?: SkillPrerequisite[];
  progression?: "adaptive" | "sequential";
  loadCompleted: (isCurrent: () => boolean) => Promise<string[]>;
}) {
  const [restored, setRestored] = useState<Awaited<ReturnType<typeof restoreAdaptiveLesson>>>(null);
  const { domain, candidates, prerequisites, loadCompleted, progression } = input;
  useEffect(() => {
    let alive = true;
    let generation = 0;
    let owner: string | null | undefined;
    const start = (uid: string | null) => {
      if (!alive || uid === owner) return;
      owner = uid;
      const run = ++generation;
      setRestored(null);
      if (!uid) return;
      const isCurrent = () => alive && generation === run;
      // Leave the Supabase auth callback before making further auth calls.
      void Promise.resolve().then(async () => {
        if (!isCurrent()) return;
        const result = await restoreAdaptiveLesson({
          studentId: uid,
          domain,
          candidates,
          prerequisites,
          progression,
          loadCompleted: () => loadCompleted(isCurrent),
          isCurrent,
        });
        if (isCurrent()) setRestored(result);
      });
    };
    const { data } = supabase.auth.onAuthStateChange((_event, session) =>
      start(session?.user.id ?? null),
    );
    const initialGeneration = generation;
    void supabase.auth.getSession().then(({ data }) => {
      if (generation === initialGeneration) start(data.session?.user.id ?? null);
    });
    return () => {
      alive = false;
      generation++;
      data.subscription.unsubscribe();
    };
  }, [domain, candidates, prerequisites, loadCompleted, progression]);
  return restored;
}
