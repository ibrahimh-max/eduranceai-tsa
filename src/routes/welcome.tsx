import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { LandingNav } from "@/components/landing/LandingNav";
import { LandingAudioRouteLifecycle } from "@/components/landing/LandingAudioRouteLifecycle";
import { SplineHero } from "@/components/landing/SplineHero";
import { CustomCursor } from "@/components/ui/custom-cursor";
import { EntryScreen } from "@/components/landing/EntryScreen";
import { landingAudio } from "@/lib/landing-audio";
import {
  LearningLoop,
  ProgressExperience,
  ReadingExperience,
  LandingFinale,
} from "@/components/landing/LearningSections";

export const Route = createFileRoute("/welcome")({
  head: () => ({
    meta: [
      { title: "Edurance AI — A small spark. An extraordinary mind." },
      {
        name: "description",
        content:
          "A personal path to confident learning. Explore the Edurance learning lab, from first words to Grade 10.",
      },
    ],
    links: [
      { rel: "icon", type: "image/png", sizes: "128x128", href: "/favicon.png?v=cap-only" },
      { rel: "preload", as: "image", href: "/robot-violin-sprites.png" },
    ],
  }),
  component: Welcome,
});

function Welcome() {
  const [entered, setEntered] = useState(
    () => typeof window !== "undefined" && landingAudio().status().welcomeState !== "pending",
  );
  const justEntered = useRef(false);
  useEffect(() => {
    if (entered && justEntered.current) {
      justEntered.current = false;
      document.getElementById("hero-title")?.focus({ preventScroll: true });
    }
  }, [entered]);
  const enter = (withMusic: boolean) => {
    const audio = landingAudio();
    if (!withMusic) audio.setEnabled(false);
    audio.chooseWelcome(withMusic);
    justEntered.current = true;
    setEntered(true);
  };
  return (
    <div className="edu-welcome min-h-screen overflow-x-hidden">
      <LandingAudioRouteLifecycle />
      <CustomCursor />
      {!entered ? (
        <EntryScreen onEnter={enter} />
      ) : (
        <>
          <LandingNav />
          <main id="main-content">
            <SplineHero />
            <LearningLoop />
            <FeatureBooks />
            <ProgressExperience />
            <ReadingExperience />
          </main>
          <LandingFinale />
        </>
      )}
    </div>
  );
}

const BOOKS = [
  {
    title: "Chapter-wise Diagnosis",
    spine: "Chapter-wise Diagnosis",
    color: "ink",
    number: "01",
    lead: "See exactly which chapters your child understands and where the gaps begin.",
    paragraphs: [
      "Instead of giving only a total score, Edurance breaks performance down chapter by chapter so parents and students can see what has actually been mastered and what still needs work.",
    ],
    ending: "Know exactly where learning stands.",
  },
  {
    title: "Root-Cause Analysis",
    spine: "Root-Cause Analysis",
    color: "forest",
    number: "02",
    lead: "Find the earlier learning gap causing today's difficulty.",
    paragraphs: [
      "Edurance doesn't stop at identifying the question a student got wrong. It traces the problem backwards to the prerequisite concept that may be missing.",
    ],
    ending: "Fix the cause, not just the mistake.",
  },
  {
    title: "Personalised Roadmap",
    spine: "Personalised Roadmap",
    color: "cream",
    number: "03",
    lead: "A learning plan organised around what unlocks the most progress next.",
    paragraphs: [
      "Edurance prioritises concepts and creates a path from foundational gaps to current-grade learning instead of forcing every student through the same sequence.",
    ],
    ending: "Every next step has a reason.",
  },
  {
    title: "Teaching Built for the Subject",
    spine: "Subject-specific Learning",
    color: "wine",
    number: "04",
    lead: "Different subjects require different ways of understanding.",
    paragraphs: [
      "Maths can use step-by-step working.",
      "Science can use visual explanations.",
      "Social Studies can use relationships, timelines and concept structures.",
      "Edurance adapts the learning experience to the nature of the subject instead of presenting everything in one generic format.",
    ],
    ending: "",
  },
  {
    title: "Weekly Progress Check",
    spine: "Weekly Progress",
    color: "navy",
    number: "05",
    lead: "See whether the learning gap is actually closing.",
    paragraphs: [
      "Short reassessments compare previous understanding with current understanding concept by concept, allowing students and parents to see measurable progress.",
    ],
    ending: "Not activity. Actual improvement.",
  },
] as const;

type Book = (typeof BOOKS)[number];

function BookObject({ book, open, id }: { book: Book; open: boolean; id: string }) {
  return (
    <div className={`edu-volume edu-volume--${book.color} ${open ? "is-open" : ""}`}>
      <div className="edu-volume__back" aria-hidden="true" />
      <div className="edu-volume__edges" aria-hidden="true" />
      <div className="edu-volume__spine" aria-hidden="true">
        <span>{book.number}</span>
        <strong>{book.spine}</strong>
        <span>EDURANCE AI</span>
      </div>
      <div
        className="edu-volume__paper"
        id={id}
        role="region"
        aria-label={book.title}
        aria-hidden={!open}
      >
        <div className="edu-volume__content">
          <div className="edu-volume__folio">
            <span>{book.number} / 05</span>
            <span>EDURANCE AI</span>
          </div>
          <h3>{book.title}</h3>
          <p className="edu-volume__lead">{book.lead}</p>
          <div className="edu-volume__body">
            {book.paragraphs.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
          {book.ending && <p className="edu-volume__ending">{book.ending}</p>}
          <span className="edu-volume__page-number" aria-hidden="true">
            {book.number}
          </span>
        </div>
      </div>
      <div className="edu-volume__cover" aria-hidden="true">
        <div className="edu-volume__cover-front">
          <span className="edu-volume__imprint">
            EDURANCE AI <span>LEARNING SERIES</span>
          </span>
          <span className="edu-volume__cover-number">{book.number}</span>
          <strong>{book.title}</strong>
          <span className="edu-volume__cover-foot">
            THE LEARNING COLLECTION <span>{book.number} / 05</span>
          </span>
        </div>
        <div className="edu-volume__cover-inside">
          <span>EDURANCE AI</span>
          <span className="edu-volume__seal">E</span>
          <span>
            Built around the way
            <br />
            your child learns.
          </span>
        </div>
      </div>
    </div>
  );
}

/** Scoped, dependency-free disclosure collection. Hover is a preview; clicks pin it. */
export function FeatureBooks() {
  const id = useId();
  const [hovered, setHovered] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const desktopButtons = useRef<Array<HTMLButtonElement | null>>([]);
  const mobileButtons = useRef<Array<HTMLButtonElement | null>>([]);
  const active = hovered ?? selected;
  const close = () => {
    setHovered(null);
    setSelected(null);
  };
  const toggle = (index: number) => {
    setHovered(null);
    setSelected((current) => (current === index ? null : index));
  };

  return (
    <section
      className="edu-library"
      id="features"
      aria-labelledby={`${id}-heading`}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          close();
          event.stopPropagation();
        }
      }}
    >
      <div className="edu-library__heading">
        <div>
          <p className="edu-library__eyebrow">02 / THE LEARNING COLLECTION</p>
          <h2 id={`${id}-heading`}>
            Built around the way
            <br />
            <em>your child learns.</em>
          </h2>
        </div>
        <p className="edu-library__hint">
          <span className="edu-library__desktop-hint">
            Five volumes. One learning journey.
            <br />
            Hover to explore. Click to keep open.
          </span>
          <span className="edu-library__touch-hint">
            Five volumes. One learning journey.
            <br />
            Slide the shelf. Tap a book to open.
          </span>
        </p>
      </div>

      <div
        className="edu-library__desktop"
        onPointerLeave={() => setHovered(null)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) close();
        }}
      >
        <div className={`edu-library__shelf ${active !== null ? "has-active" : ""}`}>
          {BOOKS.map((book, index) => {
            let position = (index - 2) * 174;
            if (active !== null) {
              const center = 100 + (active - 2) * 95;
              position =
                index === active
                  ? center
                  : index < active
                    ? center - 390 - (active - index - 1) * 105
                    : center + 270 + (index - active - 1) * 105;
            }
            return (
              <div
                key={book.number}
                className={`edu-library__slot ${index === active ? "is-active" : ""}`}
                style={
                  {
                    "--position": `${position}px`,
                    "--book-height": `${[440, 464, 452, 464, 440][index]}px`,
                  } as CSSProperties
                }
              >
                <BookObject book={book} open={active === index} id={`${id}-desktop-${index}`} />
                <button
                  ref={(element) => {
                    desktopButtons.current[index] = element;
                  }}
                  type="button"
                  className="edu-library__book-control"
                  aria-label={`${selected === index ? "Close" : "Open"} ${book.title}`}
                  aria-expanded={active === index}
                  aria-controls={`${id}-desktop-${index}`}
                  onPointerEnter={(event) => {
                    if (
                      event.pointerType === "mouse" &&
                      window.matchMedia("(hover: hover)").matches
                    )
                      setHovered(index);
                  }}
                  onClick={() => toggle(index)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                      event.preventDefault();
                      desktopButtons.current[
                        (index + (event.key === "ArrowRight" ? 1 : 4)) % 5
                      ]?.focus();
                    }
                  }}
                >
                  <span className="edu-library__sr-only">{book.title}</span>
                </button>
              </div>
            );
          })}
          <div className="edu-library__ledge" aria-hidden="true" />
        </div>
        <div className="edu-library__caption">
          <span>THE LEARNING COLLECTION</span>
          <span>VOLUMES 01—05</span>
        </div>
      </div>

      <div className="edu-library__touch">
        <div className="edu-library__rail" aria-label="Choose a learning volume">
          {BOOKS.map((book, index) => (
            <button
              key={book.number}
              type="button"
              ref={(element) => {
                mobileButtons.current[index] = element;
              }}
              className={`edu-library__mini edu-volume--${book.color}`}
              aria-expanded={selected === index}
              aria-controls={`${id}-touch-reader`}
              aria-label={`${selected === index ? "Close" : "Open"} ${book.title}`}
              onClick={() => toggle(index)}
            >
              <span>{book.number}</span>
              <strong>{book.spine}</strong>
              <span>EDURANCE AI</span>
            </button>
          ))}
        </div>
        <div
          className={`edu-library__reader ${selected !== null ? "has-selection" : ""}`}
          id={`${id}-touch-reader`}
        >
          {BOOKS.map((book, index) => (
            <div
              key={book.number}
              className={`edu-library__reading-volume ${selected === index ? "is-selected" : ""}`}
              aria-hidden={selected !== index}
            >
              <BookObject book={book} open={selected === index} id={`${id}-touch-${index}`} />
            </div>
          ))}
          {selected === null ? (
            <p className="edu-library__reader-hint">
              A clearer picture of learning.
              <br />
              <span>Choose a volume above to begin.</span>
            </p>
          ) : (
            <button
              type="button"
              className="edu-library__close"
              onClick={() => {
                const previous = selected;
                close();
                mobileButtons.current[previous]?.focus({ preventScroll: true });
              }}
            >
              Close book <span aria-hidden="true">×</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
