// G2 (launch fixes) on the real screens: Next (Reading's Continue) is hidden
// before success and shown after; Skip for now appears only after the third
// supported try; saved progress from before still loads. The mocks follow
// tests/launch-g1-retry.test.tsx.
import type React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReadingPage } from "../src/routes/reading";
import { MathPage } from "../src/routes/math";
import { WritingPage } from "../src/routes/writing";
import { resetVoiceTelemetryForTests } from "../src/modules/reading/transcriptLog";
import { mathCandidates, readingCandidates, writingCandidates } from "../src/modules/adaptive/skills";
import { getMathItems } from "../src/modules/math";
import { getReadingItems } from "../src/modules/reading";
import { getWritingItems } from "../src/modules/writing";
import { restoreSequentialCandidate } from "../src/modules/literacy/sequential";
import { sequentialLesson } from "../src/modules/lessonFlow";

const mocks = vi.hoisted(() => ({
  record: vi.fn(),
  lastCapture: vi.fn(),
  transcribe: vi.fn(),
  persist: vi.fn(),
  complete: vi.fn(),
  teacherHandle: vi.fn(),
  teacherCancel: vi.fn(),
  teacherInput: vi.fn(),
  playClip: vi.fn(),
  restored: null as any,
  insert: vi.fn(),
  showTrace: vi.fn(),
  clearTrace: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => () => ({}),
  ClientOnly: ({ fallback }: any) => fallback,
}));
vi.mock("@tanstack/react-start", () => ({
  useServerFn: () => mocks.transcribe,
  createServerFn: () => ({ validator: () => ({ handler: () => ({}) }) }),
}));
vi.mock("@/modules/auth/AuthGuard", () => ({ AuthGuard: ({ children }: any) => children }));
vi.mock("@/modules/edu/dialogue", async () => {
  const actual = await vi.importActual<any>("../src/modules/edu/dialogue");
  const controller = {
    handle: mocks.teacherHandle,
    cancel: mocks.teacherCancel,
    setInputBehavior: mocks.teacherInput,
  };
  return {
    ...actual,
    useTeacherDialogue: () => ({
      controller,
      snapshot: { behavior: "idle", currentDialogue: null, isSpeaking: false, recentDialogueIds: [] },
    }),
  };
});
vi.mock("@/modules/edu/personalization", async () => {
  const actual = await vi.importActual<any>("../src/modules/edu/personalization");
  return {
    ...actual,
    useEduPersonalization: () => ({
      personal: { greeting: null, milestone: null },
      settled: true,
      greet: () => null,
      celebrate: () => null,
    }),
  };
});
vi.mock("@/components/AppLayout", () => ({ AppLayout: ({ children }: any) => children }));
vi.mock("@/components/EduAvatar", () => ({ EduAvatar: () => null }));
vi.mock("@/modules/literacy", () => ({
  useLiteracyLesson: () => mocks.restored,
  nextWritingSupport: () => "trace",
}));
vi.mock("@/modules/voiceTutor/useMicRecorder", () => ({
  useMicRecorder: () => ({
    supported: true,
    recording: false,
    record: mocks.record,
    lastCapture: mocks.lastCapture,
  }),
}));
vi.mock("@/modules/voiceTutor/audioEncoding", () => ({ blobToBase64: async () => "fake" }));
vi.mock("@/modules/audio/player", () => ({
  playClip: mocks.playClip,
  cancelClipPlayback: vi.fn(),
}));
vi.mock("@/modules/reading/progress", () => ({ readingProgress: { markCompleted: mocks.complete } }));
vi.mock("@/modules/math/progress", () => ({ mathProgress: { markCompleted: mocks.complete } }));
vi.mock("@/modules/writing/progress", () => ({ writingProgress: { markCompleted: mocks.complete } }));
vi.mock("@/modules/reading/progressService", () => ({ fetchReadingProgress: vi.fn() }));
vi.mock("@/modules/math/progressService", () => ({ fetchMathProgress: vi.fn() }));
vi.mock("@/modules/writing/progressService", () => ({ fetchWritingProgress: vi.fn() }));
vi.mock("@/modules/writing/attemptLog", () => ({ recordWritingFailedAttempt: vi.fn() }));
vi.mock("@/modules/writing/components/WritingCanvas", async () => {
  const React = await vi.importActual<typeof import("react")>("react");
  return {
    SHOW_ME_DURATION_MS: 100,
    WritingCanvas: React.forwardRef((props: any, ref) => {
      React.useImperativeHandle(ref, () => ({ clear: mocks.clearTrace, playShowMe: mocks.showTrace }));
      return <div data-canvas={true} {...props} />;
    }),
  };
});
vi.mock("@/modules/adaptive", async () => {
  const actual = await vi.importActual<any>("../src/modules/adaptive");
  return { ...actual, adaptiveService: { recordAndSelect: mocks.persist } };
});
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: () => ({ insert: mocks.insert }),
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  }),
}));

let root: ReactTestRenderer;
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as any).window = {
    setTimeout,
    clearTimeout,
    speechSynthesis: { cancel: vi.fn(), speak: vi.fn() },
    localStorage: { getItem: () => null, setItem: () => {} },
  };
  (globalThis as any).SpeechSynthesisUtterance = class {};
  mocks.persist.mockResolvedValue(null);
  mocks.teacherHandle.mockResolvedValue(null);
  mocks.playClip.mockResolvedValue(undefined);
  mocks.record.mockResolvedValue({
    blob: new Blob(["clip"]),
    mimeType: "audio/wav",
    durationMs: 1500,
    signalPeakRms: 0.2,
    signalAnalysis: "detected",
  });
  mocks.lastCapture.mockReturnValue(null);
  mocks.insert.mockResolvedValue({ error: null, status: 201 });
  vi.spyOn(console, "log").mockImplementation(() => {});
  resetVoiceTelemetryForTests();
});
afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = undefined as unknown as ReactTestRenderer;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const heard = (transcript: string | null) => ({
  transcript,
  errorCategory: transcript ? null : "empty_transcript",
  diagnostics: { providerStatus: 200, provider: "deepgram" },
});
const start = (kind: "reading" | "math" | "writing", id: string, completedIds: string[] = []) => {
  const pool =
    kind === "reading"
      ? readingCandidates(getReadingItems())
      : kind === "math"
        ? mathCandidates(getMathItems())
        : writingCandidates(getWritingItems());
  const candidate = pool.find((c) => c.activityId === id)!;
  mocks.restored = { candidate, fallback: candidate, completedIds };
};
const mount = async (el: React.ReactElement) => {
  await act(async () => {
    root = create(el);
  });
};
const labels = () =>
  root.root
    .findAll((n) => n.type === "button" && Boolean(n.props["aria-label"]))
    .map((n) => n.props["aria-label"] as string);
const press = async (label: string) => {
  const b = root.root.findAll((n) => typeof n.type === "string" && n.props["aria-label"] === label)[0];
  expect(b, label).toBeTruthy();
  await act(async () => {
    void b.props.onClick();
    await vi.advanceTimersByTimeAsync(0);
  });
};
const NEXT_LIKE = ["Next", "Continue", "Skip for now"];
const nextShown = () => labels().filter((l) => NEXT_LIKE.includes(l));
const wait = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe("G2 Reading: Continue (its Next) is hidden before success and shown after", () => {
  it("no Continue through the hint and the demonstration; Continue after a success", async () => {
    start("reading", "letter-a");
    await mount(<ReadingPage />);
    await press("Listen");
    expect(nextShown()).toEqual([]);
    for (let i = 0; i < 2; i++) {
      mocks.transcribe.mockResolvedValueOnce(heard("zed"));
      await press(i === 0 ? "Your turn" : "Try again");
      await wait(10_000);
      expect(nextShown(), `after wrong ${i + 1}`).toEqual([]);
    }
    mocks.transcribe.mockResolvedValueOnce(heard("a"));
    await press("Try again");
    expect(nextShown()).toEqual(["Continue"]);
    expect(mocks.complete).not.toHaveBeenCalled(); // the celebration comes first
    await wait(3500);
    expect(mocks.complete).toHaveBeenCalledWith("letter-a", "letter");
  });

  it("'Skip for now' appears only after the third supported try, and re-queues the item", async () => {
    start("reading", "letter-a");
    await mount(<ReadingPage />);
    await press("Listen");
    mocks.transcribe.mockResolvedValue(heard("zed"));
    await press("Your turn");
    await press("Try again");
    expect(labels()).not.toContain("Skip for now");
    await press("Try again");
    expect(labels()).toContain("Skip for now");
    expect(labels()).not.toContain("Continue");
    await press("Skip for now");
    expect(mocks.complete).not.toHaveBeenCalled();
    // B comes up; A was put back near the end of this lesson.
    expect(root.root.findByProps({ "data-skill-id": "reading.letter.uppercase.B" })).toBeTruthy();
  });
});

describe("G2 Math: Next is hidden before success and shown after", () => {
  it("not on the question, a wrong try, the demonstration or 'later'; yes after a success", async () => {
    start("math", "number-3-recognize");
    await mount(<MathPage />);
    expect(nextShown()).toEqual([]);
    mocks.transcribe.mockResolvedValue(heard("seven"));
    for (let i = 0; i < 2; i++) {
      await press("Your turn");
      await wait(10_000);
      expect(nextShown(), `after wrong ${i + 1}`).toEqual([]);
    }
    await press("Your turn");
    expect(nextShown()).toEqual(["Skip for now"]);
    mocks.transcribe.mockResolvedValue(heard("three"));
    await press("Your turn");
    expect(nextShown()).toEqual(["Next"]);
    await press("Next");
    expect(mocks.complete).toHaveBeenCalledTimes(1);
    expect(mocks.complete).toHaveBeenCalledWith("number-3-recognize", "recognize");
    await wait(10_000);
    expect(mocks.complete).toHaveBeenCalledTimes(1); // Next never advances twice
  });
});

describe("G2 Writing: Next is hidden before success and shown after", () => {
  const trace = async (passed: boolean) => {
    await act(async () => {
      await root.root.findByProps({ "data-canvas": true }).props.onAttempt({
        passed,
        containmentScore: passed ? 90 : 20,
        coverageScore: passed ? 90 : 20,
        strokeCount: 1,
        startedAt: "2026-10-25T00:00:00Z",
        completedAt: "2026-10-25T00:00:04Z",
        responseTimeMs: 4000,
      });
      await vi.advanceTimersByTimeAsync(0);
    });
  };
  it("no Next through the ladder; Next after a passing trace", async () => {
    start("writing", "letter-r");
    await mount(<WritingPage />);
    expect(nextShown()).toEqual([]);
    await trace(false);
    expect(nextShown()).toEqual([]);
    await trace(false);
    await wait(10_000);
    expect(nextShown()).toEqual([]);
    expect(mocks.complete).not.toHaveBeenCalled();
    await trace(false);
    expect(nextShown()).toEqual(["Skip for now"]);
    await trace(true);
    expect(nextShown()).toEqual(["Next"]);
    await press("Next");
    expect(mocks.complete).toHaveBeenCalledWith("letter-r", "letter");
  });
});

describe("G2 saved progress from before still loads", () => {
  it("old completed ids restore to the same item, and the lesson skips finished ones", () => {
    const candidates = readingCandidates(getReadingItems());
    const old = restoreSequentialCandidate(candidates, ["letter-a", "letter-b"], []);
    expect(old?.activityId).toBe("letter-c");
    const lesson = sequentialLesson(
      getReadingItems().map((i) => i.id),
      old!.activityId,
      4,
      new Set(["letter-a", "letter-b", "letter-d"]),
    );
    expect(lesson.map((e) => e.itemId)).toEqual(["letter-c", "letter-e", "letter-f", "letter-g"]);
  });

  it("the Reading screen opens on the restored item with old progress", async () => {
    start("reading", "letter-c", ["letter-a", "letter-b"]);
    await mount(<ReadingPage />);
    expect(root.root.findByProps({ "data-skill-id": "reading.letter.uppercase.C" })).toBeTruthy();
    expect(root.root.findByProps({ "aria-label": "Lesson progress" }).props["aria-valuetext"]).toBe(
      "1 of 8", // G3: a lesson of 8 (new letters, then reviews of A and B)
    );
  });
});

import { discriminationCandidates, getDiscriminationActivity } from "../src/modules/adaptive/discrimination";

describe("G2 Reading discrimination: a wrong choice is never moved past", () => {
  it("wrong choices stay on the activity; the right one moves on", async () => {
    const disc = discriminationCandidates()[0];
    const activity = getDiscriminationActivity(disc.activityId)!;
    const fallback = readingCandidates(getReadingItems()).find((c) => c.activityId === "letter-b")!;
    mocks.restored = { candidate: disc, fallback, completedIds: [] };
    await mount(<ReadingPage />);
    const wrong = activity.choices.find((c) => c !== activity.correctChoice)!;
    for (let i = 0; i < 3; i++) {
      await press(`Choose lowercase ${wrong}`);
      await wait(5000);
      expect(labels(), `wrong ${i + 1}`).toContain(`Choose lowercase ${activity.correctChoice}`);
    }
    await press(`Choose lowercase ${activity.correctChoice}`);
    await wait(2000);
    expect(labels()).not.toContain(`Choose lowercase ${activity.correctChoice}`);
    expect(root.root.findByProps({ "data-skill-id": "reading.letter.uppercase.B" })).toBeTruthy();
  });
});
