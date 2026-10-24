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

// ---------------------------------------------------------------------------
// T5: targeted hints for real confusions (still wrong; text only).

import { CONFUSION_HINTS, confusionHintFor } from "../src/modules/reading/letterTries";
import { WRONG_ANSWER_COPY } from "../src/modules/voiceTutor/listenIssue";
import { evaluateSpeech as scoreLetter } from "../src/modules/reading/speechEvidence";
import { getReadingItemById } from "../src/modules/reading";

const startAt = (id: string) => {
  const candidate = readingCandidates(getReadingItems()).find((c) => c.activityId === id)!;
  mocks.restored = { candidate, fallback: candidate, completedIds: [] };
};

describe("T5 the hint table", () => {
  it("one small table, exactly these three", () => {
    expect(CONFUSION_HINTS).toEqual([
      { expected: "F", heardAs: "S", text: "Close! F starts with a soft 'ff' sound. Try 'eff'." },
      { expected: "P", heardAs: "B", text: "P starts with a puff of air: 'puh-pee'." },
      { expected: "U", heardAs: "Q", text: "U starts with 'y': 'yoo'." },
    ]);
  });
  it("only when the whole transcript is the confused letter's name", () => {
    expect(confusionHintFor("F", "Ess.")?.heardAs).toBe("S");
    expect(confusionHintFor("F", "s")?.heardAs).toBe("S");
    expect(confusionHintFor("P", "bee")?.heardAs).toBe("B");
    expect(confusionHintFor("U", "cue")?.heardAs).toBe("Q");
    expect(confusionHintFor("F", "eff")).toBeNull();
    expect(confusionHintFor("F", "I said ess")).toBeNull();
    expect(confusionHintFor("S", "ess")).toBeNull(); // S itself: no hint (it is right)
    expect(confusionHintFor("B", "pee")).toBeNull(); // only the listed direction
  });
  it("the answers stay wrong (the hint is text only)", () => {
    const STRONG = { noSpeechProb: null, avgLogprob: null, peakRms: 0.2, durationMs: 2000 };
    for (const [l, said] of [["F", "ess"], ["P", "bee"], ["U", "cue"]]) {
      expect(scoreLetter(getReadingItemById(`letter-${l.toLowerCase()}`)!, said, STRONG, { lenientVowelRetry: true, sameLetterRepeats: true }).kind).toBe("incorrect");
    }
  });
});

describe("T5 hints on the Reading screen", () => {
  it.each([
    ["letter-f", "ess", "Close! F starts with a soft 'ff' sound. Try 'eff'.", "F_as_S"],
    ["letter-p", "bee", "P starts with a puff of air: 'puh-pee'.", "P_as_B"],
    ["letter-u", "cue", "U starts with 'y': 'yoo'.", "U_as_Q"],
  ])("%s heard as %j: wrong, counted, and the targeted line replaces the generic one", async (id, said, text, tag) => {
    startAt(id);
    await mountReading();
    await click("Listen");
    await say(said);
    const screen = screenText();
    expect(screen).toContain(JSON.stringify(text).slice(1, -1));
    expect(screen).not.toContain(WRONG_ANSWER_COPY);
    expect(lastTelemetry()).toMatchObject({ scorerDecision: "wrong", hintShown: tag });
    expect(mocks.persist).toHaveBeenCalledTimes(1); // still a counted wrong attempt
  });

  it("switched off (STT_CONFUSION_HINTS=false): the generic line", async () => {
    startAt("letter-f");
    await mountReading();
    await click("Listen");
    await say("ess", { ...SWITCHES, confusionHints: false });
    expect(screenText()).toContain(WRONG_ANSWER_COPY);
    expect(lastTelemetry().hintShown).toBeNull();
  });

  it("an ordinary wrong answer keeps the generic line", async () => {
    startAt("letter-f");
    await mountReading();
    await click("Listen");
    await say("dee");
    expect(screenText()).toContain(WRONG_ANSWER_COPY);
  });
});

// ---------------------------------------------------------------------------
// A3: a very quiet clip that comes back empty shows "too quiet", not the
// generic "not heard". Routing only: no gain, no threshold change.

import { LISTEN_ISSUE_COPY, quietAware } from "../src/modules/voiceTutor/listenIssue";

const quietClip = (peak: number, analysis: "detected" | "unavailable" = "detected") => ({
  blob: new Blob(["clip"]),
  mimeType: "audio/wav",
  durationMs: 2000,
  signalPeakRms: peak,
  signalAnalysis: analysis,
});

describe("A3 very quiet clips", () => {
  it("quietAware: only 'not heard', only from a measured level under 0.02", () => {
    expect(quietAware("not_heard", 0.0078)).toBe("too_quiet");
    expect(quietAware("not_heard", 0.02)).toBe("not_heard");
    expect(quietAware("not_heard", 0.2)).toBe("not_heard");
    expect(quietAware("not_heard", 0)).toBe("not_heard"); // 0 = analyser did not measure
    expect(quietAware("not_heard", null)).toBe("not_heard");
    expect(quietAware("technical", 0.005)).toBe("technical");
    expect(quietAware("mic_blocked", 0.005)).toBe("mic_blocked");
  });

  it("the real case: K at peak 0.0078 comes back empty -> 'Say it a bit louder, or come closer!'", async () => {
    startAt("letter-k");
    await mountReading();
    await click("Listen");
    mocks.record.mockResolvedValueOnce(quietClip(0.0078));
    await say(null); // empty transcript
    const screen = screenText();
    expect(screen).toContain(LISTEN_ISSUE_COPY.too_quiet.bubble);
    expect(screen).not.toContain(LISTEN_ISSUE_COPY.not_heard.bubble);
    // Still never counted against the child, and nothing extra was sent.
    expect(mocks.transcribe).toHaveBeenCalledTimes(1);
  });

  it("a loud clip that comes back empty keeps the 'not heard' line", async () => {
    startAt("letter-k");
    await mountReading();
    await click("Listen");
    mocks.record.mockResolvedValueOnce(quietClip(0.2));
    await say(null);
    expect(screenText()).toContain(LISTEN_ISSUE_COPY.not_heard.bubble);
  });

  it("an unmeasured level (analyser unavailable) keeps the 'not heard' line", async () => {
    startAt("letter-k");
    await mountReading();
    await click("Listen");
    mocks.record.mockResolvedValueOnce(quietClip(0.005, "unavailable"));
    await say(null);
    expect(screenText()).toContain(LISTEN_ISSUE_COPY.not_heard.bubble);
  });
});
