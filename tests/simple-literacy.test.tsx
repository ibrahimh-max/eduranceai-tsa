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
import { shownControls, type ActionContext } from "../src/modules/learnerScene/actionTable";
import type { LearnerPhase } from "../src/modules/learnerScene/types";
import { mathControlsFor, type MathActionContext } from "../src/modules/math/actionTable";
import {
  LISTEN_ISSUE_COPY,
  PRACTICE_COPY,
  WRONG_ANSWER_COPY,
  practiceChoices,
} from "../src/modules/voiceTutor/listenIssue";
import type { MathPresentationState } from "../src/modules/math/presentation";
import { LADDER_COPY } from "../src/modules/lessonFlow";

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
  micSupported: true,
  lastCapture: null as any,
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
  useMicRecorder: () => ({
    supported: mocks.micSupported,
    recording: false,
    record: mocks.record,
    lastCapture: () => mocks.lastCapture,
  }),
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
  mocks.playClip.mockReset();
  mocks.playClip.mockResolvedValue(undefined);
  mocks.micSupported = true;
  mocks.lastCapture = null;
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

/** Tap practice (M5): open it, tap the right answer, let it move on. */
const practise = async (answer: string) => {
  await click("Practice by tapping");
  await click(answer);
  await act(async () => vi.advanceTimersByTime(1600));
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
      // Tap practice only appears after a *repeated* problem (never on the
      // first one), and it is recorded as practice (unmeasured), not a pass.
      await click("Try again");
      await practise("R");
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
  it("tap practice advances explicitly and remains unmeasured", async () => {
    mocks.record.mockResolvedValue(null);
    await mountReading();
    await click("Listen");
    await click("Your turn");
    await click("Try again");
    await practise("R");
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
  it("genuine errors climb the try ladder and never move on by themselves; technical failures do not consume tries", async () => {
    // G2 (launch fixes): a hint, then Edu demonstrates, then "we'll come back
    // to it later". It used to move on by itself after the second error.
    mocks.record.mockResolvedValueOnce(null);
    await mountReading();
    await click("Listen");
    await click("Your turn"); // a recording problem: no try used
    mocks.transcribe.mockResolvedValue({ transcript: "wrong" });
    await click("Try again"); // wrong 1: the hint
    expect(mocks.teacherHandle).toHaveBeenLastCalledWith(expect.objectContaining({ type: "first_error" }));
    expect(JSON.stringify(root.toJSON())).toContain("Good try! Listen, then say it again.");
    await click("Try again"); // wrong 2: Edu demonstrates, then the child repeats
    expect(mocks.teacherHandle).toHaveBeenCalledWith(expect.objectContaining({ type: "repeated_error" }));
    expect(mocks.playClip).toHaveBeenLastCalledWith("letter-r");
    expect(JSON.stringify(root.toJSON())).toContain(LADDER_COPY.repeat("R").replace(/"/g, '\\"'));
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(mocks.complete).not.toHaveBeenCalled();
    await click("Try again"); // wrong 3: we'll come back to it later
    expect(mocks.persist.mock.calls.at(-1)![0].attempt.attemptNumber).toBe(3);
    expect(mocks.teacherHandle).toHaveBeenLastCalledWith(expect.objectContaining({ type: "come_back_later" }));
    expect(JSON.stringify(root.toJSON())).toContain(LADDER_COPY.later.replace(/'/g, "'"));
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(mocks.complete).not.toHaveBeenCalled(); // still never by itself
    await click("Skip for now");
    expect(mocks.complete).not.toHaveBeenCalled(); // skipped, never marked learned
    expect(root.root.findByProps({ "data-skill-id": "reading.letter.uppercase.S" })).toBeTruthy();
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
  // G2: the second wrong try is Edu's demonstration, after which the child
  // repeats it (the "say it together" auto-advance is gone).
  const reachRemediation = async () => {
    wrong();
    await mountReading();
    await click("Listen");
    await click("Your turn");
    await click("Try again");
    return "Listen again";
  };

  it.each([
    ["intro", reachIntro],
    ["ready", reachReady],
    ["incorrect", reachIncorrect],
    ["after the demonstration", reachRemediation],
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

  it("poor traces climb the try ladder and never move on by themselves, while invalid measurements stay neutral", async () => {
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
    // G2: poor trace 1 is a hint (no auto demonstration); 2 is Edu's
    // demonstration; 3 is "come back to it later". Nothing moves on by itself.
    expect(root.root.findByProps({ "data-writing-state": "retry" })).toBeTruthy();
    expect(mocks.teacherHandle).toHaveBeenCalledWith({
      type: "first_error",
      context: "writing",
    });
    expect(mocks.showTrace).toHaveBeenCalledTimes(0);
    expect(root.root.findAll((n) => n.props["aria-label"] === "Next")).toHaveLength(0);
    await act(async () => {
      await root.root.findByProps({ "data-canvas": true }).props.onAttempt(result);
    });
    expect(root.root.findByProps({ "data-writing-state": "help" })).toBeTruthy();
    expect(mocks.teacherHandle).toHaveBeenCalledWith({
      type: "repeated_error",
      context: "writing",
    });
    expect(mocks.showTrace).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTime(500));
    expect(root.root.findByProps({ "data-writing-state": "ready_to_trace" })).toBeTruthy();
    await act(async () => {
      await root.root.findByProps({ "data-canvas": true }).props.onAttempt(result);
    });
    expect(root.root.findByProps({ "data-writing-state": "later" })).toBeTruthy();
    expect(mocks.persist.mock.calls.at(-1)![0].attempt).toMatchObject({ attemptNumber: 3 });
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(mocks.complete).not.toHaveBeenCalled();
    await click("Skip for now");
    expect(mocks.complete).not.toHaveBeenCalled(); // skipped, never marked learned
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

  it("preserves counting choices, 6/9 confusion evidence, and the three-step try ladder", async () => {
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

    // G2: the second miss is Edu's demonstration (then the child tries again);
    // the third is "come back to it later". Neither moves on by itself.
    await chooseNumber("9");
    expect(mocks.persist.mock.calls.at(-1)![0].attempt).toMatchObject({
      outcome: "incorrect",
      success: false,
      attemptNumber: 2,
    });
    expect(mocks.teacherHandle).toHaveBeenCalledWith({
      type: "repeated_error",
      context: "math",
    });
    expect(mocks.playClip).toHaveBeenCalledWith("math-number-6");
    expect(root.root.findByProps({ "data-math-state": "retry" })).toBeTruthy();
    await chooseNumber("9");
    expect(mocks.persist.mock.calls.at(-1)![0].attempt).toMatchObject({
      outcome: "fallback_completed",
      success: false,
      attemptNumber: 3,
    });
    expect(root.root.findByProps({ "data-math-state": "later" })).toBeTruthy();
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(mocks.complete).not.toHaveBeenCalled();
    expect(root.root.findByProps({ "aria-label": "Skip for now" })).toBeTruthy();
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

// ---------------------------------------------------------------------------
// Action tables (learnerScene/actionTable, math/actionTable): the buttons a
// state draws and the handlers behind them read the same table. These tests
// reach each state through the real UI, check the drawn controls ARE the
// table's, and click every one -- an enabled control must act, an inert one
// must not.
// ---------------------------------------------------------------------------

const actionButtons = () =>
  root.root
    .findByProps({ className: "ls-actions" })
    .findAllByType("button")
    .map((b) => ({
      label: b.props["aria-label"] as string,
      inert: Boolean(b.props["aria-disabled"]) || b.props.onClick === undefined,
      click: () => b.props.onClick?.(),
    }));

const pending = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

const effects = () => ({
  played: mocks.playClip.mock.calls.length,
  recorded: mocks.record.mock.calls.length,
  persisted: mocks.persist.mock.calls.length,
  completed: mocks.complete.mock.calls.length,
});

describe("Reading action table, driven through the real UI", () => {
  const ctxFor = (over: Partial<ActionContext> = {}): ActionContext => ({
    micSupported: true,
    offerPractice: false,
    micBusy: false,
    ...over,
  });
  const LETTER_POOL = getReadingItems()
    .filter((i) => i.id.startsWith("letter-"))
    .map((i) => i.label);
  const wrong = () => mocks.transcribe.mockResolvedValue({ transcript: "wrong" });
  const right = (t = "R") => mocks.transcribe.mockResolvedValue({ transcript: t });

  interface Scenario {
    phase: LearnerPhase;
    name: string;
    ctx: ActionContext;
    reach: () => Promise<void>;
  }
  const scenarios: Scenario[] = [
    { phase: "intro", name: "intro", ctx: ctxFor(), reach: async () => mountReading() },
    {
      phase: "listen",
      name: "prompt playing",
      ctx: ctxFor(),
      reach: async () => {
        mocks.playClip.mockReturnValue(pending<void>().promise);
        await mountReading();
        await act(async () => {
          void root.root.findByProps({ "aria-label": "Listen" }).props.onClick();
        });
      },
    },
    {
      phase: "ready",
      name: "ready",
      ctx: ctxFor(),
      reach: async () => {
        await mountReading();
        await click("Listen");
      },
    },
    {
      phase: "listening",
      name: "listening",
      ctx: ctxFor({ micBusy: true }),
      reach: async () => {
        mocks.record.mockReturnValue(pending<null>().promise);
        await mountReading();
        await click("Listen");
        await act(async () => {
          void root.root.findByProps({ "aria-label": "Your turn" }).props.onClick();
        });
      },
    },
    {
      phase: "processing",
      name: "processing",
      ctx: ctxFor({ micBusy: true }),
      reach: async () => {
        mocks.transcribe.mockReturnValue(pending<never>().promise);
        await mountReading();
        await click("Listen");
        await act(async () => {
          void root.root.findByProps({ "aria-label": "Your turn" }).props.onClick();
        });
      },
    },
    {
      phase: "correct",
      name: "correct",
      ctx: ctxFor(),
      reach: async () => {
        right();
        await mountReading();
        await click("Listen");
        await click("Your turn");
      },
    },
    {
      phase: "incorrect",
      name: "one wrong answer",
      ctx: ctxFor(),
      reach: async () => {
        wrong();
        await mountReading();
        await click("Listen");
        await click("Your turn");
      },
    },
    {
      phase: "technical-failure",
      name: "first technical failure",
      ctx: ctxFor(),
      reach: async () => {
        mocks.record.mockResolvedValue(null);
        await mountReading();
        await click("Listen");
        await click("Your turn");
      },
    },
    {
      phase: "technical-failure",
      name: "repeated technical failure (manual fallback offered)",
      ctx: ctxFor({ offerPractice: true }),
      reach: async () => {
        mocks.record.mockResolvedValue(null);
        await mountReading();
        await click("Listen");
        await click("Your turn");
        await click("Try again");
      },
    },
    // G2: two wrong tries no longer "say it together" and move on: Edu
    // demonstrates, the child repeats; a third is "come back to it later".
    {
      phase: "incorrect",
      name: "after Edu's demonstration (second wrong try)",
      ctx: ctxFor(),
      reach: async () => {
        wrong();
        await mountReading();
        await click("Listen");
        await click("Your turn");
        await click("Try again");
      },
    },
    {
      phase: "later",
      name: "we'll come back to it later (third wrong try)",
      ctx: ctxFor(),
      reach: async () => {
        wrong();
        await mountReading();
        await click("Listen");
        await click("Your turn");
        await click("Try again");
        await click("Try again");
      },
    },
    {
      phase: "complete",
      name: "lesson complete",
      ctx: ctxFor({ continueLabel: "Keep reading" }),
      reach: async () => {
        mocks.transcribe
          .mockResolvedValueOnce({ transcript: "R" })
          .mockResolvedValueOnce({ transcript: "S" })
          .mockResolvedValueOnce({ transcript: "T" })
          .mockResolvedValueOnce({ transcript: "U" });
        await mountReading();
        for (let i = 0; i < 4; i++) {
          await click("Listen");
          await click("Your turn");
          await act(async () => vi.advanceTimersByTime(1700));
        }
      },
    },
    {
      phase: "ready",
      name: "ready, no microphone",
      ctx: ctxFor({ micSupported: false, offerPractice: true }),
      reach: async () => {
        mocks.micSupported = false;
        await mountReading();
        await click("Listen");
      },
    },
    {
      phase: "practice",
      name: "tap practice",
      ctx: ctxFor({ offerPractice: true, practiceChoices: practiceChoices("R", LETTER_POOL) }),
      reach: async () => {
        mocks.record.mockResolvedValue(null);
        await mountReading();
        await click("Listen");
        await click("Your turn");
        await click("Try again");
        await click("Practice by tapping");
      },
    },
  ];

  /** A "choice" control is one button per choice on screen. */
  const buttonsFor = (controls: ReturnType<typeof shownControls>) =>
    controls.flatMap((c) =>
      c.id === "choice"
        ? (c.choices ?? []).map((choice) => ({ ...c, label: choice, choice }))
        : [{ ...c, choice: undefined as string | undefined }],
    );

  for (const scenario of scenarios) {
    const expected = buttonsFor(shownControls(scenario.phase, scenario.ctx));

    it(`${scenario.name}: draws exactly the table's controls`, async () => {
      await scenario.reach();
      expect(actionButtons().map((b) => b.label)).toEqual(expected.map((c) => c.label));
      expect(actionButtons().map((b) => b.inert)).toEqual(expected.map((c) => !c.enabled));
    });

    for (const [index, control] of expected.entries()) {
      it(`${scenario.name}: clicking "${control.label}" ${
        control.enabled ? `acts (${control.handler})` : "does nothing (inert)"
      }`, async () => {
        await scenario.reach();
        const before = effects();
        await act(async () => {
          await actionButtons()[index].click();
        });
        const after = effects();
        if (!control.enabled) {
          expect(after).toEqual(before);
          return;
        }
        switch (control.handler) {
          case "onListen":
            expect(after.played).toBe(before.played + 1);
            break;
          case "onAttempt":
            expect(after.recorded).toBe(before.recorded + 1);
            break;
          case "onPractice":
            // Opens tap practice: the answer choices appear; nothing is recorded yet.
            expect(after.persisted).toBe(before.persisted);
            expect(actionButtons().some((b) => b.label === "R")).toBe(true);
            break;
          case "onChoose":
            if (control.choice === "R") {
              // Right answer: recorded as practice (unmeasured), then moves on.
              expect(after.persisted).toBe(before.persisted + 1);
              expect(mocks.persist.mock.calls.at(-1)![0].attempt).toMatchObject({
                outcome: "unmeasured",
                success: null,
              });
              await act(async () => vi.advanceTimersByTime(1600));
              expect(mocks.complete).toHaveBeenCalledWith("letter-r", "letter");
            } else {
              expect(after).toEqual(before);
              expect(JSON.stringify(root.toJSON())).toContain(PRACTICE_COPY.wrongChoice);
            }
            break;
          case "onSkip":
            // Skip for now: the next item comes up; this one is not learned.
            expect(after.completed).toBe(before.completed);
            expect(root.root.findByProps({ "data-skill-id": "reading.letter.uppercase.S" })).toBeTruthy();
            break;
          case "onContinue":
            // Continue moves on: either the item is completed, or the lesson
            // summary is dismissed and its button goes away.
            expect(
              after.completed > before.completed ||
                !actionButtons().some((b) => b.label === control.label),
            ).toBe(true);
            break;
        }
      });
    }
  }

  it("bug fix: 'Try again' after a technical failure never shows a live Continue", async () => {
    // Before M5 the retry recorded while the screen still read "remediation",
    // drawing [Continue, Hear it again]; Continue advanced the item unscored.
    mocks.record.mockResolvedValueOnce(null);
    await mountReading();
    await click("Listen");
    await click("Your turn");
    mocks.record.mockReturnValue(pending<null>().promise);
    await act(async () => {
      void root.root.findByProps({ "aria-label": "Try again" }).props.onClick();
    });
    expect(actionButtons().map((b) => b.label)).toEqual(["Listening"]);
    expect(actionButtons()[0].inert).toBe(true);
    const before = effects();
    await act(async () => vi.advanceTimersByTime(5000));
    expect(mocks.complete).not.toHaveBeenCalled();
    expect(effects().played).toBe(before.played);
  });

  it("the table never allows Continue while the mic is in use", () => {
    // G2: Continue exists only after a success or at the lesson summary; Edu's
    // demonstration ("remediation") never has one.
    expect(shownControls("remediation", ctxFor()).some((c) => c.id === "continue")).toBe(false);
    for (const phase of ["correct", "complete"] as const) {
      const busy = shownControls(phase, ctxFor({ micBusy: true }));
      expect(busy.find((c) => c.id === "continue")?.enabled).toBe(false);
      expect(shownControls(phase, ctxFor()).find((c) => c.id === "continue")?.enabled).toBe(true);
    }
  });
});

// G2 (launch fixes): the second wrong try is Edu's demonstration, which never
// moves on by itself (the old "say it together" auto-advance and its replay
// hold are gone). These keep that screen's guarantees: nothing advances, a slow
// save changes nothing, and Continue after a success advances exactly once.
describe("Reading demonstration never moves on; Continue advances once", () => {
  const screen = () => JSON.stringify(root.toJSON());

  it("during and after Edu's demonstration nothing moves on, and the mic comes back", async () => {
    mocks.transcribe.mockResolvedValue({ transcript: "wrong" });
    await mountReading();
    await click("Listen");
    await click("Your turn");
    const line = pending<null>();
    mocks.teacherHandle.mockReturnValueOnce(line.promise); // "Listen to me first."
    await act(async () => {
      void root.root.findByProps({ "aria-label": "Try again" }).props.onClick();
    });
    // Edu is demonstrating: no Continue, no Next, no live microphone.
    expect(actionButtons().map((b) => b.label)).not.toContain("Continue");
    await act(async () => vi.advanceTimersByTime(3000));
    expect(mocks.complete).not.toHaveBeenCalled();
    await act(async () => {
      line.resolve(null);
    });
    expect(mocks.playClip).toHaveBeenLastCalledWith("letter-r");
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(mocks.complete).not.toHaveBeenCalled();
    expect(screen()).toContain("Now you say it");
    expect(actionButtons().find((b) => b.label === "Try again")?.inert).toBe(false);
  });

  it("a slow save on the second miss still shows the demonstration and never advances", async () => {
    const saved = pending<{ selection: unknown }>();
    mocks.transcribe.mockResolvedValue({ transcript: "wrong" });
    await mountReading();
    await click("Listen");
    await click("Your turn");
    mocks.persist.mockReturnValueOnce(saved.promise);
    await click("Try again");
    await act(async () => vi.advanceTimersByTime(5000));
    expect(screen()).toContain("Now you say it");
    await act(async () => {
      saved.resolve({ selection: { candidate: { activityId: "letter-a", kind: "practice" } } });
    });
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(mocks.complete).not.toHaveBeenCalled();
  });

  it("Continue pressed before the celebration's wait is armed advances exactly once", async () => {
    const saved = pending<{ selection: unknown }>();
    mocks.transcribe.mockResolvedValue({ transcript: "R" });
    mocks.persist.mockReturnValueOnce(saved.promise);
    await mountReading();
    await click("Listen");
    await act(async () => {
      void root.root.findByProps({ "aria-label": "Your turn" }).props.onClick();
    });
    await click("Continue");
    expect(mocks.complete).toHaveBeenCalledTimes(1);
    await act(async () => {
      saved.resolve({ selection: { candidate: { activityId: "letter-a", kind: "practice" } } });
    });
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(mocks.complete).toHaveBeenCalledTimes(1); // used to fire again and skip S
    expect(root.root.findByProps({ "data-skill-id": "reading.letter.uppercase.S" })).toBeTruthy();
  });
});

describe("Math action table, driven through the real UI", () => {
  const mathButtons = () => {
    const group = root.root.findByProps({ "aria-label": "Number controls" });
    return group.findAllByType("button").map((b) => ({
      label: b.props["aria-label"] as string,
      inert: Boolean(b.props.disabled),
      click: () => b.props.onClick?.(),
    }));
  };
  const mountSpeech = async (id = "number-13-recognize") => {
    const candidate = mathCandidates(getMathItems()).find((c) => c.activityId === id)!;
    mocks.restored = { candidate, fallback: candidate, completedIds: [] };
    await act(async () => {
      root = create(<MathPage />);
    });
  };
  const ctx = (over: Partial<MathActionContext> = {}): MathActionContext => ({
    busy: false,
    recording: false,
    voiceSupported: true,
    responseMode: "speak",
    ...over,
  });

  interface MathScenario {
    state: MathPresentationState;
    ctx: MathActionContext;
    reach: () => Promise<void>;
  }
  const scenarios: MathScenario[] = [
    { state: "intro", ctx: ctx(), reach: async () => mountSpeech() },
    {
      state: "instruction",
      ctx: ctx({ busy: true }),
      reach: async () => {
        mocks.playClip.mockReturnValue(pending<void>().promise);
        await mountSpeech();
        await act(async () => {
          void root.root.findByProps({ "aria-label": "Listen" }).props.onClick();
        });
      },
    },
    {
      state: "evaluating",
      ctx: ctx({ busy: true }),
      reach: async () => {
        mocks.transcribe.mockReturnValue(pending<never>().promise);
        await mountSpeech();
        await act(async () => {
          void root.root.findByProps({ "aria-label": "Your turn" }).props.onClick();
        });
      },
    },
    {
      state: "success",
      ctx: ctx({ busy: true }),
      reach: async () => {
        mocks.transcribe.mockResolvedValue({ transcript: "thirteen" });
        await mountSpeech();
        await click("Your turn");
      },
    },
    {
      state: "retry",
      ctx: ctx(),
      reach: async () => {
        mocks.transcribe.mockResolvedValue({ transcript: "wrong" });
        await mountSpeech();
        await click("Your turn");
      },
    },
    // G2: "help" is Edu demonstrating (second wrong try); it never moves on
    // and nothing is live until it ends. "later" is the third wrong try.
    {
      state: "help",
      ctx: ctx({ busy: true }),
      reach: async () => {
        mocks.transcribe.mockResolvedValue({ transcript: "wrong" });
        await mountSpeech();
        await click("Your turn");
        mocks.teacherHandle.mockReturnValueOnce(pending<null>().promise);
        await click("Your turn");
      },
    },
    {
      state: "later",
      ctx: ctx(),
      reach: async () => {
        mocks.transcribe.mockResolvedValue({ transcript: "wrong" });
        await mountSpeech();
        await click("Your turn");
        await click("Your turn");
        await click("Your turn");
      },
    },
    {
      state: "recovery",
      ctx: ctx(),
      reach: async () => {
        mocks.record.mockResolvedValue(null);
        await mountSpeech();
        await click("Your turn");
      },
    },
    {
      state: "intro",
      ctx: ctx({ voiceSupported: false }),
      reach: async () => {
        mocks.micSupported = false;
        await mountSpeech();
      },
    },
  ];

  for (const scenario of scenarios) {
    const expected = mathControlsFor(scenario.state, scenario.ctx);
    const title = `${scenario.state}${scenario.ctx.voiceSupported ? "" : " (no mic)"}`;

    it(`${title}: draws exactly the table's controls`, async () => {
      await scenario.reach();
      expect(root.root.findByProps({ "data-math-state": scenario.state })).toBeTruthy();
      expect(mathButtons().map((b) => b.label)).toEqual(expected.map((c) => c.label));
      expect(mathButtons().map((b) => b.inert)).toEqual(expected.map((c) => !c.enabled));
    });

    for (const [index, control] of expected.entries()) {
      it(`${title}: clicking "${control.label}" ${
        control.enabled ? `acts (${control.handler})` : "does nothing (inert)"
      }`, async () => {
        await scenario.reach();
        const before = effects();
        await act(async () => {
          await mathButtons()[index].click();
        });
        const after = effects();
        if (!control.enabled) {
          expect(after).toEqual(before);
          return;
        }
        switch (control.handler) {
          case "onListen":
            expect(after.played).toBe(before.played + 1);
            break;
          case "onYourTurn":
            expect(after.recorded).toBe(before.recorded + 1);
            break;
          case "onPractice":
            // Opens tap practice (state "practice"); nothing recorded yet.
            expect(after.persisted).toBe(before.persisted);
            expect(root.root.findByProps({ "data-math-state": "practice" })).toBeTruthy();
            break;
          case "onNext":
            // G2: Next exists only after a success; it moves on at once
            // without recording anything else (it used to record an
            // "unmeasured" skip from any idle state).
            expect(after.completed).toBe(before.completed + 1);
            expect(after.persisted).toBe(before.persisted);
            break;
          case "onSkip":
            // Skip for now: the next item comes up; this one is not learned.
            expect(after.completed).toBe(before.completed);
            expect(root.root.findByProps({ "data-math-state": "question" })).toBeTruthy();
            break;
        }
      });
    }
  }

  it("tap items: every choice is live when idle and inert while busy", async () => {
    const candidate = mathCandidates(getMathItems()).find(
      (c) => c.activityId === "number-6-count-tap",
    )!;
    mocks.restored = { candidate, fallback: candidate, completedIds: [] };
    await act(async () => {
      root = create(<MathPage />);
    });
    const choices = root.root
      .findByProps({ "aria-label": "Number choices" })
      .findAllByType("button");
    expect(choices.length).toBeGreaterThan(1);
    expect(choices.every((c) => !c.props.disabled)).toBe(true);
    expect(mathControlsFor("question", ctx({ responseMode: "tap" }))[0].enabled).toBe(true);
    expect(mathControlsFor("evaluating", ctx({ responseMode: "tap", busy: true }))[0].enabled).toBe(
      false,
    );
  });
});

describe("Math replay works in every state that offers it", () => {
  const speechItem = async (id = "number-13-recognize") => {
    const candidate = mathCandidates(getMathItems()).find((c) => c.activityId === id)!;
    mocks.restored = { candidate, fallback: candidate, completedIds: [] };
    await act(async () => {
      root = create(<MathPage />);
    });
  };
  const reaches: Array<[string, () => Promise<void>]> = [
    ["intro", async () => speechItem()],
    [
      "retry",
      async () => {
        mocks.transcribe.mockResolvedValue({ transcript: "wrong" });
        await speechItem();
        await click("Your turn");
      },
    ],
    [
      "after Edu's demonstration (two misses)",
      async () => {
        mocks.transcribe.mockResolvedValue({ transcript: "wrong" });
        await speechItem();
        await click("Your turn");
        await click("Your turn");
      },
    ],
    [
      "recovery",
      async () => {
        mocks.record.mockResolvedValue(null);
        await speechItem();
        await click("Your turn");
      },
    ],
  ];

  it.each(reaches)("%s: clicking Listen plays the number again", async (_name, reach) => {
    await reach();
    const before = mocks.playClip.mock.calls.length;
    await click("Listen");
    expect(mocks.playClip.mock.calls.length).toBe(before + 1);
    expect(mocks.playClip).toHaveBeenLastCalledWith("math-number-13");
  });

  it("help (Edu demonstrating): replay is inert, nothing moves on, and Listen works again after it", async () => {
    // G2: the reveal no longer moves on by itself (it used to, 0.6 s after
    // its audio); after the demonstration the child says the number.
    mocks.transcribe.mockResolvedValue({ transcript: "wrong" });
    await speechItem();
    await click("Your turn");
    const line = pending<null>();
    mocks.teacherHandle.mockReturnValueOnce(line.promise);
    await click("Your turn");
    expect(root.root.findByProps({ "data-math-state": "help" })).toBeTruthy();
    const before = mocks.playClip.mock.calls.length;
    await click("Listen");
    expect(mocks.playClip.mock.calls.length).toBe(before);
    await act(async () => {
      line.resolve(null);
    });
    expect(mocks.playClip).toHaveBeenLastCalledWith("math-number-13");
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(mocks.complete).not.toHaveBeenCalled();
    expect(root.root.findByProps({ "data-math-state": "retry" })).toBeTruthy();
    const after = mocks.playClip.mock.calls.length;
    await click("Listen");
    expect(mocks.playClip.mock.calls.length).toBe(after + 1);
  });

  it("replay is inert while the answer is being checked", async () => {
    mocks.transcribe.mockReturnValue(pending<never>().promise);
    await speechItem();
    await act(async () => {
      void root.root.findByProps({ "aria-label": "Your turn" }).props.onClick();
    });
    const before = mocks.playClip.mock.calls.length;
    await click("Listen");
    expect(mocks.playClip.mock.calls.length).toBe(before);
  });
});

describe("M1: an invented filler on a weak recording is 'not heard', never wrong", () => {
  const filler = (transcript = "Thank you.") =>
    mocks.transcribe.mockResolvedValue({
      transcript,
      errorCategory: null,
      diagnostics: {
        providerStatus: 200,
        providerLatencyMs: 300,
        audioBytes: 9000,
        mimeReceived: "audio/webm",
        extensionSent: "webm",
        providerError: null,
        noSpeechProb: 0.72,
        avgLogprob: -1.31,
        segmentCount: 1,
      },
    });

  it("Reading: shows 'try again', records a neutral not_heard attempt, uses no try", async () => {
    filler();
    await mountReading();
    await click("Listen");
    await click("Your turn");
    const attempt = mocks.persist.mock.calls[0][0].attempt;
    expect(attempt).toMatchObject({
      outcome: "technical_failure",
      success: null,
      metadata: { technicalFailureReason: "not_heard", transcript: "Thank you." },
    });
    expect(JSON.stringify(root.toJSON())).toContain(LISTEN_ISSUE_COPY.not_heard.bubble);
    expect(actionButtons().map((b) => b.label)).toEqual(["Try again"]);
    const { reportVoiceAttempt, recordUnmatchedTranscript } =
      await import("../src/modules/reading/transcriptLog");
    expect(vi.mocked(reportVoiceAttempt).mock.calls.at(-1)![0]).toMatchObject({
      notHeard: { filler: "thank you" },
      matched: false,
    });
    // Not a mis-transcription of an answer, so not logged as one.
    expect(recordUnmatchedTranscript).not.toHaveBeenCalled();
    // A real answer next time is still a first try (not attempt 2).
    mocks.transcribe.mockResolvedValue({ transcript: "R", errorCategory: null });
    await click("Try again");
    expect(mocks.persist.mock.calls.at(-1)![0].attempt).toMatchObject({
      outcome: "independent_success",
      success: true,
    });
  });

  it("Reading: after two 'not heard' the gentle fallback is offered", async () => {
    filler("Okay.");
    await mountReading();
    await click("Listen");
    await click("Your turn");
    await click("Try again");
    expect(actionButtons().map((b) => b.label)).toEqual(["Try again", "Practice by tapping"]);
    expect(mocks.complete).not.toHaveBeenCalled();
    expect(mocks.persist.mock.calls.every(([c]) => c.attempt.outcome === "technical_failure")).toBe(
      true,
    );
  });

  it("Reading: a real wrong answer ('see' for B) is still wrong", async () => {
    const candidate = readingCandidates(getReadingItems()).find(
      (c) => c.activityId === "letter-b",
    )!;
    mocks.restored = { candidate, fallback: candidate, completedIds: [] };
    mocks.transcribe.mockResolvedValue({ transcript: "see", errorCategory: null });
    await mountReading();
    await click("Listen");
    await click("Your turn");
    expect(mocks.persist.mock.calls[0][0].attempt).toMatchObject({
      outcome: "incorrect",
      success: false,
    });
  });

  it("Math: 'Thank you.' on a weak recording is not heard", async () => {
    const candidate = mathCandidates(getMathItems()).find(
      (c) => c.activityId === "number-7-recognize",
    )!;
    mocks.restored = { candidate, fallback: candidate, completedIds: [] };
    filler();
    await act(async () => {
      root = create(<MathPage />);
    });
    await click("Your turn");
    expect(mocks.persist.mock.calls[0][0].attempt).toMatchObject({
      outcome: "technical_failure",
      success: null,
      metadata: { technicalFailureReason: "not_heard" },
    });
    expect(root.root.findByProps({ "data-math-state": "recovery" })).toBeTruthy();
    expect(mocks.teacherHandle).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "first_error" }),
    );
  });
});

describe("M2/S2: Whisper hint and model come from the active configuration", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("default (safe-default): no hint is sent, turbo model, Reading and Math", async () => {
    mocks.transcribe.mockResolvedValue({ transcript: "R", errorCategory: null });
    await mountReading();
    await click("Listen");
    await click("Your turn");
    expect(mocks.transcribe.mock.calls[0][0].data).toMatchObject({
      hint: undefined,
      model: "whisper-large-v3-turbo",
    });
    await act(async () => root.unmount());
    const candidate = mathCandidates(getMathItems()).find(
      (c) => c.activityId === "number-7-recognize",
    )!;
    mocks.restored = { candidate, fallback: candidate, completedIds: [] };
    mocks.transcribe.mockResolvedValue({ transcript: "seven", errorCategory: null });
    await act(async () => {
      root = create(<MathPage />);
    });
    await click("Your turn");
    expect(mocks.transcribe.mock.calls.at(-1)![0].data.hint).toBeUndefined();
  });

  it("hint-on (experiment): R then S each carry their own hint, never the previous item's", async () => {
    vi.stubEnv("VITE_STT_CONFIG", "hint-on");
    mocks.transcribe.mockResolvedValue({ transcript: "R", errorCategory: null });
    await mountReading();
    await click("Listen");
    await click("Your turn");
    await act(async () => vi.advanceTimersByTime(1700));
    mocks.transcribe.mockResolvedValue({ transcript: "S", errorCategory: null });
    await click("Listen");
    await click("Your turn");
    const hints = mocks.transcribe.mock.calls.map(([arg]) => arg.data.hint);
    expect(hints).toEqual(["A. B. C. The letter R.", "A. B. C. The letter S."]);
  });

  it("hint-on (experiment): the Math number item sends a number hint", async () => {
    vi.stubEnv("VITE_STT_CONFIG", "hint-on");
    const candidate = mathCandidates(getMathItems()).find(
      (c) => c.activityId === "number-7-recognize",
    )!;
    mocks.restored = { candidate, fallback: candidate, completedIds: [] };
    mocks.transcribe.mockResolvedValue({ transcript: "seven", errorCategory: null });
    await act(async () => {
      root = create(<MathPage />);
    });
    await click("Your turn");
    expect(mocks.transcribe.mock.calls[0][0].data.hint).toBe("1. 2. 3. The number 7.");
  });

  it("an echo of the hint is 'not heard', never a wrong answer (Reading)", async () => {
    vi.stubEnv("VITE_STT_CONFIG", "hint-on");
    mocks.transcribe.mockResolvedValue({
      transcript: "A. B. C. The letter R.",
      errorCategory: null,
      diagnostics: { noSpeechProb: 0, avgLogprob: -0.29 },
    });
    await mountReading();
    await click("Listen");
    await click("Your turn");
    expect(mocks.persist.mock.calls[0][0].attempt).toMatchObject({
      outcome: "technical_failure",
      success: null,
      metadata: { technicalFailureReason: "not_heard" },
    });
    const { reportVoiceAttempt } = await import("../src/modules/reading/transcriptLog");
    expect(vi.mocked(reportVoiceAttempt).mock.calls.at(-1)![0].notHeard).toMatchObject({
      reason: "hint_echo",
    });
  });
});

// ---------------------------------------------------------------------------
// M5: each problem has its own friendly screen and Edu line.
// ---------------------------------------------------------------------------
const lastTeacherEvent = () => mocks.teacherHandle.mock.calls.at(-1)![0];
const blocked = (failure: string) => ({
  stage: "permission",
  failure,
  detail: "NotAllowedError",
  secureContext: true,
  permissionState: "denied",
  bytes: 0,
});

describe("M5 Reading: a friendly screen for each problem", () => {
  it("microphone blocked: says so, asks for a grown-up, offers tap practice at once", async () => {
    mocks.record.mockResolvedValue(null);
    mocks.lastCapture = blocked("permission_denied");
    await mountReading();
    await click("Listen");
    await click("Your turn");
    const page = JSON.stringify(root.toJSON());
    expect(page).toContain(LISTEN_ISSUE_COPY.mic_blocked.bubble);
    expect(lastTeacherEvent()).toMatchObject({
      type: "technical_retry",
      spokenText: LISTEN_ISSUE_COPY.mic_blocked.spoken,
    });
    // No need to fail twice: speaking louder cannot fix a blocked microphone.
    expect(actionButtons().map((b) => b.label)).toEqual(["Try again", "Practice by tapping"]);
    expect(mocks.persist.mock.calls[0][0].attempt.outcome).toBe("technical_failure");
  });

  it("nothing heard: asks to say it louder, with the recorded Edu line", async () => {
    mocks.record.mockResolvedValue(null);
    mocks.lastCapture = { ...blocked("silence"), stage: "signal", detail: "silent" };
    await mountReading();
    await click("Listen");
    await click("Your turn");
    expect(JSON.stringify(root.toJSON())).toContain(LISTEN_ISSUE_COPY.not_heard.bubble);
    expect(lastTeacherEvent()).toMatchObject({ type: "technical_retry" });
    expect(lastTeacherEvent().spokenText).toBeUndefined();
    expect(actionButtons().map((b) => b.label)).toEqual(["Try again"]);
  });

  it("technical error: 'Oops' on our side, never the child's fault", async () => {
    mocks.transcribe.mockRejectedValue(new Error("STT failed"));
    await mountReading();
    await click("Listen");
    await click("Your turn");
    expect(JSON.stringify(root.toJSON())).toContain(LISTEN_ISSUE_COPY.technical.bubble);
    expect(lastTeacherEvent()).toMatchObject({
      type: "technical_retry",
      spokenText: LISTEN_ISSUE_COPY.technical.spoken,
    });
  });

  it("heard but wrong: encouraging, and a genuine (measured) wrong answer", async () => {
    mocks.transcribe.mockResolvedValue({ transcript: "wrong", errorCategory: null });
    await mountReading();
    await click("Listen");
    await click("Your turn");
    expect(JSON.stringify(root.toJSON())).toContain(WRONG_ANSWER_COPY);
    expect(mocks.persist.mock.calls[0][0].attempt).toMatchObject({ outcome: "incorrect" });
    expect(actionButtons().map((b) => b.label)).toEqual(["Try again", "Listen again"]);
  });

  it("no developer wording anywhere on the problem screens", async () => {
    mocks.record.mockResolvedValue(null);
    mocks.lastCapture = blocked("permission_denied");
    await mountReading();
    await click("Listen");
    await click("Your turn");
    const page = JSON.stringify(root.toJSON());
    for (const phrase of ["speech check", "I said it", "technical", "transcri", "error"]) {
      expect(page.toLowerCase()).not.toContain(phrase.toLowerCase());
    }
  });

  it("tap practice: a wrong tap stays, the right tap is practice (unmeasured) and moves on", async () => {
    mocks.record.mockResolvedValue(null);
    mocks.lastCapture = blocked("permission_denied");
    await mountReading();
    await click("Listen");
    await click("Your turn");
    await click("Practice by tapping");
    expect(JSON.stringify(root.toJSON())).toContain(PRACTICE_COPY.prompt);
    const choices = practiceChoices(
      "R",
      getReadingItems()
        .filter((i) => i.id.startsWith("letter-"))
        .map((i) => i.label),
    );
    expect(choices).toContain("R");
    expect(choices).toHaveLength(3);
    const wrongChoice = choices.find((c) => c !== "R")!;
    await click(wrongChoice);
    expect(JSON.stringify(root.toJSON())).toContain(PRACTICE_COPY.wrongChoice);
    expect(mocks.complete).not.toHaveBeenCalled();
    const persistedBefore = mocks.persist.mock.calls.length;
    await click("R");
    expect(JSON.stringify(root.toJSON())).toContain(PRACTICE_COPY.done);
    expect(mocks.persist.mock.calls).toHaveLength(persistedBefore + 1);
    expect(mocks.persist.mock.calls.at(-1)![0].attempt).toMatchObject({
      outcome: "unmeasured",
      success: null,
      metadata: { provider: "manual" },
    });
    // It never celebrates like a spoken pass.
    expect(JSON.stringify(root.toJSON())).not.toContain("Great job");
    await act(async () => vi.advanceTimersByTime(1600));
    expect(mocks.complete).toHaveBeenCalledWith("letter-r", "letter");
  });

  it("no microphone at all: tap practice is the way through", async () => {
    mocks.micSupported = false;
    await mountReading();
    await click("Listen");
    expect(actionButtons().map((b) => b.label)).toEqual(["Practice by tapping", "Hear it again"]);
    await practise("R");
    expect(mocks.persist.mock.calls.at(-1)![0].attempt.outcome).toBe("unmeasured");
    expect(mocks.complete).toHaveBeenCalledWith("letter-r", "letter");
  });
});

describe("M5 Math: the same friendly screens and tap practice", () => {
  const speech = async (id = "number-7-recognize") => {
    const candidate = mathCandidates(getMathItems()).find((c) => c.activityId === id)!;
    mocks.restored = { candidate, fallback: candidate, completedIds: [] };
    await act(async () => {
      root = create(<MathPage />);
    });
  };
  const mathLabels = () =>
    root.root
      .findByProps({ "aria-label": "Number controls" })
      .findAllByType("button")
      .map((b) => (b.props["aria-label"] as string) ?? String(b.props.children));

  it("microphone blocked: friendly line, Edu says so, tap practice offered at once", async () => {
    mocks.record.mockResolvedValue(null);
    mocks.lastCapture = blocked("permission_denied");
    await speech();
    await click("Your turn");
    expect(JSON.stringify(root.toJSON())).toContain(LISTEN_ISSUE_COPY.mic_blocked.bubble);
    expect(lastTeacherEvent()).toMatchObject({
      type: "technical_retry",
      spokenText: LISTEN_ISSUE_COPY.mic_blocked.spoken,
    });
    // G2: no "Next" before a success (it used to skip the item unlearned).
    expect(mathLabels()).toEqual(["Listen", "Your turn", "Practice by tapping"]);
  });

  it("nothing heard twice: tap practice appears; once: it does not", async () => {
    mocks.record.mockResolvedValue(null);
    await speech();
    await click("Your turn");
    expect(JSON.stringify(root.toJSON())).toContain(LISTEN_ISSUE_COPY.not_heard.bubble);
    expect(mathLabels()).toEqual(["Listen", "Your turn"]);
    await click("Your turn");
    expect(mathLabels()).toEqual(["Listen", "Your turn", "Practice by tapping"]);
  });

  it("tap practice is recorded as practice (unmeasured), never a spoken pass", async () => {
    mocks.record.mockResolvedValue(null);
    mocks.lastCapture = blocked("permission_denied");
    await speech();
    await click("Your turn");
    await click("Practice by tapping");
    expect(root.root.findByProps({ "data-math-state": "practice" })).toBeTruthy();
    const choices = root.root
      .findByProps({ "aria-label": "Number choices" })
      .findAllByType("button")
      .map((b) => b.props.children as string);
    expect(choices).toContain("7");
    expect(choices).toHaveLength(3);
    const tap = async (label: string) => {
      const button = root.root
        .findByProps({ "aria-label": "Number choices" })
        .findAllByType("button")
        .find((b) => b.props.children === label)!;
      await act(async () => {
        await button.props.onClick();
      });
    };
    await tap(choices.find((c) => c !== "7")!);
    expect(JSON.stringify(root.toJSON())).toContain(PRACTICE_COPY.wrongChoice);
    await tap("7");
    expect(mocks.persist.mock.calls.at(-1)![0].attempt).toMatchObject({
      outcome: "unmeasured",
      success: null,
    });
    await act(async () => vi.advanceTimersByTime(1600));
    expect(mocks.complete).toHaveBeenCalledWith("number-7-recognize", "recognize");
  });

  it("no microphone: 'Practice by tapping' replaces the old developer wording", async () => {
    mocks.micSupported = false;
    await speech();
    expect(mathLabels()).toEqual(["Listen", "Practice by tapping"]);
    expect(JSON.stringify(root.toJSON())).not.toContain("speech check");
  });
});

describe("S3: a guarded result is 'not heard', never a technical failure or a wrong answer", () => {
  it("Reading shows the not-heard screen and records reason not_heard", async () => {
    mocks.transcribe.mockResolvedValue({
      transcript: null,
      errorCategory: "no_speech_guard",
      diagnostics: { noSpeechProb: 0.82, avgLogprob: -1.5, guardedTranscript: "Okay." },
    });
    await mountReading();
    await click("Listen");
    await click("Your turn");
    expect(JSON.stringify(root.toJSON())).toContain(LISTEN_ISSUE_COPY.not_heard.bubble);
    expect(mocks.persist.mock.calls[0][0].attempt).toMatchObject({
      outcome: "technical_failure",
      success: null,
      metadata: { technicalFailureReason: "not_heard" },
    });
    expect(actionButtons().map((b) => b.label)).toEqual(["Try again"]);
  });

  it("Math does the same", async () => {
    const candidate = mathCandidates(getMathItems()).find(
      (c) => c.activityId === "number-7-recognize",
    )!;
    mocks.restored = { candidate, fallback: candidate, completedIds: [] };
    mocks.transcribe.mockResolvedValue({ transcript: null, errorCategory: "no_speech_guard" });
    await act(async () => {
      root = create(<MathPage />);
    });
    await click("Your turn");
    expect(JSON.stringify(root.toJSON())).toContain(LISTEN_ISSUE_COPY.not_heard.bubble);
    expect(mocks.persist.mock.calls[0][0].attempt.metadata.technicalFailureReason).toBe(
      "not_heard",
    );
  });
});
