// Learning Canvas — the document that writes itself while the AI teacher
// narrates. This is the primary surface of the app. Design priorities:
// generous whitespace, editorial typography, and a document that never
// feels empty — a soft "composing" pulse appears while the next block is
// being written so the page keeps its rhythm.
//
// Cursor / Notion / long-form editorial inspired. No cartoon illustrations.

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ImageIcon,
  Info,
  Lightbulb,
  ListChecks,
  Quote,
  Sparkles,
  StickyNote,
} from "lucide-react";
import type { CanvasBlock } from "../data/canvas";

interface LearningCanvasProps {
  blocks: CanvasBlock[];
  /** Current narration segment index — every block with revealAt <= this is shown. */
  revealCursor: number;
}

interface Section {
  id: string;
  title: string;
  level: "chapter" | "section";
  revealAt: number;
  blockIndex: number;
}

export function LearningCanvas({ blocks, revealCursor }: LearningCanvasProps) {
  // Which blocks are currently visible on the page.
  const visible = useMemo(
    () => blocks.filter((b) => b.revealAt <= revealCursor),
    [blocks, revealCursor],
  );

  // Blocks written on the very latest narration tick — those get the "just
  // written" emphasis until the cursor advances again.
  const justWrittenAt = revealCursor;

  // Sections (headings + subheadings) drive the left timeline rail.
  const sections = useMemo<Section[]>(() => {
    const out: Section[] = [];
    blocks.forEach((b, i) => {
      if (b.kind === "heading") {
        out.push({
          id: `sec-${i}`,
          title: b.text,
          level: "chapter",
          revealAt: b.revealAt,
          blockIndex: i,
        });
      } else if (b.kind === "subheading") {
        out.push({
          id: `sec-${i}`,
          title: b.text,
          level: "section",
          revealAt: b.revealAt,
          blockIndex: i,
        });
      }
    });
    return out;
  }, [blocks]);

  const activeSection = useMemo(() => {
    let s: Section | undefined;
    for (const cand of sections) {
      if (cand.revealAt <= revealCursor) s = cand;
    }
    return s;
  }, [sections, revealCursor]);

  // ---- Scroll tracking -----------------------------------------------------
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastCountRef = useRef(0);
  const [readingPct, setReadingPct] = useState(0);
  const [showScrollHint, setShowScrollHint] = useState(false);

  useEffect(() => {
    if (visible.length > lastCountRef.current) {
      const el = scrollRef.current;
      if (el) {
        requestAnimationFrame(() => {
          el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
        });
      }
    }
    lastCountRef.current = visible.length;
  }, [visible.length]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const max = el.scrollHeight - el.clientHeight;
      const pct = max > 0 ? Math.min(100, Math.max(0, (el.scrollTop / max) * 100)) : 100;
      setReadingPct(pct);
      // Show a "jump to latest" hint if the reader has scrolled well above bottom.
      setShowScrollHint(el.scrollHeight - el.scrollTop - el.clientHeight > 320);
    };
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [visible.length]);

  const jumpToLatest = () => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  };

  const isComposing = visible.length < blocks.length;
  const totalPct = Math.round((visible.length / Math.max(1, blocks.length)) * 100);

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-gradient-to-b from-white/50 via-white/20 to-transparent">
      {/* Sticky reading progress + section chip */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-0">
        <div className="relative h-0.5 w-full bg-transparent">
          <div
            className="h-full bg-primary/80 transition-[width] duration-300"
            style={{ width: `${readingPct}%` }}
          />
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1">
        {/* Left timeline rail — sections only. */}
        <aside className="hidden shrink-0 pl-6 pr-2 pt-24 xl:block">
          <div className="sticky top-24 max-w-[180px]">
            <div className="mb-3 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              On this page
            </div>
            <ol className="relative space-y-1 border-l border-border/60 pl-4">
              {sections.map((s) => {
                const reached = s.revealAt <= revealCursor;
                const active = activeSection?.id === s.id;
                return (
                  <li key={s.id} className="relative">
                    <span
                      className={`absolute -left-[18px] top-1.5 grid h-2.5 w-2.5 place-items-center rounded-full ring-4 transition-colors ${
                        active
                          ? "bg-primary ring-primary/20"
                          : reached
                            ? "bg-primary/70 ring-transparent"
                            : "bg-muted-foreground/30 ring-transparent"
                      }`}
                    />
                    <div
                      className={`py-1 text-[12px] leading-snug transition-colors ${
                        active
                          ? "font-bold text-foreground"
                          : reached
                            ? "font-medium text-foreground/70"
                            : "text-muted-foreground/60"
                      } ${s.level === "section" ? "pl-3" : ""}`}
                    >
                      {s.title}
                    </div>
                  </li>
                );
              })}
            </ol>
            <div className="mt-6 rounded-xl border border-border/60 bg-white/50 p-3">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                <span>Progress</span>
                <span className="tabular-nums text-foreground/70">{totalPct}%</span>
              </div>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-300"
                  style={{ width: `${totalPct}%` }}
                />
              </div>
            </div>
          </div>
        </aside>

        {/* Reading column */}
        <div
          ref={scrollRef}
          className="min-h-0 flex-1 overflow-y-auto px-5 pb-20 pt-8 sm:px-10 sm:pt-12 lg:px-14 lg:pt-14"
        >
          <article className="mx-auto flex max-w-[720px] flex-col gap-7 sm:gap-8">
            {visible.map((block, i) => (
              <BlockView
                key={`${i}-${block.kind}`}
                block={block}
                isFresh={block.revealAt === justWrittenAt}
              />
            ))}

            {isComposing && <ComposingIndicator />}

            {!isComposing && (
              <div className="mt-6 flex items-center gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-5 py-4">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="text-sm">
                  <div className="font-bold text-foreground">Lesson complete</div>
                  <div className="text-muted-foreground">
                    Scroll back anytime to revisit any section — the document stays with you.
                  </div>
                </div>
              </div>
            )}
          </article>
        </div>

        {/* Jump-to-latest floating pill */}
        {showScrollHint && (
          <button
            onClick={jumpToLatest}
            className="animate-fade-in absolute bottom-6 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-2 rounded-full border border-border/60 bg-white/90 px-4 py-2 text-xs font-bold shadow-lg backdrop-blur transition-colors hover:bg-white"
          >
            Jump to latest
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Block renderers
// ---------------------------------------------------------------------------

function BlockView({ block, isFresh }: { block: CanvasBlock; isFresh: boolean }) {
  // A subtle "just written" cue: a soft ring pulses on freshly revealed
  // blocks until the next narration segment arrives.
  const fresh = isFresh
    ? "relative before:absolute before:-left-4 before:top-1 before:h-[calc(100%-8px)] before:w-0.5 before:rounded-full before:bg-primary/60 before:animate-pulse"
    : "";
  const wrap = `animate-slide-up ${fresh}`;

  switch (block.kind) {
    case "heading":
      return (
        <header className={`${wrap} pb-2`}>
          {block.eyebrow && (
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
              <Sparkles className="h-3 w-3" />
              {block.eyebrow}
            </div>
          )}
          <h1 className="font-display text-[34px] font-extrabold leading-[1.1] tracking-tight text-foreground sm:text-[42px]">
            {block.text}
          </h1>
        </header>
      );

    case "subheading":
      return (
        <div className={`${wrap} mt-4 flex items-center gap-3 pt-2`}>
          <div className="h-px flex-1 bg-border/60" />
          <h2 className="font-display text-[13px] font-bold uppercase tracking-[0.22em] text-muted-foreground">
            {block.text}
          </h2>
          <div className="h-px flex-1 bg-border/60" />
        </div>
      );

    case "paragraph":
      return (
        <p
          className={`${wrap} text-[17px] leading-[1.75] text-foreground/85 sm:text-[18px]`}
        >
          {highlightText(block.text, block.highlights)}
        </p>
      );

    case "definition":
      return (
        <aside
          className={`${wrap} rounded-2xl border border-primary/25 bg-primary/[0.06] p-5 sm:p-6`}
        >
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
            <BookOpen className="h-3.5 w-3.5" />
            Definition
          </div>
          <div className="mt-2 font-display text-xl font-bold text-foreground">
            {block.term}
          </div>
          <p className="mt-2 text-[16px] leading-[1.7] text-foreground/85">
            {block.text}
          </p>
        </aside>
      );

    case "example":
      return (
        <aside
          className={`${wrap} rounded-2xl border border-emerald-300/60 bg-emerald-50/70 p-5 sm:p-6`}
        >
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-700">
            <Quote className="h-3.5 w-3.5" />
            {block.title ?? "Example"}
          </div>
          <p className="mt-2 text-[16px] leading-[1.7] text-foreground/85">
            {block.text}
          </p>
        </aside>
      );

    case "takeaway":
      return (
        <div
          className={`${wrap} rounded-2xl border-l-4 border-primary bg-white/70 py-4 pl-5 pr-4 sm:pl-6`}
        >
          <div className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            Key takeaway
          </div>
          <p className="font-display text-[19px] font-bold leading-snug text-foreground sm:text-[21px]">
            {block.text}
          </p>
        </div>
      );

    case "callout":
      return <CalloutBlock block={block} wrap={wrap} />;

    case "formula":
      return (
        <div
          className={`${wrap} rounded-2xl border border-primary/20 bg-white/80 p-6 shadow-sm`}
        >
          <div className="text-center font-mono text-[22px] font-bold tracking-wide text-foreground sm:text-[26px]">
            {block.expr}
          </div>
          {block.caption && (
            <div className="mt-3 text-center text-xs italic text-muted-foreground">
              {block.caption}
            </div>
          )}
        </div>
      );

    case "bullets":
      return (
        <div className={wrap}>
          {block.title && (
            <div className="mb-3 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              {block.title}
            </div>
          )}
          <ul className="flex flex-col gap-2.5">
            {block.items.map((item, i) => (
              <li
                key={i}
                className="flex gap-3 text-[16px] leading-[1.7] text-foreground/85"
              >
                <span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      );

    case "keywords":
      return (
        <div className={`${wrap} grid gap-3 sm:grid-cols-2`}>
          {block.items.map((kw) => (
            <div
              key={kw.term}
              className="rounded-2xl border border-border/60 bg-white/70 p-4"
            >
              <div className="text-[13px] font-bold text-primary">{kw.term}</div>
              <div className="mt-1 text-[14px] leading-relaxed text-foreground/75">
                {kw.def}
              </div>
            </div>
          ))}
        </div>
      );

    case "table":
      return (
        <figure className={`${wrap} overflow-hidden rounded-2xl border border-border/60`}>
          <table className="w-full text-left text-[15px]">
            <thead className="bg-muted/40 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              <tr>
                {block.headers.map((h) => (
                  <th key={h} className="px-4 py-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {block.rows.map((row, i) => (
                <tr key={i} className="bg-white/60">
                  {row.map((c, j) => (
                    <td key={j} className="px-4 py-3 text-foreground/85">
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {block.caption && (
            <figcaption className="border-t border-border/60 bg-muted/20 px-4 py-2.5 text-xs italic text-muted-foreground">
              {block.caption}
            </figcaption>
          )}
        </figure>
      );

    case "diagram":
      return (
        <figure className={`${wrap} overflow-hidden rounded-2xl border border-border/60`}>
          <div className={`relative grid h-56 place-items-center ${block.gradient}`}>
            <span className="rounded-full bg-white/80 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-foreground/70 backdrop-blur">
              {block.label}
            </span>
          </div>
          <figcaption className="border-t border-border/60 bg-white/60 px-4 py-2.5 text-[13px] italic text-muted-foreground">
            {block.caption}
          </figcaption>
        </figure>
      );

    case "image":
      return (
        <figure className={`${wrap} overflow-hidden rounded-2xl border border-border/60`}>
          <div
            className={`relative grid h-64 place-items-center sm:h-72 ${block.gradient}`}
            role="img"
            aria-label={block.alt}
          >
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/80 shadow-sm backdrop-blur">
              <ImageIcon className="h-6 w-6 text-foreground/50" />
            </div>
            {block.badge && (
              <span className="absolute left-3 top-3 rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-foreground/70 backdrop-blur">
                {block.badge}
              </span>
            )}
          </div>
          <figcaption className="border-t border-border/60 bg-white/60 px-4 py-3 text-[13px] italic text-muted-foreground">
            {block.caption}
          </figcaption>
        </figure>
      );

    case "summary":
      return (
        <section
          className={`${wrap} rounded-2xl border border-border/60 bg-gradient-to-br from-primary/10 via-white/60 to-white/40 p-6 sm:p-7`}
        >
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
            <ListChecks className="h-3.5 w-3.5" />
            Summary
          </div>
          <h3 className="mt-2 font-display text-xl font-bold text-foreground">
            {block.title ?? "What you've learned"}
          </h3>
          <ul className="mt-4 flex flex-col gap-2.5">
            {block.items.map((item, i) => (
              <li
                key={i}
                className="flex gap-3 text-[15px] leading-relaxed text-foreground/85"
              >
                <span className="mt-[3px] grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/15 text-[11px] font-bold text-primary">
                  {i + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      );
  }
}

function CalloutBlock({
  block,
  wrap,
}: {
  block: Extract<CanvasBlock, { kind: "callout" }>;
  wrap: string;
}) {
  const styles = {
    tip: {
      ring: "border-amber-300/60 bg-amber-50/70",
      icon: <Lightbulb className="h-3.5 w-3.5" />,
      accent: "text-amber-700",
      label: "Tip",
    },
    note: {
      ring: "border-sky-300/60 bg-sky-50/70",
      icon: <StickyNote className="h-3.5 w-3.5" />,
      accent: "text-sky-700",
      label: "Note",
    },
  }[block.variant];

  return (
    <aside className={`${wrap} rounded-2xl border p-5 sm:p-6 ${styles.ring}`}>
      <div
        className={`flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] ${styles.accent}`}
      >
        {styles.icon}
        {block.title || styles.label}
      </div>
      <p className="mt-2 text-[16px] leading-[1.7] text-foreground/85">{block.text}</p>
    </aside>
  );
}

function ComposingIndicator() {
  return (
    <div className="animate-fade-in mt-2 space-y-3" aria-live="polite">
      <div className="flex items-center gap-2 text-[12px] font-semibold text-muted-foreground">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/50" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
        </span>
        AI teacher is writing…
      </div>
      <div className="space-y-2.5">
        <div className="h-3 w-2/3 animate-pulse rounded-full bg-muted/70" />
        <div className="h-3 w-11/12 animate-pulse rounded-full bg-muted/70" />
        <div className="h-3 w-4/5 animate-pulse rounded-full bg-muted/70" />
      </div>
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
