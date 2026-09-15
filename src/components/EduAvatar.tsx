// Edu — the app's mascot (a friendly rhino in a navy hoodie). One
// reusable component renders every pose across the app; adding a new
// expression later is a change to EDU_REGISTRY below, never to any
// screen's JSX.
//
// Edu is always decorative: the image itself is alt="" + aria-hidden
// regardless of whether a message is shown. When `message` is set, the
// message text itself is plain, non-hidden text — that's the part a
// screen reader should actually announce.
//
// Edu is never sad or disappointed — there is no "sad" pose in the
// registry on purpose. A wrong answer maps to "confused" (curious, not
// upset) everywhere Edu is used in this app.

import { useState } from "react";

export type EduExpression =
  | "happy"
  | "thinking"
  | "idea"
  | "focused"
  | "excited"
  | "greatjob"
  | "confused"
  | "awesome"
  | "solve"
  | "wave"
  | "study"
  | "reading";

export type EduSize = "sm" | "md" | "lg" | "xl";
export type EduPosition = "inline" | "corner";

const EDU_SIZE_PX: Record<EduSize, number> = {
  sm: 40,
  md: 80,
  lg: 160,
  xl: 240,
};

const EDU_FALLBACK_FILE = "edu-happy.png.jpg";

/** expression -> filename under public/edu/. Data, not JSX — adding a new
 *  pose later never touches a screen that renders <EduAvatar />. */
// Filenames are the literal names of the shipped artwork under public/edu/.
// The supplied files carry a ".png.jpg" suffix; the registry must match what
// is actually on disk, not what the pose is nominally called. There is no
// "focused" artwork, so that pose borrows the studying image — warm and
// concentrating. Nothing here may ever point at edu-sad.png.jpg.
const EDU_REGISTRY: Record<EduExpression, string> = {
  happy: "edu-happy.png.jpg",
  thinking: "edu-thinking.png.jpg",
  idea: "edu-idea.png.jpg",
  focused: "edu-study.png.jpg",
  excited: "edu-excited.png.jpg",
  greatjob: "edu-greatjob.png.jpg",
  confused: "edu-confused.png.jpg",
  awesome: "edu-awesome.png.jpg",
  solve: "edu-solving.png.jpg",
  wave: "edu-wave.png.jpg",
  study: "edu-study.png.jpg",
  reading: "edu-reading.png.jpg",
};

/** Exported for the registry test, which asserts every pose resolves to a
 *  file that actually ships. A missing file silently degrades to the fallback
 *  at runtime, which is how the whole registry drifted out of sync before. */
export const EDU_ARTWORK = { registry: EDU_REGISTRY, fallback: EDU_FALLBACK_FILE } as const;

export interface EduAvatarProps {
  /** Which pose to show. Defaults to "happy". */
  expression?: EduExpression;
  size?: EduSize;
  /** Optional speech-bubble text next to Edu. When present, this text
   *  (not the image) is what's meaningful to a screen reader. */
  message?: string;
  /** "corner" pins Edu to the bottom-right, small and non-interactive —
   *  for screens where Edu is a passive companion, not the focus. */
  position?: EduPosition;
  className?: string;
}

export function EduAvatar({
  expression = "happy",
  size = "md",
  message,
  position = "inline",
  className = "",
}: EduAvatarProps) {
  const [broken, setBroken] = useState(false);
  const file = broken ? EDU_FALLBACK_FILE : (EDU_REGISTRY[expression] ?? EDU_FALLBACK_FILE);
  const px = EDU_SIZE_PX[size];
  const hasMessage = Boolean(message && message.trim().length > 0);

  const image = (
    <img
      key={file}
      src={`/edu/${file}`}
      alt=""
      aria-hidden="true"
      draggable={false}
      onError={() => {
        // One-shot: if edu-happy.png itself is missing there's nothing
        // further to fall back to — avoid an error->fallback->error loop.
        if (!broken) setBroken(true);
      }}
      className="animate-pop shrink-0 select-none object-contain"
      style={{ width: px, height: px }}
    />
  );

  if (position === "corner") {
    return (
      <div
        className={`pointer-events-none fixed bottom-20 right-3 z-30 flex max-w-[70vw] items-end justify-end gap-2 sm:bottom-5 sm:right-5 ${className}`}
      >
        {hasMessage && (
          <div className="glass animate-fade-in max-w-[45vw] rounded-2xl px-3 py-2 text-xs font-semibold leading-snug text-foreground shadow-md sm:max-w-[220px] sm:text-sm">
            {message}
          </div>
        )}
        {image}
      </div>
    );
  }

  if (!hasMessage) {
    return <div className={`inline-flex ${className}`}>{image}</div>;
  }

  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      {image}
      <div className="glass animate-fade-in rounded-2xl px-4 py-2.5 text-sm font-semibold leading-snug text-foreground shadow-sm">
        {message}
      </div>
    </div>
  );
}
