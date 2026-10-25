// G1: the real recorder hook, with a browser recorder that sometimes never
// fires its `stop` event (seen on some phone browsers). The attempt must end on
// its own, as a recorder failure, and the next record() must work again.
// Fakes follow tests/stt-tuning-t6.test.tsx.
import { act, create } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STOP_WATCHDOG_MS, useMicRecorder } from "../src/modules/voiceTutor/useMicRecorder";
import { ENDPOINT } from "../src/modules/voiceTutor/endpointing";

const fake = { dropStopEvent: false, recorders: 0 };

class FakeRecorder {
  static isTypeSupported = (t: string) => t.startsWith("audio/webm");
  state = "inactive";
  mimeType = "audio/webm;codecs=opus";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  constructor() {
    fake.recorders++;
  }
  start() {
    this.state = "recording";
  }
  stop() {
    if (this.state === "inactive") return;
    this.state = "inactive";
    if (fake.dropStopEvent) return; // the phone bug: no data, no stop event
    this.ondataavailable?.({ data: new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 9, 9])]) });
    this.onstop?.();
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  fake.dropStopEvent = false;
  fake.recorders = 0;
  vi.spyOn(console, "debug").mockImplementation(() => {});
  const track = { enabled: true, muted: false, readyState: "live", stop: () => {}, getSettings: () => ({}) };
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as any).window = Object.assign(globalThis.window ?? {}, {
    isSecureContext: true,
    setTimeout,
    clearTimeout,
  });
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  Object.defineProperty(globalThis.navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: vi.fn(async () => ({ getAudioTracks: () => [track], getTracks: () => [track] })) },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (globalThis.navigator as any).mediaDevices;
});

async function mountRecorder() {
  let api!: ReturnType<typeof useMicRecorder>;
  function Probe() {
    api = useMicRecorder();
    return null;
  }
  await act(async () => {
    create(<Probe />);
  });
  return () => api;
}

describe("G1 recorder stop watchdog", () => {
  it("a missing stop event ends the attempt as a recorder failure, never a hang", async () => {
    const api = await mountRecorder();
    fake.dropStopEvent = true;
    let settled = false;
    let result: unknown = "pending";
    await act(async () => {
      void api()
        .record()
        .then((clip) => {
          settled = true;
          result = clip;
        });
      await vi.advanceTimersByTimeAsync(ENDPOINT.maxMs + 10);
    });
    expect(settled).toBe(false); // stop was asked for; still waiting on the event
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STOP_WATCHDOG_MS);
    });
    expect(settled).toBe(true);
    expect(result).toBeNull();
    expect(api().lastCapture()).toMatchObject({ failure: "recorder_error", detail: "stop_event_missing" });
    expect(api().recording).toBe(false);
  });

  it("after a missing stop event, the next record() starts a fresh recorder (re-armed), 10 times in a row", async () => {
    const api = await mountRecorder();
    for (let i = 0; i < 10; i++) {
      fake.dropStopEvent = true;
      await act(async () => {
        void api().record();
        await vi.advanceTimersByTimeAsync(ENDPOINT.maxMs + STOP_WATCHDOG_MS + 10);
      });
      expect(api().lastCapture()?.detail).toBe("stop_event_missing");
    }
    expect(fake.recorders).toBe(10);
    // A normal recorder again: it records and stops as usual (no watchdog).
    fake.dropStopEvent = false;
    await act(async () => {
      void api().record();
      await vi.advanceTimersByTimeAsync(ENDPOINT.maxMs + 10);
    });
    expect(fake.recorders).toBe(11);
    expect(api().lastCapture()?.detail).not.toBe("stop_event_missing");
  });
});
