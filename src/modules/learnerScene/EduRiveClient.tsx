import { useCallback, useEffect, useRef, useState } from "react";
import { Alignment, Fit, Layout, useRive } from "@rive-app/react-canvas";
import type { EduState } from "@/modules/eduTutor";
import { ImagePose } from "./ImagePose";
import {
  EDU_RIVE_ARTBOARD,
  EDU_RIVE_ASSET,
  EDU_RIVE_STATE_MACHINE,
  resolveEduRiveStateInput,
  riveValueForEduState,
} from "./eduRiveContract";

const EDU_RIVE_LAYOUT = new Layout({ fit: Fit.Contain, alignment: Alignment.BottomCenter });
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
      autoplay: true,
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
    if (!rive) return;
    try {
      const input = resolveEduRiveStateInput(rive);
      const value = riveValueForEduState(state);
      if (value == null) throw new Error(`Unsupported semantic Edu state: ${String(state)}`);
      input.value = value;
      inputRef.current = input;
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
    const value = riveValueForEduState(state);
    if (value == null || !inputRef.current) {
      fail(new Error(`Unsupported semantic Edu state: ${String(state)}`));
      return;
    }
    inputRef.current.value = value;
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
