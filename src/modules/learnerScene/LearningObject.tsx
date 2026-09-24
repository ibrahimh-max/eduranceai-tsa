// The learning object: content lives on a wooden-framed reading board that
// hangs in the room (not a generic white card), written on the familiar
// three-line early-reader paper. Every word — and every letter inside it —
// is its own element (see tokens.ts), so highlighting can target any token
// and sentence content needs no re-architecture.
//
// Sized entirely by container-query units against the stage cell it sits
// in: `width: min(fill × 100cqw, fill × 100cqh × ratio)` (see
// .learning-object in styles.css) guarantees the board fits both dimensions
// of its cell at every viewport, so it can never be cropped — the recurring
// bug of earlier rounds is ruled out by construction rather than by
// breakpoint tuning.

import { motion } from "framer-motion";
import { useMemo, useState } from "react";
import { tokenize, type HighlightState } from "./tokens";

/** Font size scales with the content length and the board's own size. */
function fontSizeFor(content: string, hasIllustration: boolean): string {
  const length = content.replace(/\s+/g, "").length;
  const scale = hasIllustration ? 0.8 : 1;
  // Longer content (sentences) is sized to wrap onto up to two lines rather
  // than shrink to fit one — that keeps text large on small screens.
  const [cqh, cqw] =
    length <= 1 ? [60, 44] : length <= 3 ? [50, 30] : length <= 6 ? [38, 17] : [18, 12.5];
  return `min(${cqh * scale}cqh, ${cqw * scale}cqw)`;
}

export function LearningObject({
  itemKey,
  content,
  illustrationSrc,
  highlight,
  glow = false,
}: {
  /** Changes per item — replays the board's entrance. */
  itemKey: string;
  content: string;
  illustrationSrc?: string | null;
  highlight: HighlightState;
  glow?: boolean;
}) {
  const words = useMemo(() => tokenize(content), [content]);
  const [illustrationFailed, setIllustrationFailed] = useState<string | null>(null);
  const showIllustration = Boolean(illustrationSrc) && illustrationFailed !== illustrationSrc;

  return (
    <div
      className="learning-object"
      data-layout={showIllustration ? "with-illustration" : "text-only"}
      data-glow={glow}
    >
      {/* The board swings down into place on each new item. Reduced motion
          (via LearnerScene's MotionConfig) keeps only the fade. */}
      <motion.div
        key={itemKey}
        className="learning-object__frame"
        initial={{ opacity: 0, scaleY: 0.72, y: -18 }}
        animate={{ opacity: 1, scaleY: 1, y: 0 }}
        transition={{
          opacity: { duration: 0.25 },
          default: { type: "spring", stiffness: 260, damping: 22, mass: 0.9 },
        }}
      >
        <span className="learning-object__clip" style={{ left: "18%" }} aria-hidden="true" />
        <span className="learning-object__clip" style={{ right: "18%" }} aria-hidden="true" />
        <div className="learning-object__paper">
          {showIllustration && illustrationSrc && (
            <img
              src={illustrationSrc}
              alt=""
              aria-hidden="true"
              decoding="async"
              className="learning-object__illustration"
              onError={() => setIllustrationFailed(illustrationSrc)}
            />
          )}
          <motion.p
            className="learning-object__text"
            data-multiword={words.length > 1}
            style={{ fontSize: fontSizeFor(content, showIllustration) }}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.22 }}
          >
            {/* The visual tokens are aria-hidden; screen readers get the
                content once, as a whole, instead of letter by letter. */}
            <span className="sr-only">{content}</span>
            {words.length === 1 && <span className="learning-object__guides" aria-hidden="true" />}
            {words.map((word) => {
              const wordActive =
                highlight.kind === "all" ||
                (highlight.kind === "token" && highlight.wordIndex === word.index);
              return (
                <span
                  key={word.index}
                  className="lo-word"
                  data-word-index={word.index}
                  aria-hidden="true"
                >
                  {wordActive && (
                    <motion.span
                      className="lo-marker"
                      initial={{ scaleX: 0, opacity: 0.4 }}
                      animate={{ scaleX: 1, opacity: 1 }}
                      transition={{ duration: 0.32, ease: "easeOut" }}
                    />
                  )}
                  {word.letters.map((letter, letterIndex) => {
                    const letterActive =
                      highlight.kind === "token" &&
                      highlight.wordIndex === word.index &&
                      highlight.letterIndex === letterIndex;
                    return (
                      <span
                        key={letterIndex}
                        className="lo-letter"
                        data-letter-index={letterIndex}
                        style={letterActive ? { color: "var(--primary-on-light)" } : undefined}
                      >
                        {letter}
                      </span>
                    );
                  })}
                </span>
              );
            })}
          </motion.p>
        </div>
      </motion.div>
    </div>
  );
}
