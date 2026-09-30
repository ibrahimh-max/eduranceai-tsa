// Auth + onboarding session store.
//
// SINGLE SOURCE OF TRUTH: Supabase Auth (auth.uid()) + `student_profiles` row
// owned by that uid. sessionStorage is used ONLY as a per-uid cache to avoid
// re-fetching on every navigation; it is NEVER trusted across users.
//
// Rules enforced here:
// - The onboarding cache key is namespaced by the current user id, so a new
//   signup can never inherit a previous user's onboarding state from the same
//   browser tab.
// - Whenever the auth user changes (sign-in, sign-out, user switch), the
//   in-memory state is reset and the DB is queried for THIS user's profile.
// - `hydrating` is true from the moment we know a user is signed in until we
//   have finished the profile fetch. Routing decisions must wait for it.

import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { studentService } from "@/modules/students/service";
import type { Board, Grade, StudentProfile } from "@/types";
import { ONBOARDING_DRAFT_STORAGE_KEY, onboardingDraft } from "@/modules/onboarding/draft";
import { markRecoverySession } from "@/modules/auth/authLifecycle";

export interface MockUser {
  parentName: string;
  email: string;
  verified: boolean;
}

export type { StudentProfile } from "@/types";

export interface OnboardingState {
  board?: Board;
  grade?: Grade;
  profile?: StudentProfile;
}

export interface SessionState {
  user: MockUser | null;
  onboarding: OnboardingState;
  onboardingComplete: boolean;
  /** True until we've fetched the profile for the current auth user. */
  hydrating: boolean;
}

const ONBOARDING_KEY_PREFIX = "edurance.onboarding.v2:";
const CHANGE_EVENT = "edurance:session";

interface StoredOnboarding {
  onboarding: OnboardingState;
  onboardingComplete: boolean;
}

const emptyOnboarding: StoredOnboarding = {
  onboarding: {},
  onboardingComplete: false,
};

function keyFor(uid: string | null): string | null {
  return uid ? `${ONBOARDING_KEY_PREFIX}${uid}` : null;
}

function readOnboardingFor(uid: string | null): StoredOnboarding {
  if (typeof window === "undefined") return emptyOnboarding;
  const key = keyFor(uid);
  if (!key) return emptyOnboarding;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return emptyOnboarding;
    return { ...emptyOnboarding, ...JSON.parse(raw) };
  } catch {
    return emptyOnboarding;
  }
}

function writeOnboardingFor(uid: string | null, state: StoredOnboarding) {
  if (typeof window === "undefined") return;
  const key = keyFor(uid);
  if (!key) return;
  window.sessionStorage.setItem(key, JSON.stringify(state));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

// Purge every app-scoped cache from BOTH localStorage and sessionStorage.
// This is critical when the auth user changes or signs out: several
// modules (MRI, diagnostic session, latest diagnostic, learning progress,
// onboarding) write to storage with un-namespaced keys, so leftover data
// from a previous account would otherwise be shown to the next user.
//
// We deliberately keep the Supabase auth token (`edurance.auth`) so the
// active session isn't destroyed when this runs during a sign-in.
function purgeAllUserScopedCaches(options?: { keepAuth?: boolean; keepOnboardingDraft?: boolean }) {
  if (typeof window === "undefined") return;
  const keepAuth = options?.keepAuth ?? true;
  const isAppKey = (k: string | null) =>
    !!k &&
    k.startsWith("edurance.") &&
    k !== "edurance.last_uid" &&
    !(options?.keepOnboardingDraft && k === ONBOARDING_DRAFT_STORAGE_KEY) &&
    !(keepAuth && k === "edurance.auth");

  for (const storage of [window.localStorage, window.sessionStorage]) {
    const toRemove: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (isAppKey(k)) toRemove.push(k!);
    }
    for (const k of toRemove) storage.removeItem(k);
  }
}

// --- In-memory auth cache, kept in sync with supabase.auth.onAuthStateChange ---
let currentSession: Session | null = null;
// Seed from the last-known uid so a page refresh for the SAME user does not
// wipe legitimately persisted state (diagnostic in progress, MRI cache, etc).
const LAST_UID_KEY = "edurance.last_uid";
let currentUid: string | null =
  typeof window !== "undefined" ? window.localStorage.getItem(LAST_UID_KEY) : null;
let hydrating = false;
let activeProfileHydration: { uid: string; promise: Promise<void> } | null = null;

function rememberUid(uid: string | null) {
  if (typeof window === "undefined") return;
  if (uid) window.localStorage.setItem(LAST_UID_KEY, uid);
  else window.localStorage.removeItem(LAST_UID_KEY);
}

function toMockUser(user: User | null): MockUser | null {
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as { parent_name?: string; full_name?: string };
  const parentName =
    meta.parent_name ?? meta.full_name ?? (user.email ? user.email.split("@")[0] : "Parent");
  return {
    parentName,
    email: user.email ?? "",
    verified: Boolean(user.email_confirmed_at),
  };
}

function emitChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }
}

async function hydrateProfileFromRemote(uid: string) {
  hydrating = true;
  emitChange();
  try {
    const profile = await studentService.get();
    // Guard: user may have switched during the await.
    if (currentUid !== uid) return;
    if (profile) {
      writeOnboardingFor(uid, {
        onboarding: {
          ...(profile.board ? { board: profile.board } : {}),
          ...(profile.grade ? { grade: profile.grade } : {}),
          profile,
        },
        onboardingComplete: true,
      });
    } else {
      // No profile for this auth user — force fresh onboarding.
      writeOnboardingFor(uid, emptyOnboarding);
    }
  } catch {
    if (currentUid === uid) writeOnboardingFor(uid, emptyOnboarding);
  } finally {
    if (currentUid === uid) {
      hydrating = false;
      emitChange();
    }
  }
}

function startProfileHydration(uid: string): Promise<void> {
  if (activeProfileHydration?.uid === uid) return activeProfileHydration.promise;
  const promise = hydrateProfileFromRemote(uid).finally(() => {
    if (activeProfileHydration?.promise === promise) activeProfileHydration = null;
  });
  activeProfileHydration = { uid, promise };
  return promise;
}

function onAuthUserChanged(next: Session | null): Promise<void> {
  const prevUid = currentUid;
  const nextUid = next?.user?.id ?? null;
  currentSession = next;
  currentUid = nextUid;
  rememberUid(nextUid);

  if (prevUid !== nextUid) {
    // Different (or no) user — nuke every app-scoped cache in this tab so
    // the new user can never see the previous user's MRI, diagnostic,
    // onboarding or progress data. Keep the Supabase auth token so the
    // just-established session survives.
    purgeAllUserScopedCaches({
      keepAuth: true,
      keepOnboardingDraft: onboardingDraft.belongsToEmail(next?.user?.email),
    });
  }

  if (!nextUid) {
    hydrating = false;
    emitChange();
    return Promise.resolve();
  }

  // New auth user — always re-hydrate from the DB. Do not trust any cache
  // that may exist under this uid from a stale tab.
  return startProfileHydration(nextUid);
}

if (typeof window !== "undefined") {
  void supabase.auth.getSession().then(({ data }) => {
    void onAuthUserChanged(data.session ?? null);
  });
  supabase.auth.onAuthStateChange((event, next) => {
    if (event === "SIGNED_OUT") {
      purgeAllUserScopedCaches();
      void onAuthUserChanged(null);
      return;
    }
    void onAuthUserChanged(next ?? null);
    if (event === "PASSWORD_RECOVERY" && next?.user.id) {
      // Only the provider's recovery event can authorize the password form.
      // Store the matching uid so a route mount after URL processing can still
      // distinguish this session from an ordinary signed-in session.
      markRecoverySession(next.user.id);
    }
  });
}

function read(): SessionState {
  const ob = readOnboardingFor(currentUid);
  return {
    user: toMockUser(currentSession?.user ?? null),
    onboarding: ob.onboarding,
    onboardingComplete: ob.onboardingComplete,
    hydrating,
  };
}

export const session = {
  get: read,

  async signUp(parentName: string, email: string, password: string, emailRedirectTo?: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { parent_name: parentName },
        emailRedirectTo:
          emailRedirectTo ?? (typeof window !== "undefined" ? window.location.origin : undefined),
      },
    });
    if (error) throw error;
    // Any cached onboarding from previous accounts in this tab is invalid.
    purgeAllUserScopedCaches({
      keepOnboardingDraft: onboardingDraft.belongsToEmail(email),
    });
    if (data.session) await onAuthUserChanged(data.session);
    return { hasSession: Boolean(data.session) };
  },

  async login(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
    // Drop any stale caches from other users on this device before hydrating.
    purgeAllUserScopedCaches({
      keepOnboardingDraft: onboardingDraft.belongsToEmail(email),
    });
    await onAuthUserChanged(data.session);
  },

  async logout() {
    await supabase.auth.signOut();
    purgeAllUserScopedCaches();
    void onAuthUserChanged(null);
  },

  setBoard(board: Board) {
    if (!currentUid) return;
    const ob = readOnboardingFor(currentUid);
    ob.onboarding.board = board;
    writeOnboardingFor(currentUid, ob);
  },
  setGrade(grade: Grade) {
    if (!currentUid) return;
    const ob = readOnboardingFor(currentUid);
    ob.onboarding.grade = grade;
    writeOnboardingFor(currentUid, ob);
  },
  async setProfile(profile: StudentProfile) {
    const saved = await studentService.upsert(profile);
    if (!currentUid) return;
    writeOnboardingFor(currentUid, {
      onboarding: {
        ...(saved.board ? { board: saved.board } : {}),
        ...(saved.grade ? { grade: saved.grade } : {}),
        profile: saved,
      },
      onboardingComplete: true,
    });
  },
};

export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>(() =>
    typeof window === "undefined"
      ? { user: null, onboarding: {}, onboardingComplete: false, hydrating: false }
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
