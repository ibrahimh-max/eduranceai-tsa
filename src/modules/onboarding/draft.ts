import type { Board, Grade } from "@/types";
import type {
  LearningStage,
  OnboardingLevel,
  OnboardingStep,
} from "@/modules/onboarding/flow";

export const ONBOARDING_DRAFT_STORAGE_KEY = "edurance.onboarding.draft.v1";

export interface OnboardingDraft {
  version: 1;
  step: OnboardingStep;
  stage?: LearningStage;
  level?: OnboardingLevel;
  grade?: Grade;
  board?: Extract<Board, "CBSE" | "State">;
  childName?: string;
  parentName?: string;
  email?: string;
  /** Contact-only for this phase. It is never sent to Supabase Auth or student_profiles. */
  phone?: string;
}

const EMPTY_DRAFT: OnboardingDraft = { version: 1, step: "journey" };

function safeParse(raw: string | null): OnboardingDraft {
  if (!raw) return { ...EMPTY_DRAFT };
  try {
    const value = JSON.parse(raw) as Partial<OnboardingDraft>;
    if (value.version !== 1 || typeof value.step !== "string") return { ...EMPTY_DRAFT };
    return { ...EMPTY_DRAFT, ...value };
  } catch {
    return { ...EMPTY_DRAFT };
  }
}

export interface OnboardingDraftStore {
  read(): OnboardingDraft;
  write(patch: Partial<OnboardingDraft>): OnboardingDraft;
  replace(draft: OnboardingDraft): OnboardingDraft;
  clear(): void;
  belongsToEmail(email: string | null | undefined): boolean;
}

export function createOnboardingDraftStore(storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null): OnboardingDraftStore {
  return {
    read() {
      return safeParse(storage?.getItem(ONBOARDING_DRAFT_STORAGE_KEY) ?? null);
    },
    write(patch) {
      const next = { ...this.read(), ...patch, version: 1 as const };
      storage?.setItem(ONBOARDING_DRAFT_STORAGE_KEY, JSON.stringify(next));
      return next;
    },
    replace(draft) {
      storage?.setItem(ONBOARDING_DRAFT_STORAGE_KEY, JSON.stringify(draft));
      return draft;
    },
    clear() {
      storage?.removeItem(ONBOARDING_DRAFT_STORAGE_KEY);
    },
    belongsToEmail(email) {
      if (!email) return false;
      const draftEmail = this.read().email?.trim().toLowerCase();
      return Boolean(draftEmail && draftEmail === email.trim().toLowerCase());
    },
  };
}

function browserStorage(): Storage | null {
  return typeof window === "undefined" ? null : window.sessionStorage;
}

export const onboardingDraft: OnboardingDraftStore = {
  read: () => createOnboardingDraftStore(browserStorage()).read(),
  write: (patch) => createOnboardingDraftStore(browserStorage()).write(patch),
  replace: (draft) => createOnboardingDraftStore(browserStorage()).replace(draft),
  clear: () => createOnboardingDraftStore(browserStorage()).clear(),
  belongsToEmail: (email) => createOnboardingDraftStore(browserStorage()).belongsToEmail(email),
};

export function isReadyForAccountSetup(draft: OnboardingDraft): draft is OnboardingDraft & {
  stage: "growing_skills" | "high_school";
  grade: Grade;
  board: Extract<Board, "CBSE" | "State">;
  childName: string;
  parentName: string;
  email: string;
} {
  return Boolean(
    (draft.stage === "growing_skills" || draft.stage === "high_school") &&
      draft.grade &&
      draft.board &&
      draft.childName?.trim() &&
      draft.parentName?.trim() &&
      draft.email?.trim(),
  );
}
