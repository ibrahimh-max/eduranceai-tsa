// Learning Canvas — progressively reveals a rich lesson document as the AI
// teacher narrates. Cursor / Notion inspired layout: no floating widgets,
// no emoji-heavy illustrations, just typographic hierarchy and callouts.

import { useEffect, useMemo, useRef } from "react";
import { BookOpen, Info, Lightbulb, Sparkles, StickyNote } from "lucide-react";
import type { CanvasBlock } from "../data/canvas";

interface LearningCanvasProps {
  blocks: CanvasBlock[];
  /** Current narration segment index — every block with revealAt <= this is shown. */
  revealCursor: number;
}

export function LearningCanvas({ blocks, revealCursor }: LearningCanvasProps) {
  const visible = useMemo(
    () => blocks.filter((b) => b.revealAt <= revealCursor),
    [blocks, revealCursor],
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const lastCountRef = useRef(0);
  useEffect(() => {
    if (visible.length > lastCountRef.current) {
      const el = scrollRef.current;
      if (el) {
        // Smooth-scroll the newest block into view.
        requestAnimationFrame(() => {
          el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
        });
      }
    }
    lastCountRef.current = visible.length;
  }, [visible.length]);

  return (
    <div
      ref={scrollRef}
      className="relative h-full overflow-y-auto px-6 py-8 sm:px-10 sm:py-10"
    >
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        {visible.map((block, i) => (
          <BlockView key={`${block.kind}-${i}`} block={block} />
        ))}
        {visible.length < blocks.length && (
          <div className="flex items-center gap-2 pt-4 text-xs font-medium text-muted-foreground">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
            </span>
            AI teacher is writing…
          </div>
        )}
      </div>
    </div>
  );
}

function BlockView({ block }: { block: CanvasBlock }) {
  const wrap = "animate-fade-in";

  switch (block.kind) {
    case "heading":
      return (
        <h1 className={`${wrap} font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl`}>
          {block.text}
        </h1>
      );
    case "subheading":
      return (
        <h2 className={`${wrap} mt-4 font-display text-xl font-bold tracking-tight sm:text-2xl`}>
          {block.text}
        </h2>
      );
    case "paragraph":
      return (
        <p className={`${wrap} text-[15px] leading-relaxed text-foreground/85`}>
          {highlightText(block.text, block.highlights)}
        </p>
      );
    case "callout":
      return <CalloutBlock block={block} />;
    case "formula":
      return (
        <div className={`${wrap} rounded-2xl border border-primary/20 bg-primary/5 p-5`}>
          <div className="text-center font-display text-xl font-bold tracking-wide sm:text-2xl">
            {block.expr}
          </div>
          {block.caption && (
            <div className="mt-2 text-center text-xs text-muted-foreground">
              {block.caption}
            </div>
          )}
        </div>
      );
    case "bullets":
      return (
        <div className={wrap}>
          {block.title && (
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {block.title}
            </div>
          )}
          <ul className="flex flex-col gap-2">
            {block.items.map((item, i) => (
              <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-foreground/85">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      );
    case "keywords":
      return (
        <div className={`${wrap} grid gap-2 sm:grid-cols-2`}>
          {block.items.map((kw) => (
            <div
              key={kw.term}
              className="rounded-2xl border border-border/60 bg-white/60 p-4"
            >
              <div className="text-sm font-bold text-primary">{kw.term}</div>
              <div className="mt-1 text-[13px] leading-relaxed text-foreground/75">
                {kw.def}
              </div>
            </div>
          ))}
        </div>
      );
    case "table":
      return (
        <div className={`${wrap} overflow-hidden rounded-2xl border border-border/60`}>
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <tr>
                {block.headers.map((h) => (
                  <th key={h} className="px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {block.rows.map((row, i) => (
                <tr key={i} className="bg-white/40">
                  {row.map((c, j) => (
                    <td key={j} className="px-4 py-3 text-foreground/85">{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {block.caption && (
            <div className="border-t border-border/60 bg-muted/30 px-4 py-2 text-xs text-muted-foreground">
              {block.caption}
            </div>
          )}
        </div>
      );
    case "diagram":
      return (
        <figure className={`${wrap} overflow-hidden rounded-2xl border border-border/60`}>
          <div className={`relative grid h-52 place-items-center ${block.gradient}`}>
            <span className="rounded-full bg-white/70 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-foreground/70 backdrop-blur">
              {block.label}
            </span>
          </div>
          <figcaption className="border-t border-border/60 bg-white/60 px-4 py-2.5 text-xs text-muted-foreground">
            {block.caption}
          </figcaption>
        </figure>
      );
  }
}

function CalloutBlock({
  block,
}: {
  block: Extract<CanvasBlock, { kind: "callout" }>;
}) {
  const styles = {
    definition: {
      wrap: "border-primary/25 bg-primary/5",
      icon: <BookOpen className="h-4 w-4" />,
      accent: "text-primary",
    },
    tip: {
      wrap: "border-amber-300/50 bg-amber-50/70",
      icon: <Lightbulb className="h-4 w-4" />,
      accent: "text-amber-700",
    },
    example: {
      wrap: "border-emerald-300/50 bg-emerald-50/70",
      icon: <Sparkles className="h-4 w-4" />,
      accent: "text-emerald-700",
    },
    note: {
      wrap: "border-sky-300/50 bg-sky-50/70",
      icon: <StickyNote className="h-4 w-4" />,
      accent: "text-sky-700",
    },
  }[block.variant];

  return (
    <div className={`animate-fade-in rounded-2xl border p-4 ${styles.wrap}`}>
      <div className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${styles.accent}`}>
        {styles.icon}
        {block.title}
      </div>
      <p className="mt-2 text-[15px] leading-relaxed text-foreground/85">
        {block.text}
      </p>
    </div>
  );
}

function highlightText(text: string, highlights?: string[]) {
  if (!highlights?.length) return text;
  const pattern = new RegExp(
    `(${highlights.map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
    "gi",
  );
  const parts = text.split(pattern);
  return parts.map((part, i) =>
    highlights.some((h) => h.toLowerCase() === part.toLowerCase()) ? (
      <mark
        key={i}
        className="rounded bg-primary/15 px-1 py-0.5 font-semibold text-foreground"
      >
        {part}
      </mark>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

// Compact info hint used elsewhere.
export function CanvasHint({ children }: { children: React.ReactNode }) {
  return (
    <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <Info className="h-3 w-3" />
      {children}
    </div>
  );
}
