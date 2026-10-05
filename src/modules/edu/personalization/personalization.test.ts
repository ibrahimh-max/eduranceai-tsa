import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LearningStage } from "@/types";
import { DIALOGUE_CONTENT } from "../dialogue/dialogueBank";
import { selectDialogue } from "../dialogue/selectDialogue";
import { milestoneLine, newLearnerGreeting, returningGreeting } from "./copy";
import { claimGreeting, claimMilestone, isReturningLearner } from "./decide";
import { personalBubble } from "./index";
import { learnerFirstName } from "./learnerName";
import { personalMoments } from "./sessionGuard";

const STAGES: LearningStage[] = [
  "starting_out",
  "building_basics",
  "growing_skills",
  "high_school",
];

beforeEach(() => personalMoments.reset());

describe("learner name source", () => {
  it("takes the first word of the profile name", () => {
    expect(learnerFirstName("Ayaan")).toBe("Ayaan");
    expect(learnerFirstName("  Ayaan   Kumar ")).toBe("Ayaan");
    expect(learnerFirstName("Mary-Jane O'Neil")).toBe("Mary-Jane");
  });

  it("capitalises only a name typed entirely in lowercase", () => {
    expect(learnerFirstName("ayaan")).toBe("Ayaan");
    expect(learnerFirstName("McKenzie")).toBe("McKenzie");
  });

  it.each([undefined, null, 42, "", "   ", "1234", "!!!", "x".repeat(40)])(
    "rejects %j rather than greeting it",
    (value) => {
      expect(learnerFirstName(value)).toBeNull();
    },
  );

  it("strips stray punctuation and digits around a real name", () => {
    expect(learnerFirstName("**Ayaan**")).toBe("Ayaan");
    expect(learnerFirstName("Ayaan3")).toBe("Ayaan");
  });
});

describe("new vs returning", () => {
  it("is returning only when some subject has recorded completed work", () => {
    expect(isReturningLearner([0, 0, 0])).toBe(false);
    expect(isReturningLearner([])).toBe(false);
    expect(isReturningLearner([0, 3, 0])).toBe(true);
    expect(isReturningLearner([0, 0, 1])).toBe(true);
  });
});

describe("greetings", () => {
  it("greets a new learner by name and introduces Edu", () => {
    expect(claimGreeting({ profileName: "ayaan", stage: "starting_out", returning: false })).toBe(
      "Hi Ayaan! I'm Edu. Let's learn together.",
    );
  });

  it("welcomes a returning learner back", () => {
    expect(claimGreeting({ profileName: "Ayaan", stage: "building_basics", returning: true })).toBe(
      "Welcome back, Ayaan.",
    );
  });

  it("adds safe context for a returning learner only when it names real work", () => {
    expect(returningGreeting("Ayaan", "building_basics", "sound")).toBe(
      "Welcome back, Ayaan. Let's continue with letter sounds.",
    );
    expect(returningGreeting("Ayaan", "building_basics", "no-such-context")).toBe(
      "Welcome back, Ayaan.",
    );
    expect(returningGreeting("Ayaan", "building_basics", undefined)).toBe("Welcome back, Ayaan.");
  });

  it("never adds context to a new learner's introduction", () => {
    expect(newLearnerGreeting("Ayaan", "starting_out")).not.toMatch(/continue|pick up|keep going/);
  });

  it("falls back to generic copy when the name is missing or unusable", () => {
    for (const bad of [undefined, null, "", "1234"]) {
      personalMoments.reset();
      const text = claimGreeting({ profileName: bad, stage: "starting_out", returning: false });
      expect(text).toBe("Hi! I'm Edu. Let's learn together.");
    }
    for (const stage of [...STAGES, null]) {
      expect(returningGreeting(null, stage, "letter")).toMatch(/^Welcome back[.!]/);
      expect(milestoneLine(null, stage)).not.toMatch(/undefined|null|, \./);
    }
  });
});

describe("stage-aware tone", () => {
  it("gives each stage its own wording and always includes the name", () => {
    const greetings = STAGES.map((s) => newLearnerGreeting("Ayaan", s));
    const milestones = STAGES.map((s) => milestoneLine("Ayaan", s));
    expect(new Set(greetings).size).toBe(STAGES.length);
    expect(new Set(milestones).size).toBe(STAGES.length);
    for (const text of [...greetings, ...milestones]) expect(text).toContain("Ayaan");
  });

  it("keeps older learners' copy plain, without a young child's exclamations", () => {
    for (const stage of ["growing_skills", "high_school"] as const) {
      expect(newLearnerGreeting("Ayaan", stage)).not.toContain("!");
      expect(returningGreeting("Ayaan", stage, "letter")).not.toContain("!");
      expect(milestoneLine("Ayaan", stage)).not.toContain("!");
    }
    expect(newLearnerGreeting("Ayaan", "starting_out")).toContain("!");
  });

  it("treats an unknown stage like the youngest, warmest tone", () => {
    expect(newLearnerGreeting("Ayaan", null)).toBe(newLearnerGreeting("Ayaan", "starting_out"));
  });
});

describe("restraint", () => {
  it("uses the name at most twice in a whole session, however many events arrive", () => {
    const named: string[] = [];
    for (let i = 0; i < 40; i++) {
      const g = claimGreeting({
        profileName: "Ayaan",
        stage: "starting_out",
        returning: true,
        context: "letter",
      });
      const m = claimMilestone({ profileName: "Ayaan", stage: "starting_out" });
      if (g) named.push(g);
      if (m) named.push(m);
    }
    expect(named).toHaveLength(2);
  });

  it("leaves routine feedback to the shared dialogue bank, with no name", () => {
    const routine = [
      "success",
      "first_success",
      "streak",
      "first_error",
      "repeated_error",
      "hint",
    ] as const;
    for (const event of routine) {
      for (const entry of DIALOGUE_CONTENT[event]) {
        expect(entry.text).not.toMatch(/Ayaan|\{name\}|\$\{/);
      }
    }
  });

  it("does not let a bubble override replace feedback the learner needs to read", () => {
    const personal = { greeting: "Hi Ayaan!", milestone: "Nice work, Ayaan." };
    expect(personalBubble("intro", personal, "Almost. Try it once more.")).toBeNull();
    expect(personalBubble("intro", personal)).toBe("Hi Ayaan!");
    expect(personalBubble("complete", personal)).toBe("Nice work, Ayaan.");
    expect(personalBubble(null, personal)).toBeNull();
    expect(personalBubble("intro", undefined)).toBeNull();
  });
});

describe("repetition guard", () => {
  it("greets once, then stays quiet for question changes and re-renders", () => {
    const input = { profileName: "Ayaan", stage: "building_basics", returning: true } as const;
    expect(claimGreeting(input)).toBe("Welcome back, Ayaan.");
    for (let i = 0; i < 10; i++) expect(claimGreeting(input)).toBeNull();
  });

  it("carries across screens, so Reading to Writing does not greet again", () => {
    const base = { profileName: "Ayaan", stage: "starting_out", returning: true } as const;
    expect(claimGreeting({ ...base, context: "letter" })).not.toBeNull();
    expect(claimGreeting({ ...base, context: "writing" })).toBeNull();
  });

  it("survives a page refresh within the same browser session", async () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    });
    try {
      const first = await import("./sessionGuard");
      first.personalMoments.reset();
      expect(first.personalMoments.claim("greeting")).toBe(true);

      vi.resetModules(); // a refresh: fresh module state, same sessionStorage
      const second = await import("./sessionGuard");
      expect(second.personalMoments.claim("greeting")).toBe(false);
      expect(second.personalMoments.claim("milestone")).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("starts clean in a new browser session, so a later visit is welcomed back", async () => {
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: () => null,
        setItem: () => undefined,
        removeItem: () => undefined,
      },
    });
    try {
      vi.resetModules();
      const fresh = await import("./sessionGuard");
      expect(fresh.personalMoments.claim("greeting")).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("still guards in memory when storage throws", () => {
    vi.stubGlobal("window", {
      get sessionStorage(): never {
        throw new Error("blocked");
      },
    });
    try {
      personalMoments.reset();
      expect(personalMoments.claim("greeting")).toBe(true);
      expect(personalMoments.claim("greeting")).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("prerecorded audio is untouched", () => {
  it("never changes the dialogue bank or what gets selected for playback", () => {
    const before = JSON.stringify(DIALOGUE_CONTENT);
    const pick = () =>
      selectDialogue(
        { type: "lesson_started", context: "letter" },
        { recentIds: [], eventCounts: {} },
      );
    const lineBefore = pick();

    claimGreeting({
      profileName: "Ayaan",
      stage: "starting_out",
      returning: true,
      context: "letter",
    });
    claimMilestone({ profileName: "Ayaan", stage: "starting_out" });

    expect(JSON.stringify(DIALOGUE_CONTENT)).toBe(before);
    expect(pick()).toEqual(lineBefore);
    expect(lineBefore?.text).not.toContain("Ayaan");
    expect(lineBefore?.filename).toMatch(/\.mp3$/);
  });

  it("has no path to audio, speech synthesis, or a TTS provider", () => {
    const dir = __dirname;
    const sources = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !f.includes(".test."));
    expect(sources.length).toBeGreaterThan(3);
    for (const file of sources) {
      const source = readFileSync(join(dir, file), "utf8");
      expect(source, file).not.toMatch(
        /speechSynthesis|modules\/audio|voiceTutor|elevenlabs|playClip|\bspeak\(/i,
      );
    }
  });
});

describe("stage-safe contextual copy", () => {
  const contexts = ["letter", "number", "sound", "blend", "word", "sentence", "writing", "math"];
  const PRESCHOOL = /letter|sound|blend|word|sentence|tracing|number practice|numbers|counting/i;

  it("never gives high school a preschool noun, whatever the context", () => {
    for (const context of [...contexts, undefined, "unknown"]) {
      const text = returningGreeting("Rohan", "high_school", context);
      expect(text).not.toMatch(PRESCHOOL);
      expect(text).toBe("Welcome back, Rohan. Let's continue your practice.");
    }
  });

  it("never gives growing skills a preschool noun, whatever the context", () => {
    for (const context of [...contexts, undefined, "unknown"]) {
      const text = returningGreeting("Priya", "growing_skills", context);
      expect(text).not.toMatch(PRESCHOOL);
      expect(text).toBe("Welcome back, Priya. Let's pick up where you left off.");
    }
  });

  it("keeps concrete early-learning terms for the early stages when the context is known", () => {
    expect(returningGreeting("Ayaan", "starting_out", "letter")).toBe(
      "Welcome back, Ayaan! Let's keep going with letters.",
    );
    expect(returningGreeting("Ayaan", "building_basics", "writing")).toContain("tracing");
    expect(returningGreeting("Ayaan", "building_basics", "math")).toContain("number practice");
    expect(returningGreeting("Ayaan", "building_basics", "bogus")).toBe("Welcome back, Ayaan.");
  });

  it("stays neutral for older stages without a name too", () => {
    expect(returningGreeting(null, "high_school", "letter")).toBe(
      "Welcome back. Let's continue your practice.",
    );
  });
});
