import { useState } from "react";
import { ArrowUpRight, ArrowRight, Check, CornerDownRight, RotateCcw } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { HoverAction } from "./HoverAction";
import { InteractiveHoverButton } from "@/components/ui/interactive-hover-button";
import { EduMascot, type EduExpression } from "./EduMascot";
import { ONBOARDING_ENTRY_PATH } from "@/modules/onboarding/flow";

const STEPS = [
  {
    name: "Diagnose",
    title: "Find the first missing piece.",
    copy: "The question they got wrong is a clue. Trace it back to the foundational concept that needs attention.",
    note: "A total score can hide the most useful detail.",
  },
  {
    name: "Prescribe",
    title: "Make the next step the right one.",
    copy: "Build a path around what unlocks understanding next. Start with the foundation, then move towards the current chapter.",
    note: "A personal sequence. A manageable starting point.",
  },
  {
    name: "Teach",
    title: "Let understanding click.",
    copy: "A small, focused lesson connects a missing concept to something your child can already understand.",
    note: "Try the sample question. See the reasoning.",
  },
  {
    name: "Improve",
    title: "Come back. See what changed.",
    copy: "A short reassessment makes progress visible, concept by concept. What still needs work becomes the next starting point.",
    note: "The end of one loop is the start of the next.",
  },
] as const;

function ConceptMap() {
  return (
    <div className="lab-concept-map">
      <div className="lab-panel-meta">
        <span>CONCEPT CONNECTIONS</span>
        <span>GRADE 8 / MATHS</span>
      </div>
      <svg
        viewBox="0 0 560 285"
        role="img"
        aria-label="Fractions are a foundation for ratios, which support algebra. Fractions are the sample starting gap."
      >
        <defs>
          <linearGradient id="concept-line">
            <stop stopColor="#16a286" />
            <stop offset="1" stopColor="#16a286" stopOpacity=".25" />
          </linearGradient>
        </defs>
        <path d="M95 180 C150 180 162 95 260 95 S390 180 465 180" className="lab-map-path" />
        <path d="M95 180 C150 180 162 95 260 95 S390 180 465 180" className="lab-map-signal" />
        <circle cx="95" cy="180" r="43" fill="#16a28608" stroke="#16a28635" />
        <circle cx="95" cy="180" r="27" fill="#050706" stroke="#16a286" />
        <text x="95" y="187" textAnchor="middle" className="lab-map-symbol">
          ½
        </text>
        <circle cx="260" cy="95" r="27" fill="#050706" stroke="#16a286" />
        <text x="260" y="103" textAnchor="middle" className="lab-map-symbol">
          :
        </text>
        <circle cx="465" cy="180" r="27" fill="#050706" stroke="#16a286" />
        <text x="465" y="187" textAnchor="middle" className="lab-map-symbol">
          x
        </text>
        <text x="95" y="249" textAnchor="middle" className="lab-map-label">
          Fractions
        </text>
        <text x="260" y="155" textAnchor="middle" className="lab-map-label">
          Ratios
        </text>
        <text x="465" y="249" textAnchor="middle" className="lab-map-label">
          Algebra
        </text>
        <text x="95" y="110" textAnchor="middle" className="lab-map-tag">
          START HERE
        </text>
        <text x="260" y="38" textAnchor="middle" className="lab-map-tag muted">
          CONNECT
        </text>
        <text x="465" y="110" textAnchor="middle" className="lab-map-tag muted">
          UNLOCK
        </text>
      </svg>
      <div className="lab-panel-foot">
        <span className="lab-status-dot" /> A gap in fractions can make algebra feel harder.
      </div>
    </div>
  );
}

export function LearningLoop() {
  const [step, setStep] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const item = STEPS[step];
  const expression: EduExpression =
    step === 0
      ? "thinking"
      : step === 1
        ? "studying"
        : step === 3
          ? "encouraging"
          : answer === null
            ? "practicing"
            : answer === "¾"
              ? "applauding"
              : "idea";
  return (
    <section id="how-it-works" className="lab-section lab-loop">
      <div className="lab-section-label">
        <span>01 / THE LEARNING LOOP</span>
        <span>UNDERSTAND. CONNECT. GROW.</span>
      </div>
      <div className="lab-section-heading">
        <h2>
          Potential isn’t a score.
          <br />
          <em>It’s a starting point.</em>
        </h2>
        <p>
          Go inside the process.
          <br />
          Four connected steps. One personal path.
        </p>
      </div>
      <div className="lab-step-selector" aria-label="Explore the four learning steps">
        {STEPS.map((s, i) => (
          <button
            type="button"
            key={s.name}
            aria-pressed={i === step}
            aria-controls="learning-step"
            data-edu-sound="action"
            onClick={() => setStep(i)}
          >
            <span>0{i + 1}</span>
            <strong>{s.name}</strong>
            <ArrowUpRight size={18} />
          </button>
        ))}
      </div>
      <div className="lab-loop-stage" id="learning-step">
        <div className="lab-step-story" aria-live="polite">
          <span className="lab-step-number">0{step + 1}</span>
          <h3>{item.title}</h3>
          <p>{item.copy}</p>
          <div className="lab-step-note lab-step-note--edu">
            <EduMascot expression={expression} />
            <div>
              <span className="edu-guide-label">EDU / YOUR LEARNING COMPANION</span>
              <span>{item.note}</span>
            </div>
          </div>
          <InteractiveHoverButton
            className="lab-hover-action lab-hover-action--step"
            data-edu-sound="action"
            onClick={() => setStep((step + 1) % 4)}
            text={step === 3 ? "Explore again" : "Next: " + STEPS[(step + 1) % 4].name}
          />
        </div>
        <div className="lab-demo-panel">
          {step === 0 && <ConceptMap />}
          {step === 1 && (
            <div className="lab-roadmap">
              <div className="lab-panel-meta">
                <span>YOUR NEXT CONNECTIONS</span>
                <span>SAMPLE PATH</span>
              </div>
              <h4>
                Build the foundation.
                <br />
                Then build on it.
              </h4>
              <ol>
                {[
                  {
                    title: "Understand fractions",
                    sub: "Parts, wholes and equivalent values",
                    time: "START HERE",
                  },
                  {
                    title: "Connect fractions to ratios",
                    sub: "Compare quantities with confidence",
                    time: "UP NEXT",
                  },
                  {
                    title: "Return to algebra",
                    sub: "Use the foundation in a new context",
                    time: "YOUR GOAL",
                  },
                ].map((t, i) => (
                  <li key={t.title}>
                    <span>0{i + 1}</span>
                    <div>
                      <b>{t.title}</b>
                      <p>{t.sub}</p>
                    </div>
                    <small>{t.time}</small>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {step === 2 && (
            <div className="lab-lesson">
              <div className="lab-panel-meta">
                <span>A MOMENT OF UNDERSTANDING</span>
                <span>TRY IT</span>
              </div>
              <p>Same-sized pieces. How many altogether?</p>
              <div className="lab-equation">
                ½ <span>+</span> ¼ <span>=</span> <em>?</em>
              </div>
              <div className="lab-answer-options">
                {["¾", "²⁄₆", "¼"].map((option) => (
                  <button
                    type="button"
                    data-edu-sound="action"
                    aria-pressed={answer === option}
                    className={
                      answer === option ? (option === "¾" ? "is-correct" : "is-try-again") : ""
                    }
                    onClick={() => setAnswer(option)}
                    key={option}
                  >
                    {option}
                  </button>
                ))}
              </div>
              <p className="lab-lesson-feedback" role="status">
                {answer === null
                  ? "Choose an answer to reveal the connection."
                  : answer === "¾"
                    ? "Exactly. ½ is ²⁄₄, so ²⁄₄ + ¼ = ¾. Same denominator, add the numerators."
                    : "Start with equal pieces: rewrite ½ as ²⁄₄. Now add one more quarter. Try again."}
              </p>
            </div>
          )}
          {step === 3 && (
            <div className="lab-result">
              <div className="lab-panel-meta">
                <span>THE CONNECTION IS STRONGER</span>
                <span>SAMPLE REASSESSMENT</span>
              </div>
              <div className="lab-result-score">
                <span>
                  40<small>%</small>
                </span>
                <ArrowRight size={25} />
                <strong>
                  75<small>%</small>
                </strong>
              </div>
              <p>Understanding of fractions</p>
              <div className="lab-result-meter">
                <span style={{ width: "75%" }} />
              </div>
              <div className="lab-panel-foot">
                <Check size={15} /> A clearer foundation. Ready for the next connection.
              </div>
            </div>
          )}
          <span className="lab-sample-disclosure">
            ILLUSTRATIVE WALKTHROUGH · NOT A STUDENT ASSESSMENT
          </span>
        </div>
      </div>
    </section>
  );
}

const WEEKS = [
  [40, 25, 30],
  [48, 36, 42],
  [61, 47, 55],
  [75, 60, 68],
];
const CONCEPTS = [
  { name: "Fractions", color: "#16a286" },
  { name: "Linear equations", color: "#16a286" },
  { name: "Polynomials", color: "#16a286" },
];
export function ProgressExperience() {
  const [week, setWeek] = useState(3);
  return (
    <section className="lab-section lab-progress" id="progress">
      <div className="lab-section-label">
        <span>03 / EVIDENCE OF UNDERSTANDING</span>
        <span>SMALL WINS. VISIBLE CHANGE.</span>
      </div>
      <div className="lab-progress-layout">
        <div>
          <h2>
            Confidence grows
            <br />
            <em>with evidence.</em>
          </h2>
          <p className="lab-section-copy">
            See what changed, what clicked, and where to go next. A weekly view gives your child—and
            their teacher—a clearer picture.
          </p>
          <div className="lab-progress-big">
            <strong>+{WEEKS[week][0] - 40}</strong>
            <span>
              percentage points
              <br />
              in fractions · sample journey
            </span>
          </div>
          <p className="lab-chart-hint">
            <CornerDownRight size={15} /> Move through the weeks to see the change.
          </p>
        </div>
        <div className="lab-progress-chart">
          <div className="lab-panel-meta">
            <span>A LEARNING JOURNEY</span>
            <span>ILLUSTRATIVE DATA</span>
          </div>
          <svg
            viewBox="0 0 600 260"
            role="img"
            aria-label={`Sample week ${week}: fractions ${WEEKS[week][0]} percent, linear equations ${WEEKS[week][1]} percent, polynomials ${WEEKS[week][2]} percent.`}
          >
            {[0, 25, 50, 75, 100].map((n) => (
              <g key={n}>
                <line x1="38" x2="560" y1={220 - n * 1.8} y2={220 - n * 1.8} stroke="#ffffff0d" />
                <text x="0" y={224 - n * 1.8} className="lab-chart-label">
                  {n}
                </text>
              </g>
            ))}
            {CONCEPTS.map((c, j) => (
              <g key={c.name}>
                <polyline
                  fill="none"
                  stroke={c.color}
                  strokeWidth="2.5"
                  opacity=".23"
                  points={WEEKS.map((w, i) => `${45 + i * 165},${220 - w[j] * 1.8}`).join(" ")}
                />
                <polyline
                  fill="none"
                  stroke={c.color}
                  strokeWidth="2.5"
                  points={WEEKS.slice(0, week + 1)
                    .map((w, i) => `${45 + i * 165},${220 - w[j] * 1.8}`)
                    .join(" ")}
                />
                <circle cx={45 + week * 165} cy={220 - WEEKS[week][j] * 1.8} r="5" fill={c.color} />
              </g>
            ))}
            <line
              x1={45 + week * 165}
              x2={45 + week * 165}
              y1="25"
              y2="224"
              stroke="#ffffff25"
              strokeDasharray="3 5"
            />
            {["Start", "Week 1", "Week 2", "Week 3"].map((s, i) => (
              <text
                key={s}
                x={45 + i * 165}
                y="249"
                textAnchor="middle"
                className="lab-chart-label"
              >
                {s}
              </text>
            ))}
          </svg>
          <label className="lab-scrubber">
            <span>Explore progress</span>
            <input
              type="range"
              min="0"
              max="3"
              step="1"
              value={week}
              onChange={(e) => setWeek(Number(e.target.value))}
              aria-label="Sample progress week"
              aria-valuetext={week === 0 ? "Starting point" : `Week ${week}`}
            />
            <b>{week === 0 ? "Start" : `Week 0${week}`}</b>
          </label>
          <div className="lab-progress-values" aria-live="polite">
            {CONCEPTS.map((c, i) => (
              <div key={c.name}>
                <span>
                  <i style={{ background: c.color }} />
                  {c.name}
                </span>
                <strong style={{ color: c.color }}>
                  {WEEKS[week][i]}
                  <small>%</small>
                </strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

const WORDS = [
  { word: "sun", letter: "s", choices: ["s", "m", "t"] },
  { word: "moon", letter: "m", choices: ["s", "m", "n"] },
  { word: "tree", letter: "t", choices: ["t", "s", "m"] },
];
export function ReadingExperience() {
  const [word, setWord] = useState(0);
  const [choice, setChoice] = useState<string | null>(null);
  const item = WORDS[word];
  const correct = choice === item.letter;
  return (
    <section className="lab-reading" id="reading">
      <div className="lab-reading-inner">
        <div className="lab-reading-copy">
          <p className="lab-kicker">04 / FOR THE LITTLE EXPLORERS · AGES 5+</p>
          <h2>
            Small steps.
            <br />
            <em>Big worlds.</em>
          </h2>
          <p>
            Before the equations come the first words. Make space for play, repetition, and the joy
            of figuring something out.
          </p>
          <HoverAction
            to={ONBOARDING_ENTRY_PATH}
            data-edu-sound="instant"
            className="lab-hover-action--reading"
            text="Start reading practice"
          />
          <span className="lab-reading-footnote">LETTERS · SOUNDS · FIRST WORDS</span>
        </div>
        <div className="lab-reading-play">
          <div className="lab-panel-meta">
            <span>A LITTLE MOMENT OF DISCOVERY</span>
            <span>0{word + 1} / 03</span>
          </div>
          <p>Which letter starts this word?</p>
          <div className="lab-reading-word">
            <span className={correct ? "is-found" : ""}>{item.word[0]}</span>
            {item.word.slice(1)}
            <span className="lab-word-dot">.</span>
          </div>
          <div className="lab-letter-options">
            {item.choices.map((letter) => (
              <button
                type="button"
                data-edu-sound="action"
                key={letter}
                aria-label={`Choose letter ${letter}`}
                aria-pressed={choice === letter}
                className={choice === letter ? (correct ? "is-correct" : "is-try-again") : ""}
                onClick={() => setChoice(letter)}
              >
                {letter}
              </button>
            ))}
          </div>
          <div className="lab-reading-response lab-reading-response--edu">
            <EduMascot
              expression={
                choice === null
                  ? "reading"
                  : correct
                    ? word === 2
                      ? "celebrating"
                      : "applauding"
                    : "idea"
              }
            />
            <div>
              <span className="edu-guide-label">EDU SAYS</span>
              <p role="status">
                {choice === null
                  ? "Tap a letter. Let’s make a connection."
                  : correct
                    ? `You found it! ${item.word} starts with ${item.letter}.`
                    : `Look at the first letter of ${item.word}. Have another go.`}
              </p>
              {correct && (
                <button
                  type="button"
                  data-edu-sound="action"
                  onClick={() => {
                    setWord((word + 1) % WORDS.length);
                    setChoice(null);
                  }}
                >
                  {word === 2 ? "Play again" : "Next word"}
                  {word === 2 ? <RotateCcw size={14} /> : <ArrowRight size={14} />}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingFinale() {
  return (
    <>
      <section className="lab-section lab-finale">
        <p className="lab-kicker">THE NEXT CHAPTER STARTS WITH ONE QUESTION.</p>
        <div>
          <h2>
            What could
            <br />
            your child <em>become?</em>
          </h2>
          <Link to={ONBOARDING_ENTRY_PATH} className="lab-finale-button" data-edu-sound="instant">
            <ArrowUpRight size={34} />
            <span>
              Find their
              <br />
              starting point
            </span>
          </Link>
        </div>
        <p>Free diagnostic for Grades 6–10. Reading practice from age 5. No card required.</p>
      </section>
      <footer className="lab-footer">
        <Link to="/welcome" className="edu-brand edu-brand--official" aria-label="Edurance AI home">
          <img
            src="/edurance-official-logo-dark.webp"
            alt="Edurance AI"
            width="200"
            height="58"
            loading="lazy"
            decoding="async"
          />
        </Link>
        <p>
          A personal path to confident learning.
          <br />
          <span>CBSE &amp; SSC · Ages 5–16</span>
        </p>
        <a href="#hero-title">Back to the spark ↑</a>
      </footer>
    </>
  );
}
