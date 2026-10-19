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
  const candidate = readingCandidates(getReadingItems()).find((c) => c.activityId === "letter-r")!;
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

describe("real Reading attempts reach the database insert (real transcriptLog, mocked client)", () => {
  const correctWrongSilent = async () => {
    await mountReading();
    mocks.transcribe.mockResolvedValue({ transcript: "R", errorCategory: null });
    await click("Listen");
    await click("Your turn"); // correct
    await act(async () => vi.advanceTimersByTime(1700));
    mocks.transcribe.mockResolvedValue({ transcript: "wrong", errorCategory: null });
    await click("Listen");
    await click("Your turn"); // wrong
    mocks.record.mockResolvedValueOnce(null);
    await click("Try again"); // silent
  };

  it("a correct, a wrong and a silent attempt each insert a telemetry row", async () => {
    await correctWrongSilent();
    expect(telemetryRows().map((r) => r.telemetry.outcome)).toEqual([
      "success",
      "mismatch",
      "failure",
    ]);
    // The old path is untouched: the wrong, non-empty transcript is still logged.
    expect(rows().filter((r) => r.event_type === undefined)).toEqual([
      { item_id: "letter-s", transcript: "wrong" },
    ]);
    expect(stats()).toMatchObject({
      reported: 3,
      tried: 3,
      succeeded: 3,
      failed: 0,
      skipped: 0,
      legacy: { tried: 1, succeeded: 1, failed: 0 },
    });
    expect(stats().recent.map((e) => e.result)).toEqual([
      "inserted (HTTP 201)",
      "inserted (HTTP 201)",
      "inserted (HTTP 201)",
    ]);
  });

  it("a Math attempt updates the same counters", async () => {
    const candidate = mathCandidates(getMathItems()).find(
      (c) => c.activityId === "number-13-recognize",
    )!;
    mocks.restored = { candidate, fallback: candidate, completedIds: [] };
    mocks.transcribe.mockResolvedValue({ transcript: "thirteen", errorCategory: null });
    await act(async () => {
      root = create(<MathPage />);
    });
    await click("Your turn");
    expect(telemetryRows()).toHaveLength(1);
    expect(stats()).toMatchObject({ reported: 1, tried: 1, succeeded: 1 });
  });

  it("a write still in flight when the learner moves on is not dropped", async () => {
    let finish!: (v: unknown) => void;
    mocks.insert.mockReturnValueOnce(new Promise((r) => (finish = r)));
    mocks.transcribe.mockResolvedValue({ transcript: "R", errorCategory: null });
    await mountReading();
    await click("Listen");
    await click("Your turn");
    await act(async () => vi.advanceTimersByTime(1700)); // advances to the next item
    await act(async () => root.unmount());
    expect(stats().succeeded).toBe(0);
    await act(async () => finish({ error: null, status: 201 }));
    expect(stats()).toMatchObject({ tried: 1, succeeded: 1 });
  });
});

describe("a rejected write no longer silences every later attempt", () => {
  const rejection = {
    error: { code: "PGRST204", message: "Could not find the telemetry column" },
    status: 400,
  };

  it("pauses briefly, says why, then recovers on its own", async () => {
    mocks.transcribe.mockResolvedValue({ transcript: "R", errorCategory: null });
    mocks.insert.mockResolvedValueOnce(rejection);
    await mountReading();
    await click("Listen");
    await click("Your turn"); // first insert is rejected
    expect(stats()).toMatchObject({ reported: 1, tried: 1, failed: 1 });
    expect(stats().lastError).toMatchObject({
      status: 400,
      code: "PGRST204",
      message: "Could not find the telemetry column",
      path: "telemetry",
    });

    // Within the cool-down the next attempt is skipped, and the reason is recorded.
    await act(async () => vi.advanceTimersByTime(1700));
    mocks.transcribe.mockResolvedValue({ transcript: "S", errorCategory: null });
    await click("Listen");
    await click("Your turn");
    expect(stats()).toMatchObject({ reported: 2, tried: 1, skipped: 1 });
    expect(stats().skippedByReason).toEqual({ cooldown_after_rejected_write: 1 });
    expect(stats().lastSkipReason).toBe("cooldown_after_rejected_write");
    expect(telemetryRows()).toHaveLength(1);

    // After the cool-down it writes again, with no page reload.
    await act(async () => vi.advanceTimersByTime(1700));
    await act(async () => vi.advanceTimersByTime(REMOTE_COOLDOWN_MS));
    mocks.transcribe.mockResolvedValue({ transcript: "T", errorCategory: null });
    await click("Listen");
    await click("Your turn");
    expect(stats()).toMatchObject({ reported: 3, tried: 2, succeeded: 1, failed: 1, skipped: 1 });
  });

  it("the legacy writer's failures are counted and reported too", async () => {
    mocks.transcribe.mockResolvedValue({ transcript: "wrong", errorCategory: null });
    mocks.insert.mockImplementation(async (row: { event_type?: string }) =>
      row.event_type
        ? { error: null, status: 201 }
        : { error: { code: "42501", message: "permission denied" }, status: 401 },
    );
    await mountReading();
    await click("Listen");
    await click("Your turn");
    expect(stats().legacy).toEqual({ tried: 1, succeeded: 0, failed: 1 });
    expect(stats().lastError).toMatchObject({ path: "legacy", status: 401, code: "42501" });
  });
});

describe("the diagnostics page shows what happened", () => {
  it("renders the counters and each recent attempt in plain text", async () => {
    mocks.transcribe.mockResolvedValue({ transcript: "R", errorCategory: null });
    await mountReading();
    await click("Listen");
    await click("Your turn");
    await act(async () => root.unmount());
    await act(async () => {
      root = create(<VoiceSelfTest />);
    });
    const text = JSON.stringify(root.toJSON());
    expect(text).toContain("Last telemetry write");
    expect(text).toContain("Attempts reported: 1");
    expect(text).toContain("Succeeded: 1");
    expect(text).toContain("letter-r");
    expect(text).toContain("inserted (HTTP 201)");
  });

  it("describes a failure with the exact status, code and message", () => {
    telemetryStatus.reported();
    telemetryStatus.tried();
    telemetryStatus.failed(
      { itemId: "letter-a", outcome: "success", failureClass: null },
      { status: 401, code: "42501", message: "new row violates row-level security policy" },
    );
    expect(describeTelemetryStats(stats()).join(" | ")).toContain(
      "HTTP status 401, code 42501, message: new row violates row-level security policy",
    );
  });

  it("never lets a credential-shaped string into the panel", () => {
    expect(safeMessage("bad key sb_publishable_ABC123-def and gsk_SECRET9 here")).toBe(
      "bad key [redacted] and [redacted] here",
    );
    expect(safeMessage("eyJhbGciOi.eyJzdWIiOi.sig-nature_1")).toBe("[redacted]");
    telemetryStatus.failed(
      { itemId: "letter-a", outcome: "success", failureClass: null },
      { status: 400, code: "x", message: "key gsk_LEAK123 rejected" },
    );
    expect(JSON.stringify(stats())).not.toContain("gsk_LEAK123");
  });
});
