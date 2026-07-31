// Unified "does this concept have teaching content" check across all
// three subject-specific content registries (math/science/social). The
// single source of truth roadmap/generator.ts and queue.tsx read from —
// neither needs to know which registry a concept lives in.

import { hasMathTeachingContent } from "./math/practiceProblems";
import { hasScienceTeachingContent } from "./science/scienceContent";
import { hasSocialTeachingContent } from "./social/socialContent";

export function hasTeachingContent(subject: string, concept: string): boolean {
  return (
    hasMathTeachingContent(subject, concept) ||
    hasScienceTeachingContent(subject, concept) ||
    hasSocialTeachingContent(subject, concept)
  );
}
