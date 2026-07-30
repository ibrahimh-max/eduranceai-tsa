// KaTeX render wrapper — every Math equation in the teaching screen renders
// through this, never as plain text. Uses `renderToString` (not react-katex,
// which isn't installed) with `trust: false` (the default), which KaTeX
// documents as safe against injection even for untrusted input — so this is
// safe to use for student-typed steps as well as authored content.

import { useMemo } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";

interface KatexProps {
  math: string;
  display?: boolean;
  className?: string;
}

export function Katex({ math, display = false, className }: KatexProps) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(math, {
        throwOnError: false,
        displayMode: display,
        strict: "ignore",
      });
    } catch {
      return null;
    }
  }, [math, display]);

  if (html === null) {
    // Malformed input (e.g. a half-typed step) — fall back to plain text
    // rather than crashing the scratchpad.
    return <span className={className}>{math}</span>;
  }

  // KaTeX's own escaped output, trust:false (default) — safe against injection.
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
