import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: {
    user: { parentName: "P", email: "p@x.test", verified: true },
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

import { useEduPersonalization } from "./useEduPersonalization";
import { personalMoments } from "./sessionGuard";

let latest: ReturnType<typeof useEduPersonalization>;
let root: ReactTestRenderer | undefined;

function Probe({ progressReady }: { progressReady: boolean }) {
  latest = useEduPersonalization({ introActive: true, completeActive: false, progressReady });
  return null;
}

beforeEach(() => {
  personalMoments.reset();
  mocks.completed = { reading: 0, writing: 0, math: 0 };
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = undefined;
});

describe("greeting waits for returning/new evidence", () => {
  it("does not greet a returning learner as new while progress is unresolved", async () => {
    await act(async () => {
      root = create(<Probe progressReady={false} />);
    });
    await act(async () => latest.requestGreeting("writing"));
    expect(latest.personal.greeting).toBeNull();
    expect(personalMoments.has("greeting")).toBe(false); // slot not spent

    // The cache hydrates and shows prior work; only then is the slot used.
    mocks.completed.writing = 3;
    await act(async () => root?.update(<Probe progressReady={true} />));
    expect(latest.personal.greeting).toBe("Welcome back, Ayaan. Let's continue with tracing.");
    expect(personalMoments.has("greeting")).toBe(true);
  });

  it("still greets a genuinely new learner once readiness is known", async () => {
    await act(async () => {
      root = create(<Probe progressReady={false} />);
    });
    await act(async () => latest.requestGreeting("math"));
    expect(latest.personal.greeting).toBeNull();
    await act(async () => root?.update(<Probe progressReady={true} />));
    expect(latest.personal.greeting).toBe("Hi Ayaan! I'm Edu. Let's get started.");
  });

  it("waits for the profile too, and keeps the at-most-once guard", async () => {
    mocks.session = { ...mocks.session, onboarding: {} };
    await act(async () => {
      root = create(<Probe progressReady={true} />);
    });
    await act(async () => latest.requestGreeting("math"));
    expect(latest.personal.greeting).toBeNull();
    expect(personalMoments.has("greeting")).toBe(false);

    mocks.session = {
      ...mocks.session,
      onboarding: { profile: { name: "Ayaan", learningStage: "building_basics" } },
    };
    await act(async () => root?.update(<Probe progressReady={true} />));
    expect(latest.personal.greeting).not.toBeNull();

    await act(async () => latest.requestGreeting("math")); // a second ask is silent
    expect(personalMoments.has("greeting")).toBe(true);
  });
});
