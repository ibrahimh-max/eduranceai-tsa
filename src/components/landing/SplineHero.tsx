import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { ArrowUpRight, ArrowDown, Pause, Play } from "lucide-react";
import { HoverAction } from "./HoverAction";
import { ViolinRobot } from "./ViolinRobot";
import { SplineScene } from "@/components/ui/splite";
import { landingAudio, subscribeAudio } from "@/lib/landing-audio";

const WORLDS = [
  {
    name: "Mathematics",
    color: "#16a286",
    label: "Find the missing connection.",
    notation: "x² + possibility",
    nodes: ["Fractions", "Equations", "Patterns"],
    detail: "From foundational fractions to the moment algebra clicks.",
  },
  {
    name: "Science",
    color: "#16a286",
    label: "Turn curiosity into understanding.",
    notation: "why → what if",
    nodes: ["Observe", "Connect", "Discover"],
    detail: "Explore the relationships behind the facts, one question at a time.",
  },
  {
    name: "Language",
    color: "#16a286",
    label: "Give every idea a voice.",
    notation: "a → a whole world",
    nodes: ["Listen", "Read", "Express"],
    detail: "Build confidence from first sounds to independent reading.",
  },
] as const;

export function SplineHero() {
  const [world, setWorld] = useState(0);
  const [moving, setMoving] = useState(true);
  const musicPlaying = useSyncExternalStore(
    subscribeAudio,
    () => landingAudio().status().welcomeState === "playing",
    () => false,
  );
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setMoving(false);
  }, []);
  const selected = WORLDS[world];
  return (
    <section
      className={`lab-hero ${moving ? "is-moving" : "is-still"}`}
      style={{ "--world": selected.color } as CSSProperties}
      aria-labelledby="hero-title"
    >
      <div className="lab-hero-grid" aria-hidden="true" />
      <div className="lab-hero-top">
        <span className="lab-hero-tagline">BUILT FOR EVERY KIND OF MIND</span>
      </div>
      <div className="lab-hero-content">
        <div className="lab-hero-copy">
          <p className="lab-kicker">CURIOSITY IS JUST THE BEGINNING.</p>
          <h1 id="hero-title" tabIndex={-1}>
            A small spark.
            <br />
            An extraordinary
            <br />
            <em>mind.</em>
          </h1>
          <p className="lab-hero-description">
            Every child has a way in. Edurance finds the missing connections, builds a personal
            learning path, and helps their confidence catch up with their potential.
          </p>
          <div className="lab-hero-actions">
            <HoverAction
              to="/signup"
              data-edu-sound="instant"
              className="lab-hover-action--hero"
              text="Find my starting point"
            />
            <a href="#how-it-works" data-edu-sound="action" className="lab-text-link">
              Experience the loop <ArrowDown size={15} />
            </a>
          </div>
          <p className="lab-hero-note">Grades 6–10 · CBSE &amp; SSC · Free to start</p>
        </div>
        <div className="lab-universe">
          <div className="lab-orbit lab-orbit-one" aria-hidden="true" />
          <div className="lab-orbit lab-orbit-two" aria-hidden="true" />
          <span className="lab-coordinate" aria-hidden="true">
            {selected.notation}
          </span>
          <div className="lab-robot" data-robot-mode={musicPlaying ? "violin" : "cursor"}>
            {/* Load the original scene during the music so it is ready when the recording ends. */}
            <div
              aria-hidden={musicPlaying}
              style={{
                position: "absolute",
                inset: 0,
                visibility: musicPlaying ? "hidden" : "visible",
                pointerEvents: musicPlaying ? "none" : "auto",
              }}
            >
              <SplineScene
                scene="/edu-hero.splinecode"
                className="lab-robot-inner"
                playing={moving && !musicPlaying}
                globalEvents
                zoom={0.8}
              />
            </div>
            {musicPlaying && <ViolinRobot playing={moving} />}
          </div>
          <div className="lab-orbit-nodes" aria-hidden="true">
            {selected.nodes.map((node, i) => (
              <span key={node} className={`lab-node lab-node-${i}`}>
                <i />
                {node}
              </span>
            ))}
          </div>
          <div className="lab-robot-caption">
            <span>
              <b>THE CURIOSITY LAB</b>A spark in motion
            </span>
            <button
              type="button"
              onClick={() => setMoving(!moving)}
              aria-label={moving ? "Pause robot animation" : "Resume robot animation"}
            >
              {moving ? <Pause size={14} /> : <Play size={14} />}
            </button>
          </div>
        </div>
      </div>
      <div className="lab-world-bar">
        <div className="lab-world-picker">
          <span>CHOOSE A WORLD</span>
          <div>
            {WORLDS.map((item, i) => (
              <button
                type="button"
                key={item.name}
                aria-pressed={world === i}
                onClick={() => setWorld(i)}
                data-edu-sound="action"
              >
                <span>0{i + 1}</span>
                {item.name}
                <ArrowUpRight size={14} />
              </button>
            ))}
          </div>
        </div>
        <div className="lab-world-caption" aria-live="polite">
          <strong>{selected.label}</strong>
          <p>{selected.detail}</p>
        </div>
        <a href="#how-it-works" aria-label="Explore the learning lab" className="lab-down">
          <ArrowDown size={21} />
        </a>
      </div>
    </section>
  );
}
