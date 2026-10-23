// T4 / T5 on the real Reading screen. The mocks and harness are copied from
// tests/telemetry-wiring.test.tsx; only the starting item differs.
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { ReadingPage } from "../src/routes/reading";
import { MathPage } from "../src/routes/math";
import { VoiceSelfTest } from "../src/modules/voiceTutor/VoiceSelfTest";
import {
  REMOTE_COOLDOWN_MS,
  resetVoiceTelemetryForTests,
} from "../src/modules/reading/transcriptLog";
import {
  describeTelemetryStats,
  safeMessage,
  telemetryStatus,
} from "../src/modules/voiceTutor/telemetryStatus";
import { mathCandidates } from "../src/modules/adaptive/skills";
import { getMathItems } from "../src/modules/math";
import { getReadingItems } from "../src/modules/reading";
import { readingCandidates } from "../src/modules/adaptive/skills";

const START_ITEM = { id: "letter-g" };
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
  insert: vi.fn(),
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
    localStorage: { getItem: () => null },
  };
  (globalThis as any).SpeechSynthesisUtterance = class {};
  const candidate = readingCandidates(getReadingItems()).find((c) => c.activityId === START_ITEM.id)!;
  mocks.restored = { candidate, fallback: candidate, completedIds: [] };
  mocks.persist.mockResolvedValue({
    selection: { candidate: { activityId: "letter-a", kind: "practice" } },
  });
  mocks.teacherHandle.mockResolvedValue(null);
  mocks.playClip.mockReset();
  mocks.playClip.mockResolvedValue(undefined);
  mocks.micSupported = true;
  mocks.record.mockReset();
  mocks.record.mockResolvedValue({ blob: new Blob(["clip"]), mimeType: "audio/webm" });
  mocks.transcribe.mockReset();
  mocks.insert.mockReset();
  mocks.insert.mockResolvedValue({ error: null, status: 201 });
  vi.spyOn(console, "log").mockImplementation(() => {});
  resetVoiceTelemetryForTests();
});
afterEach(async () => {
  if (root) await act(async () => root.unmount());
  vi.useRealTimers();
  vi.restoreAllMocks();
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
const rows = () => mocks.insert.mock.calls.map((c) => c[0]);
const telemetryRows = () => rows().filter((r) => r.event_type === "voice_attempt");
const stats = () => telemetryStatus.get();

// ---------------------------------------------------------------------------
// T4 / T5 on the real Reading screen (harness copied from telemetry-wiring).

const SWITCHES = { lenientVowelRetry: true, confusionHints: true, sameLetterRepeats: true };
const heard = (transcript: string | null, switches: object = SWITCHES) => ({
  transcript,
  errorCategory: transcript ? null : "empty_transcript",
  diagnostics: { providerStatus: 200, provider: "deepgram", ...switches },
});
const screenText = () => JSON.stringify(root.toJSON());
/** Press the attempt control the screen shows ("Your turn" when ready,
 *  "Try again" after a wrong or not-heard attempt). */
const attempt = async () => {
  for (const label of ["Your turn", "Try again"]) {
    const found = root.root.findAll((n) => n.props["aria-label"] === label);
    if (found.length) {
      await act(async () => {
        await found[0].props.onClick();
      });
      return;
    }
  }
  throw new Error("no attempt control on screen");
};
const say = async (transcript: string | null, switches?: object) => {
  mocks.transcribe.mockResolvedValueOnce(heard(transcript, switches));
  await attempt();
};
const lastTelemetry = () => telemetryRows().at(-1)!.telemetry;

describe("T4 close tries on the Reading screen (letter G)", () => {
  it("a bare 'ee' is close: the whole letter is shown, nothing is counted, no remediation", async () => {
    await mountReading();
    await click("Listen");
    await say("ee");
    expect(screenText()).toContain("Very close! Say the whole letter: gee");
    expect(mocks.persist).not.toHaveBeenCalled(); // no learning attempt recorded
    expect(lastTelemetry()).toMatchObject({ scorerDecision: "close", scorerReason: "vowel_only:ee", attemptNumber: 1 });
    // The next try is still the first counted attempt.
    await say("gee");
    expect(lastTelemetry()).toMatchObject({ scorerDecision: "accepted", attemptNumber: 1 });
  });

  it("the immediately next bare 'ee' on the same item is accepted leniently and recorded", async () => {
    await mountReading();
    await click("Listen");
    await say("ee");
    await say("Ee.");
    expect(lastTelemetry()).toMatchObject({
      scorerDecision: "accepted",
      scorerReason: "lenient:vowel_only_second_try",
      acceptedLenient: true,
      leniencyReason: "vowel_only_second_try",
      matched: true,
    });
    expect(screenText()).not.toContain("Very close");
  });

  it("anything in between resets the counter: 'ee', 'bee', 'ee' is close again, not accepted", async () => {
    await mountReading();
    await click("Listen");
    await say("ee");
    await say("bee"); // wrong (P/B family letter, not G): resets
    await say("ee");
    expect(lastTelemetry()).toMatchObject({ scorerDecision: "close" });
    expect(lastTelemetry().acceptedLenient).toBeNull();
    expect(screenText()).toContain("Very close! Say the whole letter: gee");
  });

  it("a not-heard try in between also resets it", async () => {
    await mountReading();
    await click("Listen");
    await say("ee");
    await say(null); // empty transcript: not heard
    await say("ee");
    expect(lastTelemetry()).toMatchObject({ scorerDecision: "close" });
  });

  it("switched off (STT_LENIENT_VOWEL_RETRY=false): a bare 'ee' for G is simply wrong", async () => {
    await mountReading();
    await click("Listen");
    await say("ee", { ...SWITCHES, lenientVowelRetry: false });
    expect(lastTelemetry()).toMatchObject({ scorerDecision: "wrong", scorerReason: "mismatch" });
    expect(screenText()).not.toContain("Very close");
    expect(mocks.persist).toHaveBeenCalledTimes(1); // a counted wrong attempt
  });
});
