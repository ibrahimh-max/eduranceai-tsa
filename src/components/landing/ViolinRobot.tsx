import { useRef, useState, type PointerEvent } from "react";

export function ViolinRobot({ playing }: { playing: boolean }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const tilt = (event: PointerEvent<HTMLDivElement>) => {
    if (
      event.pointerType !== "mouse" ||
      !playing ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width - 0.5) * 5;
    const y = ((event.clientY - bounds.top) / bounds.height - 0.5) * -4;
    surface.current?.style.setProperty("--violin-x", `${x}deg`);
    surface.current?.style.setProperty("--violin-y", `${y}deg`);
  };
  const reset = () => {
    surface.current?.style.setProperty("--violin-x", "0deg");
    surface.current?.style.setProperty("--violin-y", "0deg");
  };
  return (
    <div
      className="edu-violin"
      ref={surface}
      data-playing={playing}
      onPointerMove={tilt}
      onPointerLeave={reset}
    >
      {!loaded && !failed && (
        <div className="edu-scene-loader" role="status">
          <span className="edu-loader" />
          Loading
        </div>
      )}
      {failed ? (
        <p className="edu-violin-unavailable">The robot’s performance is unavailable.</p>
      ) : (
        <div
          className="edu-violin-frame"
          role="img"
          aria-label="A black chrome robot drawing a bow across an amber violin"
          data-ready={loaded}
        >
          <img
            className="edu-violin-sheet"
            src="/robot-violin-sprites.webp"
            alt=""
            aria-hidden="true"
            width="1024"
            height="1536"
            decoding="async"
            fetchPriority="high"
            draggable={false}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
          />
        </div>
      )}
    </div>
  );
}
