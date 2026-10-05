import { useCallback, useEffect, useRef, useState } from "react";
import { Alignment, Fit, Layout, RuntimeLoader, useRive } from "@rive-app/react-canvas";
// Rive resolves its WebAssembly from unpkg.com by default. Pointing it at the
// copy already inside node_modules keeps a learner's lesson on our own origin:
// no third-party request per session, and no silent dependency on a CDN that
// an offline or filtered network would stall on.
import riveWasmUrl from "@rive-app/canvas/rive.wasm?url";
import type { EduState } from "@/modules/eduTutor";
import { ImagePose } from "./ImagePose";
import {
  EDU_RIVE_ARTBOARD,
  EDU_RIVE_ASSET,
  EDU_RIVE_STATE_MACHINE,
  resolveEduRiveStateInput,
  riveValueForEduState,
} from "./eduRiveContract";

RuntimeLoader.setWasmUrl(riveWasmUrl);

const EDU_RIVE_LAYOUT = new Layout({ fit: Fit.Contain, alignment: Alignment.BottomCenter });
/** Past this, stay with the static pose rather than leaving the learner with a
 *  blank Edu. Rive reports load *errors*, but a request that never settles
 *  (a hung proxy, a captive portal) produces no event at all. Generous on
 *  purpose: the artboard is ~2.8 MB, and a cold start on a slow connection
 *  legitimately takes several seconds — this is the hang guard, not a
 *  performance budget. */
const EDU_RIVE_LOAD_TIMEOUT_MS = 20_000;
type LoadStatus = "loading" | "ready" | "failed";

/** Client-only runtime boundary; EduRive keeps the CommonJS Rive package out of SSR. */
export function EduRiveClient({ state }: { state: EduState }) {
  const [status, setStatus] = useState<LoadStatus>("loading");
  const inputRef = useRef<ReturnType<typeof resolveEduRiveStateInput> | null>(null);

  const fail = useCallback((reason: unknown) => {
    inputRef.current = null;
    setStatus("failed");
    if (import.meta.env.DEV) console.error("[EduRive] Static fallback activated", reason);
  }, []);

  const { canvas, rive, RiveComponent } = useRive(
    {
      src: EDU_RIVE_ASSET,
      artboard: EDU_RIVE_ARTBOARD,
      stateMachine: EDU_RIVE_STATE_MACHINE,
      // Held back deliberately. The authored `State` input defaults to 2
      // (`pointing`), so autoplaying would advance the machine into a pointing
      // gesture for the frames between load and the first value we write. We
      // start it below, once the real state is in.
      autoplay: false,
      layout: EDU_RIVE_LAYOUT,
      shouldDisableRiveListeners: true,
      automaticallyHandleEvents: false,
      onLoadError: (event) => fail(event.data),
    },
    { shouldResizeCanvasToContainer: true },
  );

  useEffect(() => {
    if (!canvas) return;
    const handleContextLoss = (event: Event) => {
      event.preventDefault();
      fail(new Error("Rive canvas context was lost"));
    };
    canvas.addEventListener("webglcontextlost", handleContextLoss);
    return () => canvas.removeEventListener("webglcontextlost", handleContextLoss);
  }, [canvas, fail]);

  useEffect(() => {
    if (status !== "loading") return;
    const timer = setTimeout(
      () => fail(new Error("Rive did not finish loading")),
      EDU_RIVE_LOAD_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [fail, status]);

  useEffect(() => {
    if (!rive) return;
    try {
      const input = resolveEduRiveStateInput(rive);
      const value = riveValueForEduState(state);
      if (value == null) throw new Error(`Unsupported semantic Edu state: ${String(state)}`);
      input.value = value;
      inputRef.current = input;
      // Only now does the machine start advancing, on the state we want.
      rive.play(EDU_RIVE_STATE_MACHINE);
      setStatus("ready");
    } catch (error) {
      fail(error);
    }
    return () => {
      inputRef.current = null;
    };
  }, [fail, rive]);

  useEffect(() => {
    if (status !== "ready") return;
    const input = inputRef.current;
    const value = riveValueForEduState(state);
    if (value == null || !input) {
      fail(new Error(`Unsupported semantic Edu state: ${String(state)}`));
      return;
    }
    input.value = value;
  }, [fail, state, status]);

  return (
    <div className="edu-character__rive-shell" data-rive-status={status}>
      {status !== "ready" && <ImagePose state={state} />}
      {status !== "failed" && (
        <RiveComponent
          className="edu-character__rive"
          aria-hidden="true"
          tabIndex={-1}
          style={{ opacity: status === "ready" ? 1 : 0 }}
        />
      )}
    </div>
  );
}
