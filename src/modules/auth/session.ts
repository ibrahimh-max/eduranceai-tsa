// Placeholder auth + onboarding session store.
// Persists to localStorage. No backend — swap out later.

import { useEffect, useState } from "react";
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

const KEY = "edurance.session.v1";

const empty: SessionState = {
  user: null,
  onboarding: {},
  onboardingComplete: false,
};

function read(): SessionState {
  if (typeof window === "undefined") return empty;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return empty;
    return { ...empty, ...JSON.parse(raw) };
  } catch {
    return empty;
  }
}

function write(state: SessionState) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(state));
  window.dispatchEvent(new Event("edurance:session"));
}

export const session = {
  get: read,
  signUp(parentName: string, email: string) {
    const s = read();
    s.user = { parentName, email, verified: false };
    write(s);
  },
  verify() {
    const s = read();
    if (s.user) s.user.verified = true;
    write(s);
  },
  login(email: string) {
    const s = read();
    s.user = s.user ?? { parentName: email.split("@")[0], email, verified: true };
    s.user.email = email;
    write(s);
  },
  logout() {
    write(empty);
  },
  setBoard(board: Board) {
    const s = read();
    s.onboarding.board = board;
    write(s);
  },
  setGrade(grade: Grade) {
    const s = read();
    s.onboarding.grade = grade;
    write(s);
  },
  setProfile(profile: StudentProfile) {
    const s = read();
    s.onboarding.profile = profile;
    s.onboardingComplete = true;
    write(s);
  },
};

export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>(empty);
  useEffect(() => {
    setState(read());
    const onChange = () => setState(read());
    window.addEventListener("edurance:session", onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener("edurance:session", onChange);
      window.removeEventListener("storage", onChange);
    };
  }, []);
  return state;
}
