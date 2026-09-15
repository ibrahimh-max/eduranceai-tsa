import { useId } from "react";
import { Play } from "lucide-react";
import { EduMascot } from "./EduMascot";

const GLYPHS = "EDURANCE01x+y=∞π∑abc23456789<>/{}";
const COLUMNS = Array.from({ length: 28 }, (_, column) =>
  Array.from(
    { length: 32 },
    (_, row) => GLYPHS[(column * 13 + row * 7 + row * column) % GLYPHS.length],
  ).join("\n"),
);

export function EntryScreen({ onEnter }: { onEnter: (withMusic: boolean) => void }) {
  const ringId = useId().replace(/:/g, "");
  return (
    <main id="main-content" className="edu-entry" aria-label="Welcome to Edurance AI">
      <div className="edu-entry-matrix" aria-hidden="true">
        {COLUMNS.map((column, index) => (
          <span
            key={index}
            style={{
              animationDelay: `${-index * 1.7}s`,
              animationDuration: `${26 + (index % 7) * 3}s`,
            }}
          >
            {column}
          </span>
        ))}
      </div>
      <img
        className="edu-entry-logo"
        src="/edurance-official-logo-dark.webp"
        alt="Edurance AI"
        width="220"
        height="74"
        decoding="async"
        fetchPriority="high"
      />
      <div className="edu-entry-center">
        <div className="edu-entry-portrait">
          <EduMascot expression="waving" priority />
          <span>MEET YOUR LEARNING COMPANION</span>
        </div>
        <div className="edu-entry-start">
          <h1>
            Hi, I’m <em>Edu.</em>
          </h1>
          <p className="edu-entry-introduction">
            Bring your curiosity.
            <br />
            Let’s discover what you can do.
          </p>
          <button
            className="edu-entry-play"
            type="button"
            aria-label="Play music and enter Edurance"
            onClick={() => onEnter(true)}
          >
            <svg className="edu-entry-ring" viewBox="0 0 180 180" aria-hidden="true">
              <defs>
                <path id={ringId} d="M 90,90 m -73,0 a 73,73 0 1,1 146,0 a 73,73 0 1,1 -146,0" />
              </defs>
              <circle cx="90" cy="90" r="88" />
              <circle cx="90" cy="90" r="62" />
              <text>
                <textPath href={`#${ringId}`} textLength="457">
                  EDURANCE AI · PRESS PLAY · A SMALL SPARK · PRESS PLAY ·{" "}
                </textPath>
              </text>
            </svg>
            <Play
              className="edu-entry-play-icon"
              size={39}
              fill="currentColor"
              strokeWidth={1}
              aria-hidden="true"
            />
          </button>
          <p>PRESS PLAY TO BEGIN</p>
        </div>
      </div>
      <button className="edu-entry-silent" type="button" onClick={() => onEnter(false)}>
        Enter without sound
      </button>
      <span className="edu-entry-wordmark" aria-hidden="true">
        EDURANCE
      </span>
    </main>
  );
}
