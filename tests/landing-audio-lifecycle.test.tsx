import { StrictMode } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { describe, expect, it } from "vitest";
import { LandingAudioRouteLifecycle } from "../src/components/landing/LandingAudioRouteLifecycle";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function WelcomeLifecycleHarness({
  entered,
  revision,
  getAudio,
}: {
  entered: boolean;
  revision: number;
  getAudio: () => { stopAll: () => void };
}) {
  return (
    <>
      <LandingAudioRouteLifecycle getAudio={getAudio} />
      {entered ? <main>Landing revision {revision}</main> : <button>Entry screen</button>}
    </>
  );
}

describe("welcome route audio lifecycle", () => {
  it("does not stop for the EntryScreen transition or an ordinary landing rerender", async () => {
    let stopCalls = 0;
    let playing = false;
    const getAudio = () => ({
      stopAll: () => {
        stopCalls += 1;
        playing = false;
      },
    });
    let renderer!: ReactTestRenderer;

    await act(async () => {
      renderer = create(
        <StrictMode>
          <WelcomeLifecycleHarness entered={false} revision={0} getAudio={getAudio} />
        </StrictMode>,
      );
    });
    // Strict Mode's setup-cleanup-setup probe happens before the user can start audio.
    expect(stopCalls).toBe(1);
    playing = true;

    await act(async () => {
      renderer.update(
        <StrictMode>
          <WelcomeLifecycleHarness entered={true} revision={0} getAudio={getAudio} />
        </StrictMode>,
      );
    });
    expect(stopCalls).toBe(1);
    expect(playing).toBe(true);

    await act(async () => {
      renderer.update(
        <StrictMode>
          <WelcomeLifecycleHarness entered={true} revision={1} getAudio={getAudio} />
        </StrictMode>,
      );
    });
    expect(stopCalls).toBe(1);
    expect(playing).toBe(true);

    await act(async () => {
      renderer.unmount();
    });
    expect(stopCalls).toBe(2);
    expect(playing).toBe(false);
  });
});
