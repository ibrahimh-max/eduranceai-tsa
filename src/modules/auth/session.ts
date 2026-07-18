// Auth + onboarding session store.
// Auth is backed by Supabase (single shared client). Onboarding state is
// mirrored in sessionStorage so it ends on tab close, matching the auth
// session policy.

import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { studentService } from "@/modules/students/service";
import type { Board, Grade } from "@/types";

export interface MockUser {
  parentName: string;
  email: string;
  verified: boolean;
}

export interface StudentProfile {
  name: string;
  age: number | null;
  school?: string;
  grade: Grade;
  board: Board;
  avatar: string;
}

export interface OnboardingState {
  board?: Board;
  grade?: Grade;
  profile?: StudentProfile;
}

export interface SessionState {
  user: MockUser | null;
  onboarding: OnboardingState;
  onboardingComplete: boolean;
}

const ONBOARDING_KEY = "edurance.onboarding.v1";
const CHANGE_EVENT = "edurance:session";

interface StoredOnboarding {
  onboarding: OnboardingState;
  onboardingComplete: boolean;
}

const emptyOnboarding: StoredOnboarding = {
  onboarding: {},
  onboardingComplete: false,
};

function readOnboarding(): StoredOnboarding {
  if (typeof window === "undefined") return emptyOnboarding;
  try {
    const raw = window.sessionStorage.getItem(ONBOARDING_KEY);
    if (!raw) return emptyOnboarding;
    return { ...emptyOnboarding, ...JSON.parse(raw) };
  } catch {
    return emptyOnboarding;
  }
}

function writeOnboarding(state: StoredOnboarding) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(ONBOARDING_KEY, JSON.stringify(state));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

// --- In-memory auth cache, kept in sync with supabase.auth.onAuthStateChange ---
let currentSession: Session | null = null;
let currentVerified = false;

function toMockUser(user: User | null): MockUser | null {
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as { parent_name?: string; full_name?: string };
  const parentName =
    meta.parent_name ??
    meta.full_name ??
    (user.email ? user.email.split("@")[0] : "Parent");
  return {
    parentName,
    email: user.email ?? "",
    verified: currentVerified || Boolean(user.email_confirmed_at),
  };
}

function emitChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }
}

async function hydrateProfileFromRemote() {
  try {
    const profile = await studentService.get();
    if (profile) {
      const ob = readOnboarding();
      ob.onboarding.profile = profile;
      ob.onboarding.board = profile.board;
      ob.onboarding.grade = profile.grade;
      ob.onboardingComplete = true;
      writeOnboarding(ob);
    }
  } catch {
    // Non-fatal: onboarding will proceed locally.
  }
}

if (typeof window !== "undefined") {
  // Prime the cache and subscribe once.
  void supabase.auth.getSession().then(({ data }) => {
    currentSession = data.session ?? null;
    emitChange();
    if (currentSession) void hydrateProfileFromRemote();
  });
  supabase.auth.onAuthStateChange((event, next) => {
    currentSession = next ?? null;
    if (!next) currentVerified = false;
    emitChange();
    if (next && (event === "SIGNED_IN" || event === "TOKEN_REFRESHED")) {
      void hydrateProfileFromRemote();
    }
  });
}

function read(): SessionState {
  const ob = readOnboarding();
  return {
    user: toMockUser(currentSession?.user ?? null),
    onboarding: ob.onboarding,
    onboardingComplete: ob.onboardingComplete,
  };
}

export const session = {
  get: read,

  async signUp(parentName: string, email: string, password: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { parent_name: parentName },
        emailRedirectTo:
          typeof window !== "undefined" ? window.location.origin : undefined,
      },
    });
    if (error) throw error;
    currentSession = data.session ?? currentSession;
    emitChange();
  },

  // Optimistic local mark used by the verify-email screen. Real email
  // confirmation happens via the emailed link.
  verify() {
    currentVerified = true;
    emitChange();
  },

  async login(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
    currentSession = data.session;
    currentVerified = true;
    emitChange();
  },

  async logout() {
    await supabase.auth.signOut();
    currentSession = null;
    currentVerified = false;
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(ONBOARDING_KEY);
    }
    emitChange();
  },

  setBoard(board: Board) {
    const ob = readOnboarding();
    ob.onboarding.board = board;
    writeOnboarding(ob);
  },
  setGrade(grade: Grade) {
    const ob = readOnboarding();
    ob.onboarding.grade = grade;
    writeOnboarding(ob);
  },
  async setProfile(profile: StudentProfile) {
    const saved = await studentService.upsert(profile);
    const ob = readOnboarding();
    ob.onboarding.profile = saved;
    ob.onboarding.board = saved.board;
    ob.onboarding.grade = saved.grade;
    ob.onboardingComplete = true;
    writeOnboarding(ob);
  },
};

export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>(() =>
    typeof window === "undefined"
      ? { user: null, onboarding: {}, onboardingComplete: false }
      : read(),
  );
  useEffect(() => {
    setState(read());
    const onChange = () => setState(read());
    window.addEventListener(CHANGE_EVENT, onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onChange);
      window.removeEventListener("storage", onChange);
    };
  }, []);
  return state;
}
