// Shared vocabulary for the learner scene — the full-screen, game-like
// lesson shell. Domain-agnostic: Reading is the first consumer, Writing's
// "Magic Drawing Board" is intended to be the second, and neither should
// need to change these types to plug in.

/** The interaction phase of one listen-and-repeat item. Derived by the
 *  consuming route from state its learning logic already tracks (see
 *  routes/reading.tsx's `phase` computation) — the scene never owns or
 *  advances this itself. */
export type LearnerPhase =
  | "intro"
  | "listen"
  | "ready"
  | "listening"
  | "processing"
  | "correct"
  | "incorrect"
  | "technical-failure"
  | "remediation"
  | "practice"
  /** The third supported try was wrong: "we'll come back to it later". The
   *  child may try again, or press "Skip for now" (re-queues the item). */
  | "later"
  | "complete";

/** One encoded rendition of a layer's art, for responsive selection. */
export interface ResponsiveSource {
  /** Path under public/. */
  src: string;
  /** Intrinsic pixel width — the srcset `w` descriptor. */
  width: number;
  type: "image/avif" | "image/webp";
  /** "portrait" is separately composed phone art, used on any portrait
   *  screen; "landscape" is everything else. */
  orientation: "landscape" | "portrait";
}

/** One image layer of a scene. `src: null` means the slot is declared but no
 *  asset has been supplied yet — the layer is simply omitted. Declaring
 *  slots explicitly (rather than probing for files) means an unfilled slot
 *  costs zero network requests and zero console 404s. */
export interface SceneLayerSlot {
  /** Path under public/, or null while the slot is unfilled. */
  src: string | null;
  /** Optional lower-bandwidth source tried first (e.g. an AVIF next to a WebP). */
  avif?: string | null;
  /** CSS object-position for the layer's `object-fit: cover`. */
  position?: string;
  /** object-position on portrait screens, when the landscape art is what is
   *  showing there and its centre is not the part worth keeping. */
  portraitPosition?: string;
  /** Higher-resolution renditions. When present the layer renders as a
   *  <picture> and the browser downloads exactly one of them; `src` remains
   *  the universal fallback. */
  sources?: readonly ResponsiveSource[];
  /** Gentle ambient drift. At most two layers per scene may set this. */
  drift?: boolean;
  /** The slot's art is still being chosen (e.g. a per-learner background
   *  waiting on the child id): draw nothing yet — not the fallback — so the
   *  learner never sees a default image swap for the chosen one. */
  pending?: boolean;
}

export interface SceneDefinition {
  id: string;
  layers: {
    background: SceneLayerSlot;
    midground: SceneLayerSlot;
    foreground: SceneLayerSlot;
  };
  /** Tried in order when the background slot is unfilled or fails to load.
   *  After the last one, the scene falls back to a pure CSS gradient. */
  fallbackBackgrounds: Array<{ src: string; webp?: string; position?: string }>;
}

/** Progress through the current short lesson (not the whole curriculum). */
export interface LessonProgress {
  /** Items finished in this lesson so far. */
  completed: number;
  total: number;
}
