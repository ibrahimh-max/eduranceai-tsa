// G3 (launch fixes): bigger lessons (about 4 new items plus 4 to 6 spaced
// reviews, 8 to 10 in all), the lesson-complete moment after the whole lesson,
// and a 6-7 activity day plan on the home screen. Screen mocks follow
// tests/launch-g2-screens.test.tsx.
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReadingPage } from "../src/routes/reading";
import { resetVoiceTelemetryForTests } from "../src/modules/reading/transcriptLog";
import { readingCandidates } from "../src/modules/adaptive/skills";
import { getReadingItems } from "../src/modules/reading";
import {
  LESSON_MAX_ITEMS,
  LESSON_MIN_ITEMS,
  LESSON_NEW_ITEMS,
  REVIEW_BLOCK_MAX,
  buildLesson,
  nextLessonStart,
  spacedReviews,
} from "../src/modules/lessonFlow";
import { DAY_PLAN_MAX, DAY_PLAN_MIN, buildDayPlan } from "../src/modules/dayPlan";
import { DashboardView } from "../src/modules/dashboard/DashboardView";
import { buildDashboardPlan, type DashboardInputs } from "../src/modules/dashboard/plan";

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
  Link: ({ to, children, ...rest }: any) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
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
const press = async (label: string) => {
  const b = root.root.findAll((n) => typeof n.type === "string" && n.props["aria-label"] === label)[0];
  expect(b, label).toBeTruthy();
  await act(async () => {
    void b.props.onClick();
    await vi.advanceTimersByTimeAsync(0);
  });
};
const letters = (s: string) => s.split("").map((l) => `letter-${l}`);
const IDS = getReadingItems().map((i) => i.id);

describe("G3 lesson size and the new-plus-review mix are named constants", () => {
  it("at least 4 new, at most 3 reviews, 8 to 10 in all", () => {
    expect(LESSON_NEW_ITEMS).toBe(4);
    expect(REVIEW_BLOCK_MAX).toBe(3);
    expect([LESSON_MIN_ITEMS, LESSON_MAX_ITEMS]).toEqual([8, 10]);
  });

  it("a returning learner: the new letters in order first, then the review block", () => {
    const done = new Set(letters("abcdefghij"));
    const lesson = buildLesson({ orderedIds: IDS, startId: "letter-k", completed: done });
    expect(lesson).toHaveLength(8);
    expect(lesson[0]).toEqual({ itemId: "letter-k", role: "new" });
    expect(lesson.filter((e) => e.role === "new").map((e) => e.itemId)).toEqual(letters("klmno"));
    const reviews = lesson.filter((e) => e.role === "review").map((e) => e.itemId);
    expect(reviews).toHaveLength(3);
    expect(reviews.slice(0, 2)).toEqual(letters("ji")); // the most recent first
    for (const r of reviews) expect(done.has(r)).toBe(true);
    // No review ever sits between two new items.
    expect(lesson.map((e) => e.role)).toEqual([
      "new", "new", "new", "new", "new", "review", "review", "review",
    ]);
    expect(new Set(lesson.map((e) => e.itemId)).size).toBe(lesson.length);
  });

  it("items due for review (skipped yesterday) come first, at most 3 of them", () => {
    const done = new Set(letters("abcdefghij"));
    const due = [...letters("cefg"), "letter-a", "letter-b", "letter-d"];
    const lesson = buildLesson({ orderedIds: IDS, startId: "letter-k", completed: done, dueReviews: due });
    const reviews = lesson.filter((e) => e.role === "review").map((e) => e.itemId);
    expect(reviews).toEqual(due.slice(0, REVIEW_BLOCK_MAX));
    expect(lesson.length).toBeGreaterThanOrEqual(LESSON_MIN_ITEMS);
    expect(lesson.length).toBeLessThanOrEqual(LESSON_MAX_ITEMS);
  });

  it("a brand-new learner has nothing to review: 8 new items", () => {
    const lesson = buildLesson({ orderedIds: IDS, startId: "letter-a", completed: new Set() });
    expect(lesson.map((e) => e.itemId)).toEqual(letters("abcdefgh"));
    expect(lesson.every((e) => e.role === "new")).toBe(true);
  });

  it("every lesson is 8 to 10 items, wherever it starts", () => {
    for (let n = 0; n < 40; n++) {
      const done = new Set(IDS.slice(0, n));
      const start = IDS[n];
      const lesson = buildLesson({ orderedIds: IDS, startId: start, completed: done });
      expect(lesson.length, start).toBeGreaterThanOrEqual(LESSON_MIN_ITEMS);
      expect(lesson.length, start).toBeLessThanOrEqual(LESSON_MAX_ITEMS);
      expect(new Set(lesson.map((e) => e.itemId)).size).toBe(lesson.length);
    }
  });

  it("spaced reviews spread across older items; the next lesson starts after the last new one", () => {
    const learned = letters("abcdefghijklmnop");
    const picks = spacedReviews(learned, 4);
    expect(picks.slice(0, 2)).toEqual(letters("po"));
    expect(new Set(picks).size).toBe(4);
    const lesson = buildLesson({ orderedIds: IDS, startId: "letter-k", completed: new Set(letters("abcdefghij")) });
    // The lesson's new items run k..o, so the next one starts after o.
    expect(nextLessonStart(IDS, lesson, new Set(letters("abcdefghijklmno")))).toBe("letter-p");
  });

  it("old progress (completed ids only) still builds a lesson", () => {
    const lesson = buildLesson({ orderedIds: IDS, startId: "letter-c", completed: new Set(letters("ab")) });
    expect(lesson[0].itemId).toBe("letter-c");
    expect(lesson.map((e) => e.itemId)).toEqual(expect.arrayContaining(letters("ab")));
  });
});

describe("G3 the lesson-complete screen fires after the full lesson, not after 4", () => {
  it("a new learner finishes 8 letters before 'Lesson complete!'", async () => {
    const candidate = readingCandidates(getReadingItems()).find((c) => c.activityId === "letter-a")!;
    mocks.restored = { candidate, fallback: candidate, completedIds: [] };
    await act(async () => {
      root = create(<ReadingPage />);
    });
    expect(root.root.findByProps({ "aria-label": "Lesson progress" }).props["aria-valuetext"]).toBe("1 of 8");
    for (const l of "abcdefgh") {
      await press("Listen");
      mocks.transcribe.mockResolvedValueOnce(heard(l));
      await press("Your turn");
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3500);
      });
      const done = JSON.stringify(root.toJSON()).includes("Lesson complete!");
      expect(done, `after ${l}`).toBe(l === "h");
    }
    expect(root.root.findByProps({ "aria-label": "Keep reading" })).toBeTruthy();
  });
});

const DASH: DashboardInputs = {
  name: "Asha",
  stage: "starting_out",
  level: "kg",
  hour: 9,
  hasDiagnostic: false,
  topPriorityConcept: null,
  priorityConceptCount: 0,
  diagnosticScore: null,
  diagnosticMinutes: 40,
  reading: { completed: 0, total: 52, nextLabel: "A" },
  writing: { completed: 0, total: 36, nextLabel: "A" },
  numbers: { completed: 0, total: 61, nextLabel: "0" },
  pulseDue: false,
};

describe("G3 the day plan", () => {
  it("a new learner: 6 activities built from the existing ones", () => {
    const plan = buildDayPlan({
      readingDone: 0,
      writingDone: 0,
      numbersDone: 0,
      dueReviews: 0,
      nextLetters: ["A", "B", "C", "D"],
    });
    expect(plan.map((a) => a.kind)).toEqual([
      "listen_and_repeat",
      "say_numbers",
      "tracing",
      "counting",
      "mini_review",
      "celebration",
    ]);
    expect(plan.length).toBeGreaterThanOrEqual(DAY_PLAN_MIN);
    expect(plan[0].detail).toBe("New letters: A, B, C and D");
    expect(plan.filter((a) => a.to).map((a) => a.to)).toEqual([
      "/reading",
      "/math",
      "/writing",
      "/math",
      "/reading",
    ]);
  });

  it("a returning learner: 7, starting with a warm-up review", () => {
    const plan = buildDayPlan({ readingDone: 10, writingDone: 2, numbersDone: 5, dueReviews: 2 });
    expect(plan).toHaveLength(DAY_PLAN_MAX);
    expect(plan[0]).toMatchObject({ kind: "warm_up_review", to: "/reading" });
    expect(plan[0].detail).toContain("2 from last time");
    expect(plan.at(-1)?.kind).toBe("celebration");
  });

  it("without the Numbers scene it still has 6 to 7 activities", () => {
    for (const done of [0, 4]) {
      const plan = buildDayPlan({
        readingDone: done,
        writingDone: 0,
        numbersDone: 0,
        dueReviews: 0,
        includeNumbers: false,
      });
      expect(plan.length).toBeGreaterThanOrEqual(DAY_PLAN_MIN);
      expect(plan.length).toBeLessThanOrEqual(DAY_PLAN_MAX);
      expect(plan.some((a) => a.to === "/math")).toBe(false);
    }
  });

  it("the home screen shows today's plan for early learners only", () => {
    const plan = buildDashboardPlan({ ...DASH, nextLetters: ["A", "B", "C", "D"] });
    expect(plan.todayPlan).toHaveLength(6);
    let screen!: ReactTestRenderer;
    act(() => {
      screen = create(<DashboardView plan={plan} />);
    });
    const text = JSON.stringify(screen.toJSON());
    expect(text).toContain("Today's plan");
    expect(screen.root.findAll((n) => n.type === "li" && n.props["data-day-activity"] !== undefined)).toHaveLength(6);
    expect(text).toContain("Listen and repeat");
    expect(text).toContain("Celebrate!");
    act(() => screen.unmount());
    expect(buildDashboardPlan({ ...DASH, stage: "high_school", level: "grade_10" }).todayPlan).toBeNull();
    const returning = buildDashboardPlan({
      ...DASH,
      reading: { completed: 6, total: 52, nextLabel: "G" },
      dueReviews: 1,
    });
    expect(returning.todayPlan).toHaveLength(7);
  });
});
