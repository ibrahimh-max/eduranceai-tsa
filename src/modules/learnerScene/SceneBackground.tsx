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

import { useCallback, useState, type CSSProperties } from "react";
import type { ResponsiveSource, SceneDefinition, SceneLayerSlot } from "./types";

/** What the browser should assume about the rendered width when choosing a
 *  rendition. The layer is `object-fit: cover` over the whole viewport, so a
 *  16:9 image is drawn at the viewport width on screens wider than 16:9 and at
 *  16/9 of the viewport height on anything taller; the phone art likewise at
 *  9:16. Telling the browser this (rather than a flat 100vw) is what stops a
 *  tall tablet from fetching an image too small for its actual crop. */
const SIZES: Record<ResponsiveSource["orientation"], string> = {
  landscape: "(min-aspect-ratio: 16/9) 100vw, 177.78vh",
  portrait: "(min-aspect-ratio: 9/16) 100vw, 56.25vh",
};
const PORTRAIT_MEDIA = "(orientation: portrait)";
const ORDER: ReadonlyArray<[ResponsiveSource["orientation"], ResponsiveSource["type"]]> = [
  // The browser takes the first <source> whose media and type both match, so
  // portrait art comes before landscape, and AVIF before WebP within each.
  ["portrait", "image/avif"],
  ["portrait", "image/webp"],
  ["landscape", "image/avif"],
  ["landscape", "image/webp"],
];

function ResponsiveSources({ sources }: { sources: readonly ResponsiveSource[] }) {
  return (
    <>
      {ORDER.map(([orientation, type]) => {
        const group = sources.filter((s) => s.orientation === orientation && s.type === type);
        if (group.length === 0) return null;
        return (
          <source
            key={`${orientation}:${type}`}
            type={type}
            media={orientation === "portrait" ? PORTRAIT_MEDIA : undefined}
            srcSet={group.map((s) => `${s.src} ${s.width}w`).join(", ")}
            sizes={SIZES[orientation]}
          />
        );
      })}
    </>
  );
}

/** object-position travels as custom properties so a stylesheet media query
 *  can swap in the portrait value — an inline object-position could not. A
 *  portrait value is only meaningful while the landscape art is what portrait
 *  screens show; dedicated portrait art is composed for them already. */
function positionStyle(slot?: SceneLayerSlot): CSSProperties | undefined {
  if (!slot?.position && !slot?.portraitPosition) return undefined;
  const hasPortraitArt = slot.sources?.some((s) => s.orientation === "portrait") ?? false;
  return {
    ...(slot.position ? { "--ls-pos": slot.position } : {}),
    ...(slot.portraitPosition && !hasPortraitArt
      ? { "--ls-pos-portrait": slot.portraitPosition }
      : {}),
  } as CSSProperties;
}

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
  const img = (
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
      style={positionStyle(slot)}
      onLoad={fadeIn ? () => setLoaded(true) : undefined}
      onError={onError}
    />
  );
  // `src` stays on the <img>: it is what browsers without <picture>/AVIF
  // support load, and what every slot without renditions loads today.
  if (!slot?.sources?.length) return img;
  return (
    <picture className="ls-layer-picture">
      <ResponsiveSources sources={slot.sources} />
      {img}
    </picture>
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
