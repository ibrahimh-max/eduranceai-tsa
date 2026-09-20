// Shared warm, playful background for Reading/Writing/Math practice
// screens — inspired by (not copied from) the /welcome landing page's
// scattered-symbol motif, dialed down significantly (10% opacity, a slow
// float, fixed authored positions, no runtime randomness) so it never
// competes with the letter/number card itself. See
// docs/PRACTICE_SCREEN_REDESIGN.md for the investigation and rationale.
//
// Rendered `fixed inset-0 -z-10` inside each of the three routes' own
// returned JSX — never inside AppLayout and never touching `body`'s own
// background, so every other screen in the app is unaffected.

interface SymbolPosition {
  top: string;
  left?: string;
  right?: string;
  rotate: number;
  size: string;
}

const POSITIONS: readonly SymbolPosition[] = [
  { top: "6%", left: "4%", rotate: -12, size: "6rem" },
  { top: "10%", right: "6%", rotate: 10, size: "5rem" },
  { top: "64%", left: "3%", rotate: 8, size: "5.5rem" },
  { top: "72%", right: "5%", rotate: -8, size: "6.5rem" },
  { top: "40%", left: "50%", rotate: 5, size: "4.5rem" },
];

export function PracticeBackdrop({ symbols }: { symbols: readonly string[] }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      style={{ background: "var(--gradient-practice-bg)" }}
    >
      {POSITIONS.map((pos, i) => (
        <span
          key={i}
          className="animate-float-slow absolute select-none font-display font-extrabold"
          style={{
            top: pos.top,
            left: pos.left,
            right: pos.right,
            fontSize: pos.size,
            transform: `rotate(${pos.rotate}deg)`,
            color: i % 2 === 0 ? "var(--mint)" : "var(--coin)",
            opacity: 0.1,
            animationDelay: `${i * 0.6}s`,
          }}
        >
          {symbols[i % symbols.length]}
        </span>
      ))}
    </div>
  );
}
