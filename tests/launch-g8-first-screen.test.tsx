// G8 (launch fixes): the profile choice leads to the right first screen. For
// each of the 4 options, the real sign-up screen saves the profile and goes to:
//   Starting out, Building the basics -> /reading (letters first)
//   Growing skills, High school       -> /diagnostic
// and the Grade 6-10 profile screen (/onboarding/profile) goes to the diagnostic.
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gradeForLearningLevel, levelsForLearningStage } from "../src/modules/students/learningPlacement";
import type { LearningStage } from "../src/types";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  setProfile: vi.fn(),
  draft: null as any,
  search: { step: "preparing" } as Record<string, string>,
  routes: {} as Record<string, any>,
  onboarding: { board: "CBSE", grade: 7 } as Record<string, unknown>,
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: (path: string) => (options: any) => {
    const route = { options, useSearch: () => mocks.search };
    mocks.routes[path] = route;
    return route;
  },
  useNavigate: () => mocks.navigate,
  Link: ({ children }: any) => children,
}));
vi.mock("@/modules/auth/session", () => ({
  useSession: () => ({
    user: { parentName: "Parent", email: "parent@example.test", verified: true },
    onboarding: {},
    onboardingComplete: false,
    hydrating: false,
  }),
  session: {
    setProfile: mocks.setProfile,
    get: () => ({ onboarding: mocks.onboarding }),
  },
}));
vi.mock("@/modules/onboarding/draft", async () => {
  const actual = await vi.importActual<any>("../src/modules/onboarding/draft");
  return {
    ...actual,
    onboardingDraft: {
      read: () => mocks.draft,
      save: (patch: object) => (mocks.draft = { ...mocks.draft, ...patch }),
      write: (patch: object) => (mocks.draft = { ...mocks.draft, ...patch }),
      clear: vi.fn(),
      belongsToEmail: () => true,
    },
  };
});
vi.mock("@/modules/auth/AuthGuard", () => ({ AuthGuard: ({ children }: any) => children }));
vi.mock("@/modules/auth/useRedirectIfAuthed", () => ({ useRedirectIfAuthed: () => {} }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getUser: async () => ({ data: { user: { id: "u1" } }, error: null }), signOut: async () => {} } },
}));

import "../src/routes/signup";
import "../src/routes/onboarding.profile";

let root: ReactTestRenderer | undefined;
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  mocks.setProfile.mockResolvedValue(undefined);
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as any).window = Object.assign((globalThis as any).window ?? {}, { setTimeout, clearTimeout });
});
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = undefined;
  vi.useRealTimers();
});

const OPTIONS: Array<[LearningStage, string, string]> = [
  ["starting_out", "Starting out", "/reading"],
  ["building_basics", "Building the basics", "/reading"],
  ["growing_skills", "Growing skills", "/diagnostic"],
  ["high_school", "High school", "/diagnostic"],
];

describe("G8 the first screen after saving the profile, per option", () => {
  it.each(OPTIONS)("%s (%s) -> %s", async (stage, _label, expected) => {
    const level = levelsForLearningStage(stage)[0];
    const grade = gradeForLearningLevel(level);
    mocks.draft = {
      step: "preparing",
      stage,
      level,
      grade,
      board: stage === "growing_skills" || stage === "high_school" ? "CBSE" : undefined,
      childName: "Asha",
      parentName: "Parent",
      email: "parent@example.test",
    };
    const Signup = mocks.routes["/signup"].options.component;
    await act(async () => {
      root = create(<Signup />);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(mocks.setProfile).toHaveBeenCalledWith(expect.objectContaining({ learningStage: stage, name: "Asha" }));
    expect(mocks.navigate).toHaveBeenLastCalledWith({ to: expected, replace: true });
  });

  it("the Grade 6-10 profile screen also starts with the diagnostic", async () => {
    for (const grade of [7, 10]) {
      mocks.onboarding = { board: "CBSE", grade };
      mocks.navigate.mockClear();
      const Profile = mocks.routes["/onboarding/profile"].options.component;
      await act(async () => {
        root = create(<Profile />);
      });
      const [name, age] = root!.root.findAll((n) => n.type === "input");
      await act(async () => name.props.onChange({ target: { value: "Ravi" }, currentTarget: { value: "Ravi" } }));
      await act(async () => age.props.onChange({ target: { value: "12" }, currentTarget: { value: "12" } }));
      const save = root!.root.findAll((n) => n.type === "button" && !n.props.disabled).at(-1)!;
      await act(async () => {
        await save.props.onClick();
      });
      expect(mocks.navigate, `grade ${grade}`).toHaveBeenLastCalledWith({ to: "/diagnostic" });
      await act(async () => root?.unmount());
      root = undefined;
    }
  });
});

import { NAME_VOICE_PRIVACY_NOTE } from "../src/modules/onboarding/flow";

describe("sign-up: the privacy line by the child's name", () => {
  it("shows under the name field, is linked to it, and never blocks Continue", async () => {
    mocks.search = { step: "child" };
    mocks.draft = { step: "child", stage: "building_basics", level: "grade_2", grade: null };
    const Signup = mocks.routes["/signup"].options.component;
    await act(async () => {
      root = create(<Signup />);
    });
    const note = root!.root.findByProps({ id: "child-name-privacy" });
    expect(note.props.children).toBe(NAME_VOICE_PRIVACY_NOTE);
    expect(NAME_VOICE_PRIVACY_NOTE).toMatch(/first name is sent to our voice provider/);
    const input = root!.root.findAll((n) => n.type === "input" && n.props.id === "child-name")[0];
    expect(input.props["aria-describedby"]).toBe("child-name-privacy");
    // No checkbox or extra step: a name is all Continue needs.
    expect(root!.root.findAll((n) => n.type === "input" && n.props.type === "checkbox")).toHaveLength(0);
    await act(async () => input.props.onChange({ target: { value: "Asha" } }));
    const text = (n: any): string =>
      (n.children ?? []).map((c: any) => (typeof c === "string" ? c : text(c))).join("");
    const cont = root!.root.findAll((n) => n.type === "button" && /Continue/.test(text(n)))[0];
    expect(cont.props.disabled).toBeFalsy();
    mocks.search = { step: "preparing" };
  });
});
