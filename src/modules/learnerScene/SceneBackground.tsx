// The layered scene behind (SceneBackground) and in front of
// (SceneForeground) the character. Depth comes from stacking order and
// shadows — the background plate itself is drawn undistorted and unblurred,
// since the art is only ~1.1 MP and any filter over it is visible. Never
// pointer parallax (no touch equivalent; tablets are the primary device) and
// never 3D CSS transforms (inconsistent on mid-range Android tablets).
//
// Neutral-failure discipline, same as everywhere in this app: every slot is
// optional, a slot that errors is simply dropped, and a missing/broken
// background walks the scene's fallback list and finally lands on the CSS
// gradient painted by .learner-scene itself. The page never breaks.
//
// Nothing here may set a z-index, transform, or opacity on an element that
// is an *ancestor* of Edu — see the stacking rule in styles.css.

import { useCallback, useState } from "react";
import type { SceneDefinition, SceneLayerSlot } from "./types";

function LayerImage({
  slot,
  src,
  className,
  onError,
  priority = false,
  fadeIn = false,
}: {
  slot?: SceneLayerSlot;
  src: string;
  className: string;
  onError: () => void;
  priority?: boolean;
  /** Fade in once decoded instead of popping in. The transition is plain CSS,
   *  so the app-wide prefers-reduced-motion rule makes it instant. */
  fadeIn?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  // A cached image can finish loading before React attaches onLoad; checking
  // `complete` on mount means it can never get stuck invisible.
  const checkComplete = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth > 0) setLoaded(true);
  }, []);
  const fadeClass = fadeIn ? ` ls-layer--fade${loaded ? " is-loaded" : ""}` : "";
  return (
    <img
      ref={fadeIn ? checkComplete : undefined}
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      loading={priority ? "eager" : "lazy"}
      className={className + fadeClass}
      style={slot?.position ? { objectPosition: slot.position } : undefined}
      onLoad={fadeIn ? () => setLoaded(true) : undefined}
      onError={onError}
    />
  );
}

export function SceneBackground({ scene }: { scene: SceneDefinition }) {
  const [backgroundFailed, setBackgroundFailed] = useState(false);
  const [fallbackIndex, setFallbackIndex] = useState(0);
  const [midgroundFailed, setMidgroundFailed] = useState(false);

  const { background, midground } = scene.layers;
  const useSlot = Boolean(background.src) && !backgroundFailed;
  // While the slot's art is still being chosen, draw nothing (the scene's CSS
  // gradient shows) rather than the fallback — otherwise the learner would
  // see the default image swap for the chosen one a moment later.
  const waiting = Boolean(background.pending) && !background.src;
  const fallback = useSlot || waiting ? null : (scene.fallbackBackgrounds[fallbackIndex] ?? null);

  return (
    <>
      {useSlot && background.src ? (
        <LayerImage
          key={`slot:${background.src}`}
          slot={background}
          src={background.src}
          priority
          fadeIn
          className={`ls-layer ls-layer--back${background.drift ? " ls-layer--drift" : ""}`}
          onError={() => setBackgroundFailed(true)}
        />
      ) : fallback ? (
        <LayerImage
          key={fallback.src}
          slot={{ src: fallback.src, position: fallback.position }}
          src={fallback.src}
          priority
          fadeIn
          className="ls-layer ls-layer--back"
          onError={() => setFallbackIndex((i) => i + 1)}
        />
      ) : null}
      {midground.src && !midgroundFailed && (
        <LayerImage
          slot={midground}
          src={midground.src}
          className={`ls-layer ls-layer--mid${midground.drift ? " ls-layer--drift" : ""}`}
          onError={() => setMidgroundFailed(true)}
        />
      )}
    </>
  );
}

/** Painted above Edu, below the UI: the optional foreground slot, the slow
 *  ambient sunbeam, and a soft warm vignette that frames the stage. */
export function SceneForeground({ scene }: { scene: SceneDefinition }) {
  const [failed, setFailed] = useState(false);
  const { foreground } = scene.layers;
  return (
    <div className="ls-foreground" aria-hidden="true">
      {foreground.src && !failed && (
        <LayerImage
          slot={foreground}
          src={foreground.src}
          className="ls-layer"
          onError={() => setFailed(true)}
        />
      )}
      <div className="ls-sunbeam" />
      <div className="ls-vignette" />
    </div>
  );
}
