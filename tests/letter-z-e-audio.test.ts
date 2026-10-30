// Z and E: the clip says the letter name, and a child saying Z either way is
// accepted. The shipped letter-z.mp3 used to be a drawn-out "zaa" (Whisper
// heard "Zo" on every listen), so the manifest now asks for "Zed" — the name
// LETTER_SAY_AS already tells the child to say.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AUDIO_MANIFEST } from "../src/data/audio/manifest";
import { LETTER_SPOKEN_FORMS, LETTER_SPOKEN_PATTERNS, matchesSpokenForm } from "../src/data/speech/spokenForms";
import { LETTER_SAY_AS } from "../src/modules/reading/letterTries";
import { getReadingItemById } from "../src/modules/reading";
import { matchTranscript } from "../src/modules/reading/matching";

const clip = (id: string) => AUDIO_MANIFEST.find((c) => c.id === id)!;

describe("Z says 'zed', and both names are accepted", () => {
  it("the Z clips ask for 'Zed', not a bare letter that reads as 'zaa'", () => {
    expect(clip("letter-z").text).toBe("Zed");
    expect(clip("lowercase-z").text).toBe("Zed");
    // One recording serves both cases, as before.
    expect(clip("lowercase-z").file).toBe(clip("letter-z").file);
    expect(LETTER_SAY_AS.Z).toBe("zed");
  });

  it("a child saying either 'zed' or 'zee' is right", () => {
    for (const said of ["zed", "zee", "z", "Zed.", "ZEE!"]) {
      expect(matchesSpokenForm("letter", "Z", said), said).toBe(true);
      expect(matchTranscript(getReadingItemById("letter-z")!, said), said).toBe("match");
      expect(matchTranscript(getReadingItemById("lowercase-z")!, said), said).toBe("match");
    }
    expect(LETTER_SPOKEN_FORMS.Z).toEqual(expect.arrayContaining(["z", "zed", "zee"]));
  });

  it("a drawn-out zed is still Z, and no other letter accepts these", () => {
    expect(LETTER_SPOKEN_PATTERNS.Z.some((re) => re.test("zaaad"))).toBe(true);
    for (const letter of Object.keys(LETTER_SPOKEN_FORMS).filter((l) => l !== "Z")) {
      for (const said of ["zed", "zee"]) {
        expect(matchesSpokenForm("letter", letter, said), `${said} must not be ${letter}`).toBe(false);
      }
    }
  });

  it("E's clip is the letter name, one recording for both cases", () => {
    expect(clip("letter-e").text).toBe("E");
    expect(clip("lowercase-e").file).toBe(clip("letter-e").file);
    expect(matchesSpokenForm("letter", "E", "ee")).toBe(true);
    expect(matchesSpokenForm("letter", "E", "e")).toBe(true);
  });

  it("both clips pass the project's own measured checks", () => {
    const report = JSON.parse(readFileSync("docs/audio/clip-report.json", "utf8")) as Array<{
      file: string;
      problems: string[];
      measure: { durationSec: number; speechDb: number; leadingSilenceSec: number; trailingSilenceSec: number } | null;
    }>;
    for (const file of ["letter-z.mp3", "letter-e.mp3"]) {
      const row = report.find((r) => r.file === file);
      expect(row, `${file} is in the clip report`).toBeTruthy();
      expect(row!.problems, `${file}: ${row!.problems.join("; ")}`).toEqual([]);
      expect(row!.measure!.leadingSilenceSec).toBeLessThanOrEqual(0.3);
      expect(row!.measure!.trailingSilenceSec).toBeLessThanOrEqual(0.3);
    }
  });
});
