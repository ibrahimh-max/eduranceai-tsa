import { Component, lazy, Suspense, type ReactNode } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { useReducedMotion } from "framer-motion";
import type { EduState } from "@/modules/eduTutor";
import { ImagePose } from "./ImagePose";

const ActiveEduRive = lazy(() =>
  import("./EduRiveClient").then(({ EduRiveClient }) => ({ default: EduRiveClient })),
);

class EduRiveBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    if (import.meta.env.DEV) console.error("[EduRive] Runtime failure; using static Edu", error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Rive's only public input is the existing semantic Edu state. */
export function EduRive({ state }: { state: EduState }) {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) return <ImagePose state="idle" />;
  const fallback = <ImagePose state={state} />;
  return (
    <ClientOnly fallback={fallback}>
      <EduRiveBoundary fallback={fallback}>
        <Suspense fallback={fallback}>
          <ActiveEduRive state={state} />
        </Suspense>
      </EduRiveBoundary>
    </ClientOnly>
  );
}
