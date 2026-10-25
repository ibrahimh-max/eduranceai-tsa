// G1 (launch fixes): after ANY failed attempt the child can press the attempt
// button and speak again, every time. On the real Reading and Math screens,
// for each result state, the retry is pressed 10 times in a row; each press
// must start a new recording and the try after it must be scored normally.
// Run twice: with a working network, and with progress saving that never
// answers (a stuck phone connection), which used to hold the screen on
// "Checking…" with every button disabled.
// The mocks and harness follow tests/stt-tuning-screen.test.tsx.
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReadingPage } from "../src/routes/reading";
import { MathPage } from "../src/routes/math";
import { resetVoiceTelemetryForTests } from "../src/modules/reading/transcriptLog";
import { mathCandidates, readingCandidates } from "../src/modules/adaptive/skills";
import { getMathItems } from "../src/modules/math";
import { getReadingItems } from "../src/modules/reading";
import { LISTEN_ISSUE_COPY } from "../src/modules/voiceTutor/listenIssue";
import { PERSIST_WAIT_MS, PLAYBACK_MAX_MS, settleWithin } from "../src/modules/voiceTutor/settle";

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
vi.mock("@/modules/reading/progressService", () => ({ fetchReadingProgress: vi.fn() }));
vi.mock("@/modules/math/progressService", () => ({ fetchMathProgress: vi.fn() }));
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
  mocks.persist.mockResolvedValue(null);
  mocks.teacherHandle.mockResolvedValue(null);
  mocks.playClip.mockResolvedValue(undefined);
  mocks.record.mockReset();
  mocks.record.mockResolvedValue(clip(0.2));
  mocks.lastCapture.mockReturnValue(null);
  mocks.transcribe.mockReset();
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

function clip(peak: number) {
  return { blob: new Blob(["clip"]), mimeType: "audio/wav", durationMs: 1500, signalPeakRms: peak, signalAnalysis: "detected" };
}
const heard = (transcript: string | null, errorCategory: string | null = transcript ? null : "empty_transcript") => ({
  transcript,
  errorCategory,
  diagnostics: { providerStatus: 200, provider: "deepgram", lenientVowelRetry: true, sameLetterRepeats: true, confusionHints: true },
});

const startReading = (id: string) => {
  const candidate = readingCandidates(getReadingItems()).find((c) => c.activityId === id)!;
  mocks.restored = { candidate, fallback: candidate, completedIds: [] };
};
const startMath = (id: string) => {
  const candidate = mathCandidates(getMathItems()).find((c) => c.activityId === id)!;
  mocks.restored = { candidate, fallback: candidate, completedIds: [] };
};
const mount = async (page: "reading" | "math") => {
  await act(async () => {
    root = create(page === "reading" ? <ReadingPage /> : <MathPage />);
  });
};
const byLabel = (label: string) => root.root.findAll((n) => n.props["aria-label"] === label && typeof n.type === "string");
/** The attempt control on screen, and whether it is live. */
const attemptControl = (page: "reading" | "math") => {
  const labels = page === "reading" ? ["Your turn", "Try again"] : ["Your turn"];
  for (const label of labels) {
    const found = byLabel(label);
    if (found.length) {
      const p = found[0].props;
      return { label, live: Boolean(p.onClick) && !p.disabled && !p["aria-disabled"], press: p.onClick };
    }
  }
  return null;
};
const flush = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};
const press = async (page: "reading" | "math") => {
  const control = attemptControl(page);
  expect(control, "an attempt control is on screen").not.toBeNull();
  expect(control!.live, `${control!.label} is live`).toBe(true);
  // Not awaited: a result may wait (bounded) on saving progress, and these
  // tests run on fake timers. Advance past that bound instead.
  await act(async () => {
    void control!.press();
    await vi.advanceTimersByTimeAsync(0);
  });
  await flush(PERSIST_WAIT_MS + 10);
};
const screenText = () => JSON.stringify(root.toJSON());
const listen = async () => {
  await act(async () => {
    void byLabel("Listen")[0].props.onClick();
    await vi.advanceTimersByTimeAsync(0);
  });
};

type Setup = () => void;
// How each result state is produced for the next press.
const STATES: Record<string, { reading: Setup; math: Setup; line?: string }> = {
  "not heard": {
    reading: () => mocks.transcribe.mockResolvedValueOnce(heard(null)),
    math: () => mocks.transcribe.mockResolvedValueOnce(heard(null)),
    line: LISTEN_ISSUE_COPY.not_heard.bubble,
  },
  "too quiet": {
    reading: () => {
      mocks.record.mockResolvedValueOnce(null);
      mocks.lastCapture.mockReturnValueOnce({ failure: "too_quiet" }).mockReturnValueOnce({ failure: "too_quiet" });
    },
    math: () => {
      mocks.record.mockResolvedValueOnce(null);
      mocks.lastCapture.mockReturnValueOnce({ failure: "too_quiet" }).mockReturnValueOnce({ failure: "too_quiet" });
    },
    line: LISTEN_ISSUE_COPY.too_quiet.bubble,
  },
  "technical error": {
    reading: () => mocks.transcribe.mockRejectedValueOnce(new Error("network down")),
    math: () => mocks.transcribe.mockRejectedValueOnce(new Error("network down")),
    line: LISTEN_ISSUE_COPY.technical.bubble,
  },
  "provider timeout": {
    reading: () => mocks.transcribe.mockResolvedValueOnce(heard(null, "timeout")),
    math: () => mocks.transcribe.mockResolvedValueOnce(heard(null, "timeout")),
    line: LISTEN_ISSUE_COPY.technical.bubble,
  },
};

describe.each([
  ["a working network", () => mocks.persist.mockResolvedValue(null)],
  ["progress saving that never answers", () => mocks.persist.mockImplementation(() => new Promise(() => {}))],
])("G1 with %s", (_name, network) => {
  describe("Reading (letter A)", () => {
    it.each(Object.keys(STATES))("%s: Try again re-arms the microphone 10 times in a row, then a try is scored", async (state) => {
      network();
      startReading("letter-a");
      await mount("reading");
      await listen();
      for (let i = 0; i < 10; i++) {
        const before = mocks.record.mock.calls.length;
        STATES[state].reading();
        await press("reading");
        expect(mocks.record.mock.calls.length, `press ${i + 1} records`).toBe(before + 1);
        if (STATES[state].line) expect(screenText()).toContain(STATES[state].line!);
        expect(attemptControl("reading")).toMatchObject({ label: "Try again", live: true });
      }
      mocks.transcribe.mockResolvedValueOnce(heard("a"));
      await press("reading");
      expect(byLabel("Continue")).toHaveLength(1); // scored normally: success
    });

    it("close ('ee' for G): Try again re-arms 10 times in a row, then a try is scored", async () => {
      network();
      startReading("letter-g");
      await mount("reading");
      await listen();
      for (let i = 0; i < 10; i++) {
        // close, then a not-heard try in between so the next "ee" is close again
        mocks.transcribe.mockResolvedValueOnce(heard("ee"));
        await press("reading");
        expect(screenText()).toContain("Very close! Say the whole letter: gee");
        mocks.transcribe.mockResolvedValueOnce(heard(null));
        await press("reading");
      }
      expect(mocks.record).toHaveBeenCalledTimes(20);
      mocks.transcribe.mockResolvedValueOnce(heard("gee"));
      await press("reading");
      expect(byLabel("Continue")).toHaveLength(1);
    });

    it("wrong: Try again re-arms after a wrong answer, 10 items in a row, and the retry is scored", async () => {
      network();
      const letters = "ABCDEFGHIJ".split("");
      startReading("letter-a");
      await mount("reading");
      for (const letter of letters) {
        await listen();
        mocks.transcribe.mockResolvedValueOnce(heard("zed"));
        await press("reading");
        expect(attemptControl("reading")).toMatchObject({ label: "Try again", live: true });
        // The letter on screen: lessons mix new letters and reviews (G3).
        const skill = root.root.findAll((n) => typeof n.props["data-skill-id"] === "string")[0];
        const shown = String(skill.props["data-skill-id"]).slice(-1).toLowerCase();
        mocks.transcribe.mockResolvedValueOnce(heard(shown));
        await press("reading");
        expect(byLabel("Continue"), `item ${letter} ("${shown}") scored`).toHaveLength(1);
        await act(async () => byLabel("Continue")[0].props.onClick());
        // Every few items the lesson-complete moment has its own Continue.
        if (!byLabel("Listen").length) await act(async () => byLabel("Keep reading")[0].props.onClick());
      }
    });
  });

  describe("Math (number 3)", () => {
    it.each(Object.keys(STATES))("%s: Your turn re-arms the microphone 10 times in a row, then a try is scored", async (state) => {
      network();
      startMath("number-3-recognize");
      await mount("math");
      for (let i = 0; i < 10; i++) {
        const before = mocks.record.mock.calls.length;
        STATES[state].math();
        await press("math");
        expect(mocks.record.mock.calls.length, `press ${i + 1} records`).toBe(before + 1);
        if (STATES[state].line) expect(screenText()).toContain(STATES[state].line!);
        expect(attemptControl("math")).toMatchObject({ live: true });
      }
      mocks.transcribe.mockResolvedValueOnce(heard("three"));
      await press("math");
      expect(mocks.complete).not.toHaveBeenCalled();
      await flush(PERSIST_WAIT_MS + 2000);
      expect(mocks.complete).toHaveBeenCalledWith("number-3-recognize", expect.anything()); // scored: success
    });

    it("wrong: Your turn re-arms after a wrong answer, then the retry is scored", async () => {
      network();
      startMath("number-3-recognize");
      for (let i = 0; i < 10; i++) {
        if (root) await act(async () => root.unmount());
        await mount("math");
        mocks.transcribe.mockResolvedValueOnce(heard("seven"));
        await press("math");
        expect(attemptControl("math")).toMatchObject({ live: true });
        mocks.transcribe.mockResolvedValueOnce(heard("three"));
        await press("math");
        await flush(PERSIST_WAIT_MS + 2000);
        expect(mocks.complete, `round ${i + 1} scored`).toHaveBeenCalledTimes(i + 1);
      }
    });

    it("Listen whose clip never reports its end still hands Your turn back", async () => {
      network();
      startMath("number-3-recognize");
      await mount("math");
      mocks.playClip.mockImplementationOnce(() => new Promise(() => {}));
      await act(async () => {
        void byLabel("Listen")[0].props.onClick();
      });
      expect(attemptControl("math")!.live).toBe(false);
      await flush(PLAYBACK_MAX_MS);
      expect(attemptControl("math")!.live).toBe(true);
    });
  });
});

describe("G1 the provider timeout on the client (no answer at all)", () => {
  it("Reading: after the 15 s client timeout, Try again is live and records again", async () => {
    startReading("letter-a");
    await mount("reading");
    await listen();
    for (let i = 0; i < 10; i++) {
      mocks.transcribe.mockImplementationOnce(() => new Promise(() => {}));
      const control = attemptControl("reading")!;
      expect(control.live).toBe(true);
      await act(async () => {
        void control.press();
      });
      await flush(15_000);
      expect(screenText()).toContain(LISTEN_ISSUE_COPY.technical.bubble);
    }
    expect(mocks.record).toHaveBeenCalledTimes(10);
    mocks.transcribe.mockResolvedValueOnce(heard("a"));
    await press("reading");
    expect(byLabel("Continue")).toHaveLength(1);
  });
});

describe("G1 settleWithin", () => {
  it("returns the value, or undefined after the deadline or on failure; never rejects", async () => {
    await expect(settleWithin(Promise.resolve(3), 10)).resolves.toBe(3);
    await expect(settleWithin(Promise.reject(new Error("x")), 10)).resolves.toBeUndefined();
    const pending = settleWithin(new Promise(() => {}), 50);
    await vi.advanceTimersByTimeAsync(50);
    await expect(pending).resolves.toBeUndefined();
  });
});

import { actionsFor, LEARNER_PHASES, isHandlerAllowed } from "../src/modules/learnerScene/actionTable";

describe("G1 Tap and speak", () => {
  it("wherever the mic control is drawn enabled, its handler is allowed to record", () => {
    for (const phase of LEARNER_PHASES) {
      for (const micBusy of [false, true]) {
        for (const offerPractice of [false, true]) {
          const ctx = { micSupported: true, offerPractice, micBusy };
          const { primary } = actionsFor(phase, ctx);
          if (primary?.id === "mic" && primary.enabled) {
            expect(isHandlerAllowed(phase, ctx, "onAttempt"), phase).toBe(true);
          }
        }
      }
    }
  });

  it("on the Reading screen: the 'Tap and speak' mic starts a recording every time it is live", async () => {
    startReading("letter-a");
    await mount("reading");
    await listen();
    for (let i = 0; i < 10; i++) {
      expect(screenText()).toContain(i === 0 ? "Tap and speak" : "Try again");
      mocks.transcribe.mockResolvedValueOnce(heard(null));
      await press("reading");
      expect(mocks.record).toHaveBeenCalledTimes(i + 1);
    }
  });
});
