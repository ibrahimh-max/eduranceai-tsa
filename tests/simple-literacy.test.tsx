import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { ReadingPage } from "../src/routes/reading";
import { WritingPage } from "../src/routes/writing";
import { MathPage } from "../src/routes/math";
import { getReadingItems } from "../src/modules/reading";
import { getWritingItems } from "../src/modules/writing";
import { getMathItems } from "../src/modules/math";
import { evaluateSpeech } from "../src/modules/reading/speechEvidence";
import { createReadingAttempt, finalizeLearningAttempt } from "../src/modules/adaptive/attempts";
import { updateMastery } from "../src/modules/adaptive/mastery";
import { restoreSequentialCandidate } from "../src/modules/literacy/sequential";
import {
  mathCandidates,
  readingCandidates,
  writingCandidates,
} from "../src/modules/adaptive/skills";
import { classifyRecordingSignal, hasAudibleSignal } from "../src/modules/voiceTutor/audioSignal";

const mocks = vi.hoisted(() => ({
  record: vi.fn(),
  transcribe: vi.fn(),
  persist: vi.fn(),
  complete: vi.fn(),
  clearTrace: vi.fn(),
  showTrace: vi.fn(),
  teacherHandle: vi.fn(),
  personal: { greeting: null as string | null, milestone: null as string | null },
  teacherCancel: vi.fn(),
  teacherInput: vi.fn(),
  playClip: vi.fn(),
  restored: null as any,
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
      snapshot: {
        behavior: "idle",
        currentDialogue: null,
        isSpeaking: false,
        recentDialogueIds: [],
      },
    }),
  };
});
// Name personalization has its own tests (src/modules/edu/personalization);
// these route tests run on a stubbed window and mocked progress stores, so the
// hook (which reads the session store) is replaced here. `mocks.personal` lets
// a test decide what the learner's name moments say.
vi.mock("@/modules/edu/personalization", async () => {
  const actual = await vi.importActual<any>("../src/modules/edu/personalization");
  return {
    ...actual,
    useEduPersonalization: () => ({
      personal: { greeting: null, milestone: null },
      settled: true,
      greet: () => mocks.personal.greeting,
      celebrate: () => mocks.personal.milestone,
    }),
  };
});
vi.mock("@/components/AppLayout", () => ({ AppLayout: ({ children }: any) => children }));
vi.mock("@/components/EduAvatar", () => ({ EduAvatar: () => null }));
vi.mock("@/modules/literacy", () => ({
  useLiteracyLesson: () => mocks.restored,
  nextWritingSupport: () => "trace",
}));
// useMicRecorder/audioEncoding moved to modules/voiceTutor/ (Voice Tutor
// consolidation) — useVoiceTutor() imports them internally by relative
// path, so mocking them at their new location still intercepts what
// routes/reading.tsx sees through the hook.
vi.mock("@/modules/voiceTutor/useMicRecorder", () => ({
  useMicRecorder: () => ({ supported: true, recording: false, record: mocks.record }),
}));
vi.mock("@/modules/voiceTutor/audioEncoding", () => ({ blobToBase64: async () => "fake" }));
vi.mock("@/modules/audio/player", () => ({
  playClip: mocks.playClip,
  cancelClipPlayback: vi.fn(),
}));
vi.mock("@/modules/reading/progress", () => ({
  readingProgress: { markCompleted: mocks.complete },
}));
vi.mock("@/modules/writing/progress", () => ({
  writingProgress: { markCompleted: mocks.complete },
}));
vi.mock("@/modules/math/progress", () => ({
  mathProgress: { markCompleted: mocks.complete },
}));
vi.mock("@/modules/reading/progressService", () => ({ fetchReadingProgress: vi.fn() }));
vi.mock("@/modules/writing/progressService", () => ({ fetchWritingProgress: vi.fn() }));
vi.mock("@/modules/math/progressService", () => ({ fetchMathProgress: vi.fn() }));
vi.mock("@/modules/reading/transcriptLog", () => ({
  recordUnmatchedTranscript: vi.fn(),
  reportVoiceAttempt: vi.fn(),
}));
vi.mock("@/modules/writing/attemptLog", () => ({ recordWritingFailedAttempt: vi.fn() }));
vi.mock("@/modules/writing/components/WritingCanvas", async () => {
  const React = await vi.importActual<typeof import("react")>("react");
  return {
    SHOW_ME_DURATION_MS: 100,
    WritingCanvas: React.forwardRef((props: any, ref) => {
      React.useImperativeHandle(ref, () => ({
        clear: mocks.clearTrace,
        playShowMe: mocks.showTrace,
      }));
      return <div data-canvas={true} {...props} />;
    }),
  };
});
vi.mock("@/modules/adaptive", async () => {
  const actual = await vi.importActual<any>("../src/modules/adaptive");
  return { ...actual, adaptiveService: { recordAndSelect: mocks.persist } };
});
let root: ReactTestRenderer;
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as any).window = {
    setTimeout,
    clearTimeout,
    speechSynthesis: { cancel: vi.fn(), speak: vi.fn() },
    localStorage: { getItem: () => null },
  };
  (globalThis as any).SpeechSynthesisUtterance = class {};
  const candidate = readingCandidates(getReadingItems()).find((c) => c.activityId === "letter-r")!;
  mocks.restored = { candidate, fallback: candidate, completedIds: [] };
  mocks.persist.mockResolvedValue({
    selection: { candidate: { activityId: "letter-a", kind: "practice" } },
  });
  mocks.teacherHandle.mockResolvedValue(null);
  mocks.personal = { greeting: null, milestone: null };
  mocks.playClip.mockResolvedValue(undefined);
  mocks.record.mockResolvedValue({ blob: new Blob(["clip"]), mimeType: "audio/webm" });
});
afterEach(async () => {
  if (root) await act(async () => root.unmount());
  vi.useRealTimers();
});
const mountReading = async () => {
  await act(async () => {
    root = create(<ReadingPage />);
  });
};
const click = async (label: string) => {
  await act(async () => {
    await root.root.findByProps({ "aria-label": label }).props.onClick();
  });
};

describe("sequential Reading UI", () => {
  it("renders Reading through the shared Rive-backed Edu seam", async () => {
    await mountReading();
    expect(root.root.findByProps({ "data-edu-renderer": "rive" })).toBeTruthy();
  });
  it("does not transcribe or evaluate until the recorded audio is ready", async () => {
    let resolveRecording!: (clip: { blob: Blob; mimeType: string }) => void;
    mocks.record.mockReturnValue(
      new Promise((resolve) => {
        resolveRecording = resolve;
      }),
    );
    mocks.transcribe.mockResolvedValue({ transcript: "R", errorCategory: null });
    await mountReading();

    await click("Listen");
    let interaction!: Promise<void>;
    await act(async () => {
      interaction = root.root.findByProps({ "aria-label": "Your turn" }).props.onClick();
      await Promise.resolve();
    });
    expect(mocks.transcribe).not.toHaveBeenCalled();
    expect(mocks.persist).not.toHaveBeenCalled();

    await act(async () => {
      resolveRecording({ blob: new Blob(["ready"]), mimeType: "audio/webm" });
      await interaction;
    });
    expect(mocks.transcribe).toHaveBeenCalledTimes(1);
    expect(mocks.persist.mock.calls[0][0].attempt).toMatchObject({
      outcome: "independent_success",
      success: true,
    });
  });

  it("STT timeout stays neutral and never advances", async () => {
    mocks.transcribe.mockImplementation(() => new Promise(() => {}));
    await mountReading();
    await click("Listen");
    let pending: Promise<void>;
    await act(async () => {
      pending = root.root.findByProps({ "aria-label": "Your turn" }).props.onClick();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15001);
      await pending!;
    });
    expect(mocks.complete).not.toHaveBeenCalled();
    expect(mocks.persist.mock.calls[0][0].attempt).toMatchObject({
      outcome: "technical_failure",
      success: null,
    });
  });
  it.each([null, undefined, "", "  ", "..."])(
    "missing transcript %s cannot pass or advance",
    async (transcript) => {
      mocks.transcribe.mockResolvedValue({ transcript });
      await mountReading();
      await click("Listen");
      await click("Your turn");
      await act(async () => vi.advanceTimersByTime(3000));
      expect(mocks.complete).not.toHaveBeenCalled();
      expect(JSON.stringify(root.toJSON())).not.toContain("Great job");
      expect(mocks.persist.mock.calls[0][0].attempt).toMatchObject({
        outcome: "technical_failure",
        success: null,
      });
      // The manual fallback only appears after a *repeated* technical
      // failure (never on the first one) — see ReadingActionArea's
      // technical-failure state and docs/READING_STATE_DRIVEN_UI.md.
      await click("Try again");
      await click("Continue without speech check");
      expect(mocks.complete).toHaveBeenCalledWith("letter-r", "letter");
      expect(mocks.persist.mock.calls.at(-1)![0].attempt).toMatchObject({
        outcome: "unmeasured",
        success: null,
      });
    },
  );
  it.each(["microphone", "request"])("%s failure stays neutral", async (kind) => {
    if (kind === "microphone") mocks.record.mockResolvedValue(null);
    else mocks.transcribe.mockRejectedValue(new Error("STT failed"));
    await mountReading();
    await click("Listen");
    await click("Your turn");
    expect(mocks.complete).not.toHaveBeenCalled();
    expect(mocks.persist.mock.calls[0][0].attempt.success).toBeNull();
  });
  it("manual fallback advances explicitly and remains unmeasured", async () => {
    mocks.record.mockResolvedValue(null);
    await mountReading();
    await click("Listen");
    await click("Your turn");
    await click("Try again");
    await click("Continue without speech check");
    expect(mocks.complete).toHaveBeenCalledWith("letter-r", "letter");
    expect(mocks.persist.mock.calls.at(-1)![0].attempt).toMatchObject({
      outcome: "unmeasured",
      success: null,
    });
  });
  it("R progresses to S then T despite injected A review recommendations", async () => {
    mocks.transcribe.mockResolvedValue({ transcript: "R" });
    await mountReading();
    await click("Listen");
    await click("Your turn");
    await act(async () => vi.advanceTimersByTime(1700));
    mocks.transcribe.mockResolvedValue({ transcript: "S" });
    await click("Listen");
    await click("Your turn");
    await act(async () => vi.advanceTimersByTime(1700));
    expect(mocks.complete.mock.calls.map((c) => c[0])).toEqual(["letter-r", "letter-s"]);
  });
  it("two genuine errors provide help and progress; technical failures do not consume retries", async () => {
    mocks.record.mockResolvedValueOnce(null);
    await mountReading();
    await click("Listen");
    await click("Your turn");
    mocks.transcribe.mockResolvedValue({ transcript: "wrong" });
    await click("Try again");
    expect(mocks.complete).not.toHaveBeenCalled();
    await click("Try again");
    await act(async () => vi.advanceTimersByTime(2700));
    expect(mocks.complete).toHaveBeenCalledWith("letter-r", "letter");
    expect(mocks.persist.mock.calls.at(-1)![0].attempt.attemptNumber).toBe(2);
  });
});
// Replay guard audit (docs/VOICE_RELIABILITY_AUDIT.md §6). Every state in which
// the UI renders a replay control must let a click actually play the item's
// audio. This is the regression proof for a known bug: in the "say it together"
// remediation state the control is drawn but its handler (handleListen) is
// guarded by `busy`, which that state holds true until it auto-advances, so the
// click is silently dropped. The remediation row FAILS until that is fixed.
describe("replay control works in every state that renders it", () => {
  const wrong = () => mocks.transcribe.mockResolvedValue({ transcript: "wrong" });

  const reachIntro = async () => {
    await mountReading();
    return "Listen";
  };
  const reachReady = async () => {
    await mountReading();
    await click("Listen");
    return "Hear it again";
  };
  const reachIncorrect = async () => {
    wrong();
    await mountReading();
    await click("Listen");
    await click("Your turn");
    return "Listen again";
  };
  const reachRemediation = async () => {
    wrong();
    await mountReading();
    await click("Listen");
    await click("Your turn");
    await click("Try again");
    return "Hear it again";
  };

  it.each([
    ["intro", reachIntro],
    ["ready", reachReady],
    ["incorrect", reachIncorrect],
    ["remediation", reachRemediation],
  ])("%s: clicking replay plays the item audio", async (_state, reach) => {
    const label = await reach();
    const before = mocks.playClip.mock.calls.length;
    await click(label);
    expect(mocks.playClip.mock.calls.length).toBe(before + 1);
  });
});

describe("tracing-only Writing UI", () => {
  it("renders in the shared learner scene and exposes presentation-only Edu states", async () => {
    const c = writingCandidates(getWritingItems()).find(
      (candidate) => candidate.activityId === "letter-r",
    )!;
    mocks.restored = { candidate: c, fallback: c, completedIds: [] };
    await act(async () => {
      root = create(<WritingPage />);
    });

    expect(root.root.findByProps({ "aria-label": "Writing practice" }).props["data-scene"]).toBe(
      "writing-studio",
    );
    expect(root.root.findByProps({ "data-writing-state": "intro" })).toBeTruthy();
    expect(root.root.findByProps({ "data-edu-state": "idle" })).toBeTruthy();
    expect(root.root.findByProps({ "data-edu-renderer": "rive" })).toBeTruthy();
    expect(mocks.teacherHandle).toHaveBeenCalledWith({
      type: "lesson_started",
      context: "writing",
    });

    await click("Show me");
    expect(mocks.showTrace).toHaveBeenCalledTimes(1);
    expect(root.root.findByProps({ "data-writing-state": "demonstration" })).toBeTruthy();
    expect(root.root.findByProps({ "data-edu-state": "pointing" })).toBeTruthy();
    expect(mocks.teacherHandle).toHaveBeenCalledWith({
      type: "demonstration",
      context: "writing",
    });
    await act(async () => vi.advanceTimersByTime(100));
    expect(root.root.findByProps({ "data-writing-state": "ready_to_trace" })).toBeTruthy();

    await act(async () => {
      root.root.findByProps({ "data-canvas": true }).props.onTraceStart();
    });
    expect(root.root.findByProps({ "data-writing-state": "tracing" })).toBeTruthy();
    await click("Clear");
    expect(mocks.clearTrace).toHaveBeenCalledTimes(1);
  });

  it("two poor traces provide help then advance, while invalid measurements stay neutral", async () => {
    const c = writingCandidates(getWritingItems()).find((c) => c.activityId === "letter-r")!;
    mocks.restored = { candidate: c, fallback: c, completedIds: [] };
    await act(async () => {
      root = create(<WritingPage />);
    });
    const result = {
      passed: false,
      containmentScore: 20,
      coverageScore: 20,
      strokeCount: 1,
      startedAt: "2026-09-01T00:00:00Z",
      completedAt: "2026-09-01T00:00:04Z",
      responseTimeMs: 4000,
    };
    await act(async () => {
      await root.root
        .findByProps({ "data-canvas": true })
        .props.onAttempt({ ...result, passed: true, coverageScore: null });
    });
    expect(mocks.persist.mock.calls[0][0].attempt).toMatchObject({
      outcome: "technical_failure",
      success: null,
    });
    expect(mocks.teacherHandle).toHaveBeenCalledWith({
      type: "technical_retry",
      context: "writing",
    });
    expect(mocks.teacherHandle).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "first_error" }),
    );
    expect(root.root.findByProps({ "data-writing-state": "recovery" })).toBeTruthy();
    expect(mocks.complete).not.toHaveBeenCalled();
    await act(async () => {
      await root.root.findByProps({ "data-canvas": true }).props.onAttempt(result);
    });
    expect(root.root.findByProps({ "data-writing-state": "retry" })).toBeTruthy();
    expect(mocks.teacherHandle).toHaveBeenCalledWith({
      type: "first_error",
      context: "writing",
    });
    expect(mocks.showTrace).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTime(500));
    await act(async () => {
      await root.root.findByProps({ "data-canvas": true }).props.onAttempt(result);
    });
    expect(root.root.findByProps({ "data-writing-state": "help" })).toBeTruthy();
    expect(mocks.teacherHandle).toHaveBeenCalledWith({
      type: "repeated_error",
      context: "writing",
    });
    expect(mocks.showTrace).toHaveBeenCalledTimes(2);
    await act(async () => vi.advanceTimersByTime(500));
    expect(mocks.complete).toHaveBeenCalledWith("letter-r", "letter");
    expect(root.root.findByProps({ "data-canvas": true }).props.item).toMatchObject({
      id: "letter-s",
      supportLevel: "trace",
    });
  });
  it("advances A to B after success rather than a support variant or review", async () => {
    const c = writingCandidates(getWritingItems()).find((c) => c.activityId === "letter-a")!;
    mocks.restored = { candidate: c, fallback: c, completedIds: [] };
    await act(async () => {
      root = create(<WritingPage />);
    });
    const canvas = root.root.findByProps({ "data-canvas": true });
    await act(async () => {
      await canvas.props.onAttempt({
        passed: true,
        containmentScore: 94,
        coverageScore: 95,
        strokeCount: 3,
        startedAt: "2026-09-01T00:00:00Z",
        completedAt: "2026-09-01T00:00:04Z",
        responseTimeMs: 4000,
      });
    });
    await act(async () => vi.advanceTimersByTime(1700));
    expect(mocks.persist.mock.calls[0][0].attempt).toMatchObject({
      outcome: "independent_success",
      success: true,
    });
    expect(mocks.teacherHandle).toHaveBeenCalledWith({
      type: "first_success",
      context: "writing",
    });
    expect(root.root.findByProps({ "data-canvas": true }).props.item).toMatchObject({
      id: "letter-b",
      supportLevel: "trace",
    });
  });

  it("maps a successful trace after Show me to recovery", async () => {
    const c = writingCandidates(getWritingItems()).find(
      (candidate) => candidate.activityId === "letter-r",
    )!;
    mocks.restored = { candidate: c, fallback: c, completedIds: [] };
    await act(async () => {
      root = create(<WritingPage />);
    });
    await click("Show me");
    await act(async () => vi.advanceTimersByTime(100));
    await act(async () => {
      await root.root.findByProps({ "data-canvas": true }).props.onAttempt({
        passed: true,
        containmentScore: 94,
        coverageScore: 95,
        strokeCount: 3,
        startedAt: "2026-09-01T00:00:00Z",
        completedAt: "2026-09-01T00:00:04Z",
        responseTimeMs: 4000,
      });
    });
    expect(mocks.teacherHandle).toHaveBeenCalledWith({ type: "recovery", context: "writing" });
  });

  it("announces lesson completion after the final remaining Writing item", async () => {
    const writingItems = getWritingItems().filter(
      (item) => item.supportLevel === "trace" && item.kind !== "word",
    );
    const finalItem = writingItems.at(-1)!;
    const c = writingCandidates(getWritingItems()).find(
      (candidate) => candidate.activityId === finalItem.id,
    )!;
    mocks.restored = {
      candidate: c,
      fallback: c,
      completedIds: writingItems.slice(0, -1).map((item) => item.id),
    };
    await act(async () => {
      root = create(<WritingPage />);
    });
    await act(async () => {
      await root.root.findByProps({ "data-canvas": true }).props.onAttempt({
        passed: true,
        containmentScore: 94,
        coverageScore: 95,
        strokeCount: 3,
        startedAt: "2026-09-01T00:00:00Z",
        completedAt: "2026-09-01T00:00:04Z",
        responseTimeMs: 4000,
      });
    });
    expect(mocks.teacherHandle).toHaveBeenCalledWith({
      type: "lesson_completed",
      context: "writing",
    });
  });

  it("announces the letter-to-number activity transition without narrating every item", async () => {
    const c = writingCandidates(getWritingItems()).find(
      (candidate) => candidate.activityId === "letter-z",
    )!;
    mocks.restored = { candidate: c, fallback: c, completedIds: [] };
    await act(async () => {
      root = create(<WritingPage />);
    });
    await act(async () => {
      await root.root.findByProps({ "data-canvas": true }).props.onAttempt({
        passed: true,
        containmentScore: 94,
        coverageScore: 95,
        strokeCount: 3,
        startedAt: "2026-09-01T00:00:00Z",
        completedAt: "2026-09-01T00:00:04Z",
        responseTimeMs: 4000,
      });
    });
    await act(async () => vi.advanceTimersByTime(1700));
    expect(root.root.findByProps({ "data-canvas": true }).props.item).toMatchObject({
      id: "number-0",
      kind: "number",
    });
    expect(mocks.teacherHandle).toHaveBeenCalledWith({
      type: "activity_started",
      context: "writing",
    });
  });
});

describe("Math Learner Scene", () => {
  const mountMath = async (activityId: string, completedIds: string[] = []) => {
    const candidate = mathCandidates(getMathItems()).find(
      (entry) => entry.activityId === activityId,
    )!;
    mocks.restored = { candidate, fallback: candidate, completedIds };
    await act(async () => {
      root = create(<MathPage />);
    });
  };

  const chooseNumber = async (label: string) => {
    const choice = root.root
      .findAllByType("button")
      .find((button) => button.props.children === label);
    if (!choice) throw new Error(`Missing Math choice ${label}`);
    await act(async () => {
      await choice.props.onClick();
    });
  };

  it("renders recognition through math-lab and replays the existing number audio", async () => {
    await mountMath("number-13-recognize");
    expect(root.root.findByProps({ "aria-label": "Number practice" }).props["data-scene"]).toBe(
      "math-lab",
    );
    expect(root.root.findByProps({ "aria-label": "Number 13" })).toBeTruthy();
    expect(root.root.findByProps({ "data-edu-renderer": "rive" })).toBeTruthy();
    expect(mocks.teacherHandle).toHaveBeenCalledWith({ type: "lesson_started", context: "math" });
    expect(mocks.teacherHandle).toHaveBeenCalledTimes(1);

    await click("Listen");
    expect(mocks.playClip).toHaveBeenCalledWith("math-number-13");
    expect(mocks.teacherHandle).toHaveBeenCalledTimes(1);
  });

  it("preserves spoken recognition, persistence, and sequential progression", async () => {
    mocks.transcribe.mockResolvedValue({ transcript: "zero", errorCategory: null });
    await mountMath("number-0-recognize");
    await click("Your turn");
    expect(mocks.persist.mock.calls[0][0].attempt).toMatchObject({
      outcome: "independent_success",
      success: true,
      metadata: { activityId: "number-0-recognize" },
    });
    expect(mocks.teacherHandle).toHaveBeenCalledWith({
      type: "first_success",
      context: "math",
    });
    await act(async () => vi.advanceTimersByTime(1700));
    expect(mocks.complete).toHaveBeenCalledWith("number-0-recognize", "recognize");
    expect(root.root.findByProps({ "aria-label": "Number 1" })).toBeTruthy();
  });

  it("keeps invalid speech neutral and outside genuine Math retry events", async () => {
    mocks.record.mockResolvedValue(null);
    await mountMath("number-7-recognize");
    await click("Your turn");
    expect(mocks.persist.mock.calls[0][0].attempt).toMatchObject({
      outcome: "technical_failure",
      success: null,
    });
    expect(mocks.teacherHandle).toHaveBeenCalledWith({
      type: "technical_retry",
      context: "math",
    });
    expect(mocks.teacherHandle).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "first_error" }),
    );
    expect(root.root.findByProps({ "data-math-state": "recovery" })).toBeTruthy();
  });

  it("preserves counting choices, 6/9 confusion evidence, and two-attempt help", async () => {
    await mountMath("number-6-count-tap");
    expect(root.root.findByProps({ "aria-label": "6 shapes to count" })).toBeTruthy();
    await chooseNumber("9");
    expect(mocks.persist.mock.calls[0][0].attempt).toMatchObject({
      outcome: "incorrect",
      success: false,
      metadata: {
        activityId: "number-6-count-tap",
        confusedWithSkillId: "math.number.9",
      },
    });
    expect(mocks.teacherHandle).toHaveBeenCalledWith({
      type: "first_error",
      context: "math",
    });
    expect(root.root.findByProps({ "data-math-state": "retry" })).toBeTruthy();

    await chooseNumber("9");
    expect(mocks.persist.mock.calls.at(-1)![0].attempt).toMatchObject({
      outcome: "fallback_completed",
      success: false,
      attemptNumber: 2,
    });
    expect(mocks.teacherHandle).toHaveBeenCalledWith({
      type: "repeated_error",
      context: "math",
    });
    expect(mocks.playClip).toHaveBeenCalledWith("math-number-6");
    expect(root.root.findByProps({ "data-math-state": "help" })).toBeTruthy();
  });
});

describe("the learner's name reaches the teacher's spoken-text path", () => {
  const spokenTexts = () =>
    mocks.teacherHandle.mock.calls.map(([event]) => (event as { spokenText?: string }).spokenText);

  it("Reading: the greeting is handed to the teacher as the lesson-start spokenText", async () => {
    mocks.personal.greeting = "Welcome back, Ayaan. Let's continue with letters.";
    await mountReading();
    expect(mocks.teacherHandle).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "lesson_started",
        spokenText: "Welcome back, Ayaan. Let's continue with letters.",
      }),
    );
  });

  it("Writing: the greeting is handed to the teacher as spokenText", async () => {
    mocks.personal.greeting = "Hi Ayaan! I'm Edu. Let's learn together.";
    const c = writingCandidates(getWritingItems()).find((x) => x.activityId === "letter-a")!;
    mocks.restored = { candidate: c, fallback: c, completedIds: [] };
    await act(async () => {
      root = create(<WritingPage />);
    });
    expect(mocks.teacherHandle).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "lesson_started",
        context: "writing",
        spokenText: "Hi Ayaan! I'm Edu. Let's learn together.",
      }),
    );
  });

  it("Math: the greeting is handed to the teacher as spokenText", async () => {
    mocks.personal.greeting = "Hi Ayaan. I'm Edu. Let's get to work.";
    const candidate = mathCandidates(getMathItems()).find(
      (entry) => entry.activityId === "number-13-recognize",
    )!;
    mocks.restored = { candidate, fallback: candidate, completedIds: [] };
    await act(async () => {
      root = create(<MathPage />);
    });
    expect(mocks.teacherHandle).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "lesson_started",
        context: "math",
        spokenText: "Hi Ayaan. I'm Edu. Let's get to work.",
      }),
    );
  });

  it("Writing: the milestone is spoken by name on completion, and only there", async () => {
    mocks.personal.milestone = "Nice work, Ayaan. You're getting stronger at this.";
    const writingItems = getWritingItems().filter(
      (item) => item.supportLevel === "trace" && item.kind !== "word",
    );
    const finalItem = writingItems.at(-1)!;
    const c = writingCandidates(getWritingItems()).find((x) => x.activityId === finalItem.id)!;
    mocks.restored = {
      candidate: c,
      fallback: c,
      completedIds: writingItems.slice(0, -1).map((item) => item.id),
    };
    await act(async () => {
      root = create(<WritingPage />);
    });
    await act(async () => {
      await root.root.findByProps({ "data-canvas": true }).props.onAttempt({
        passed: true,
        containmentScore: 94,
        coverageScore: 95,
        strokeCount: 3,
        startedAt: "2026-09-01T00:00:00Z",
        completedAt: "2026-09-01T00:00:04Z",
        responseTimeMs: 4000,
      });
    });
    expect(mocks.teacherHandle).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "lesson_completed",
        spokenText: "Nice work, Ayaan. You're getting stronger at this.",
      }),
    );
  });

  it("falls back to the existing generic dialogue when there is no usable name", async () => {
    // greet() returned null: nothing personal is passed, so the recorded line plays.
    mocks.personal.greeting = null;
    await mountReading();
    const start = mocks.teacherHandle.mock.calls.find(([e]) => e.type === "lesson_started")!;
    expect(start[0].spokenText).toBeUndefined();
  });

  it("never puts a name into routine feedback events", async () => {
    mocks.personal = {
      greeting: "Welcome back, Ayaan.",
      milestone: "Nice work, Ayaan.",
    };
    await mountReading();
    const routine = mocks.teacherHandle.mock.calls
      .map(([e]) => e as { type: string; spokenText?: string })
      .filter((e) => e.type !== "lesson_started" && e.type !== "lesson_completed");
    for (const event of routine) expect(event.spokenText).toBeUndefined();
    expect(spokenTexts().filter(Boolean)).toHaveLength(1);
  });
});

describe("speech evidence and restoration contracts", () => {
  it("silence is rejected before STT", () => {
    expect(hasAudibleSignal(new Float32Array(1024))).toBe(false);
    expect(hasAudibleSignal(new Float32Array(1024).fill(0.001))).toBe(false);
    expect(hasAudibleSignal(new Float32Array(1024).fill(0.004))).toBe(true);
  });
  it("a muted or unhealthy microphone remains neutral", () => {
    expect(
      classifyRecordingSignal({
        hasData: true,
        trackHealthy: false,
        analysisAvailable: true,
        audibleFrames: 4,
      }),
    ).toBe("muted");
    expect(
      classifyRecordingSignal({
        hasData: true,
        trackHealthy: true,
        analysisAvailable: true,
        audibleFrames: 0,
      }),
    ).toBe("silent");
  });
  it("valid, close-valid, and genuinely wrong transcripts retain existing matching rules", () => {
    const letterR = getReadingItems().find((item) => item.id === "letter-r")!;
    const wordCat = getReadingItems().find((item) => item.id === "word-cat")!;
    expect(evaluateSpeech(letterR, "Are.")).toMatchObject({ kind: "success", match: "match" });
    expect(evaluateSpeech(wordCat, "bat")).toMatchObject({ kind: "success", match: "close" });
    expect(evaluateSpeech(letterR, "zebra")).toMatchObject({
      kind: "incorrect",
      match: "no_match",
    });
  });
  it.each([null, undefined, "", "..."])(
    "invalid speech %s is neutral even if a caller claims match",
    (transcript) => {
      const a = createReadingAttempt({
        skillId: "reading.letter.uppercase.A",
        expectedText: "A",
        transcript: transcript as any,
        matchType: "match",
        attemptNumber: 1,
        startedAt: "2026-09-01T00:00:00Z",
        completedAt: "2026-09-01T00:00:04Z",
        responseTimeMs: 4000,
      });
      expect(a).toMatchObject({ success: null, outcome: "technical_failure" });
      expect(updateMastery(null, finalizeLearningAttempt(a, "owner", "id"))).toMatchObject({
        masteryScore: 40,
        evidenceCount: 0,
      });
      expect(evaluateSpeech(getReadingItems()[0], transcript).kind).toBe("technical_failure");
    },
  );
  it.each(["reading", "writing"] as const)(
    "%s restores sequential frontier after cache-free reload",
    (domain) => {
      const c =
        domain === "reading"
          ? readingCandidates(getReadingItems())
          : writingCandidates(getWritingItems().filter((i) => i.supportLevel === "trace"));
      const completed = ["letter-r"];
      expect(restoreSequentialCandidate(c, completed, [])?.activityId).toBe("letter-s");
      expect(
        restoreSequentialCandidate(c, JSON.parse(JSON.stringify(completed)), [])?.activityId,
      ).toBe("letter-s");
    },
  );
});
