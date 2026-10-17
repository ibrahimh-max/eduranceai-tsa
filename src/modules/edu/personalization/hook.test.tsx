import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: {
    user: { parentName: "Priya", email: "p@x.test", verified: true },
    hydrating: false,
    onboarding: { profile: { name: "Ayaan", learningStage: "building_basics" } },
    onboardingComplete: true,
  } as any,
  completed: { reading: 0, writing: 0, math: 0 },
}));

vi.mock("@/modules/auth/session", () => ({ useSession: () => mocks.session }));
vi.mock("@/modules/reading/progress", () => ({
  readingProgress: { listCompletedIds: () => new Array(mocks.completed.reading).fill("r") },
}));
vi.mock("@/modules/writing/progress", () => ({
  writingProgress: { listCompletedIds: () => new Array(mocks.completed.writing).fill("w") },
}));
vi.mock("@/modules/math/progress", () => ({
  mathProgress: { listCompletedIds: () => new Array(mocks.completed.math).fill("m") },
}));

import { PERSONALIZATION_WAIT_MS, useEduPersonalization } from "./useEduPersonalization";
import { personalMoments } from "./sessionGuard";

let latest: ReturnType<typeof useEduPersonalization>;
let root: ReactTestRenderer | undefined;

function Probe({ progressReady = true }: { progressReady?: boolean }) {
  latest = useEduPersonalization({ introActive: true, completeActive: true, progressReady });
  return null;
}

const profile = (name: unknown, learningStage = "building_basics") => ({
  ...mocks.session,
  onboarding: { profile: { name, learningStage } },
});

beforeEach(() => {
  personalMoments.reset();
  mocks.completed = { reading: 0, writing: 0, math: 0 };
  mocks.session = profile("Ayaan");
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
});
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = undefined;
  vi.useRealTimers();
});

const mount = async (progressReady = true) => {
  await act(async () => {
    root = create(<Probe progressReady={progressReady} />);
  });
};

describe("the sentence handed to speech is the sentence in the bubble", () => {
  it("greets a new learner by their saved name, in one value used for both", async () => {
    await mount();
    let spoken: string | null = null;
    await act(async () => {
      spoken = latest.greet("letter");
    });
    expect(spoken).toBe("Hi Ayaan! I'm Edu. Let's get started.");
    expect(latest.personal.greeting).toBe(spoken);
  });

  it("welcomes a returning learner back by name", async () => {
    mocks.completed.reading = 3;
    await mount();
    let spoken: string | null = null;
    await act(async () => {
      spoken = latest.greet("writing");
    });
    expect(spoken).toBe("Welcome back, Ayaan. Let's continue with tracing.");
  });

  it("uses the active child's profile name, never the parent's", async () => {
    mocks.session = { ...profile("Ayaan"), user: { parentName: "Priya" } };
    await mount();
    let spoken: string | null = null;
    await act(async () => {
      spoken = latest.greet("math");
    });
    expect(spoken).toContain("Ayaan");
    expect(spoken).not.toContain("Priya");
  });

  it("follows the learner when the active profile changes", async () => {
    await mount();
    mocks.session = profile("Meera");
    await act(async () => root?.update(<Probe />));
    let spoken: string | null = null;
    await act(async () => {
      spoken = latest.greet("math");
    });
    expect(spoken).toContain("Meera");
    expect(spoken).not.toContain("Ayaan");
  });

  it("gives one milestone line, by name, and nothing on repeat", async () => {
    await mount();
    let first: string | null = null;
    let second: string | null = "unset";
    await act(async () => {
      first = latest.celebrate();
      second = latest.celebrate();
    });
    expect(first).toBe("Nice work, Ayaan. You're getting stronger at this.");
    expect(second).toBeNull();
  });

  it("does not repeat the greeting for the same session", async () => {
    await mount();
    let a: string | null = null;
    let b: string | null = "unset";
    await act(async () => {
      a = latest.greet("letter");
      b = latest.greet("letter");
    });
    expect(a).not.toBeNull();
    expect(b).toBeNull();
  });
});

describe("missing or unusable names fall back to the generic recorded line", () => {
  it.each([undefined, null, "", "   ", "1234", "!!!", "x".repeat(40)])(
    "uses no name for %j, and never speaks a placeholder",
    async (bad) => {
      mocks.session = profile(bad);
      await mount();
      let spoken: string | null = null;
      await act(async () => {
        spoken = latest.greet("letter");
      });
      // Generic copy is still produced; it carries no name and no junk.
      expect(spoken).toBe("Hi! I'm Edu. Let's get started.");
      expect(spoken).not.toMatch(/undefined|null|NaN|\{|\}|\$|\[object/i);
    },
  );

  it("says nothing personal when there is no profile at all", async () => {
    mocks.session = { ...mocks.session, onboarding: {} };
    await mount();
    let spoken: string | null = "unset";
    await act(async () => {
      spoken = latest.greet("letter");
    });
    expect(spoken).toBeNull();
    expect(personalMoments.has("greeting")).toBe(false);
  });
});

describe("lesson-start speech waits for the name, but never forever", () => {
  it("is not settled until progress is known", async () => {
    await mount(false);
    expect(latest.settled).toBe(false);
    let spoken: string | null = "unset";
    await act(async () => {
      spoken = latest.greet("letter");
    });
    expect(spoken).toBeNull();
    expect(personalMoments.has("greeting")).toBe(false); // slot not spent

    mocks.completed.writing = 2;
    await act(async () => root?.update(<Probe progressReady />));
    expect(latest.settled).toBe(true);
    await act(async () => {
      spoken = latest.greet("letter");
    });
    expect(spoken).toMatch(/^Welcome back, Ayaan/);
  });

  it("gives up waiting after the timeout so the lesson still speaks", async () => {
    mocks.session = { ...mocks.session, onboarding: {} };
    await mount();
    expect(latest.settled).toBe(false);
    await act(async () => {
      vi.advanceTimersByTime(PERSONALIZATION_WAIT_MS + 50);
    });
    expect(latest.settled).toBe(true);
  });
});
