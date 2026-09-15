"use client";
import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";
import type { Application } from "@splinetool/runtime";
const loadSpline = () => import("@splinetool/react-spline");
const Spline = lazy(loadSpline);

/** Warm the large renderer and scene only after the lightweight page is interactive. */
export function preloadSplineScene(scene: string) {
  void loadSpline().catch(() => {
    /* The component keeps its normal error state. */
  });
  void fetch(scene, { cache: "force-cache" }).catch(() => {
    /* The component keeps its normal error state. */
  });
}
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="edu-scene-fallback">
        <span>EDURANCE AI</span>
        <p>The 3D preview is unavailable.</p>
        <button type="button" onClick={() => this.setState({ failed: false })}>
          Try again
        </button>
      </div>
    ) : (
      this.props.children
    );
  }
}
export function SplineScene({
  scene,
  className,
  playing = true,
  globalEvents = false,
  zoom = 1,
}: {
  scene: string;
  className?: string;
  playing?: boolean;
  globalEvents?: boolean;
  zoom?: number;
}) {
  const [ready, setReady] = useState(false);
  const app = useRef<Application | null>(null);
  const container = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const instance = app.current;
    if (!instance || !ready) return;
    if (playing) {
      instance.play();
      return;
    }
    let frame = 0;
    // A resized WebGL canvas clears its pixels. Repaint before freezing it again.
    const freeze = () => {
      cancelAnimationFrame(frame);
      instance.play();
      instance.requestRender();
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => instance.stop());
      });
    };
    // Spline debounces its resize; watch the actual canvas reset, not its parent.
    const observer = new MutationObserver(freeze);
    const canvas = container.current?.querySelector("canvas");
    if (canvas)
      observer.observe(canvas, { attributes: true, attributeFilter: ["width", "height"] });
    freeze();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [playing, ready]);
  return (
    <SceneBoundary>
      <div className={className} ref={container}>
        {!ready && (
          <div className="edu-scene-loader" role="status">
            <span className="edu-loader" />
            Loading
          </div>
        )}
        <Suspense fallback={null}>
          <Spline
            scene={scene}
            className="edu-spline-canvas"
            onLoad={(instance) => {
              instance.setGlobalEvents(globalEvents);
              instance.setZoom(zoom);
              app.current = instance;
              setReady(true);
            }}
          />
        </Suspense>
      </div>
    </SceneBoundary>
  );
}
