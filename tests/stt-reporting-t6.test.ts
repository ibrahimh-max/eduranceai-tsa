import { describe, expect, it } from "vitest";
import {
  DEFAULT_PASS_BAR,
  MIN_TRUSTED_CONTROLS,
  MIN_TRUSTED_LETTERS,
  describeBar,
  describeSummary,
  rowsToCsv,
  summarize,
  summaryToCsv,
  type SweepRow,
  type SweepRound,
  type SweepVerdict,
} from "../src/modules/voiceTutor/sweep/sweepModel";

const row = (round: SweepRound, index: number, verdict: SweepVerdict, latencyMs = 500): SweepRow =>
  ({
    round,
    index,
    take: 1,
    config: "safe-default",
    expected: "A",
    heard: null,
    verdict,
    latencyMs,
    engine: "whisper",
  }) as SweepRow;

/** 26 letters with `accepted` accepted, then `controls` silence/noise rows. */
function run(accepted: number, controls: number, falseAccepts = 0): SweepRow[] {
  const letters = Array.from({ length: 26 }, (_, i) =>
    row("letters", i, i < accepted ? "accepted" : i % 2 ? "wrong" : "not_heard", 400 + i * 10),
  );
  const ctl = Array.from({ length: controls }, (_, i) =>
    row(i % 2 ? "noise" : "silence", Math.floor(i / 2), i < falseAccepts ? "accepted" : "not_heard", 300),
  );
  return [...letters, ...ctl];
}

describe("T6 per configuration and per round: counts, percentages, latency", () => {
  it("counts and percentages in each round; slowest and average latency", () => {
    const rows = [
      ...run(24, 20, 1),
      row("letters", 26, "technical", 11000), // a client timeout
    ];
    const [s] = summarize(rows);
    expect(s).toMatchObject({
      letters: 27,
      acceptedCount: 24,
      technicalCount: 1,
      controls: 20,
      falseAccepts: 1,
      falseAcceptPct: 5,
      slowestLatencyMs: 11000,
    });
    const byRound = Object.fromEntries(s.byRound.map((r) => [r.round, r]));
    expect(byRound.letters).toMatchObject({ attempts: 27, accepted: 24, technical: 1, slowestLatencyMs: 11000 });
    expect(byRound.silence).toMatchObject({ attempts: 10, accepted: 1, acceptedPct: 10, notHeard: 9 });
    expect(byRound.noise).toMatchObject({ attempts: 10, accepted: 0, notHeard: 10, avgLatencyMs: 300 });
    expect(describeSummary(s)).toMatch(
      /accepted 24 \(88\.9%\).*technical 1 \(3\.7%\).*false accepts 1 \(5%\).*slowest 11000 ms/,
    );
  });

  it("only rounds that were run are listed", () => {
    const [s] = summarize(run(26, 0));
    expect(s.byRound.map((r) => r.round)).toEqual(["letters"]);
  });
});

describe("T6 the plain pass-bar line", () => {
  it("meets: >= 90% of a full A-Z and <= 2% false accepts over >= 20 controls", () => {
    const [s] = summarize(run(24, 50, 1)); // 92.3%, 2%
    expect(s.barStatus).toBe("meets");
    expect(describeBar(s)).toMatch(/^MEETS pass bar/);
  });
  it("does not meet: accuracy below the bar, or too many false accepts", () => {
    expect(summarize(run(23, 50))[0].barStatus).toBe("does_not_meet"); // 88.5%
    expect(summarize(run(26, 20, 1))[0].barStatus).toBe("does_not_meet"); // 5% false accepts
    expect(describeBar(summarize(run(23, 50))[0])).toMatch(/^does NOT meet pass bar/);
  });
  it("sample too small: within the bar, but fewer than 20 controls or a partial A-Z", () => {
    expect(MIN_TRUSTED_CONTROLS).toBe(20);
    expect(MIN_TRUSTED_LETTERS).toBe(26);
    const [ten] = summarize(run(26, 10)); // the Round 2 sweep had 10 controls
    expect(ten.meetsBar).toBe(true);
    expect(ten.barStatus).toBe("sample_too_small");
    expect(describeBar(ten)).toMatch(/^sample too small to trust.*has 26 and 10/);
    const partial = summarize([
      ...Array.from({ length: 10 }, (_, i) => row("letters", i, "accepted")),
      ...Array.from({ length: 20 }, (_, i) => row("silence", i, "not_heard")),
    ])[0];
    expect(partial.barStatus).toBe("sample_too_small");
  });
  it("no data until both A-Z and the controls have run", () => {
    expect(summarize(run(26, 0))[0].barStatus).toBe("no_data");
    expect(describeBar(summarize(run(26, 0))[0])).toMatch(/not enough data yet/);
  });
  it("the bar is configurable", () => {
    const [s] = summarize(run(24, 50, 1), { ...DEFAULT_PASS_BAR, maxFalseAcceptPct: 1 });
    expect(s.barStatus).toBe("does_not_meet");
  });
});

describe("T6 CSVs", () => {
  it("the summary CSV has one line per round and a pass_bar line with the status", () => {
    const csv = summaryToCsv(summarize(run(24, 20, 1))).split("\n");
    expect(csv[0]).toBe(
      "config,round,attempts,accepted,acceptedPct,wrong,wrongPct,notHeard,notHeardPct,technical,technicalPct,controls,falseAccepts,falseAcceptPct,avgLatencyMs,slowestLatencyMs,barStatus",
    );
    expect(csv.slice(1).map((l) => l.split(",").slice(0, 2).join(","))).toEqual([
      "safe-default,letters",
      "safe-default,silence",
      "safe-default,noise",
      "safe-default,pass_bar",
    ]);
    expect(csv[2]).toContain(",silence,10,1,10,"); // a silence false accept
    expect(csv[2]).toContain(",10,1,10,300,300,"); // controls 10, 1 false accept, 10%
    // pass_bar: 26 A-Z attempts, 24 accepted; 20 controls, 1 false accept (5%).
    expect(csv[4]).toMatch(/^safe-default,pass_bar,26,24,92\.3,.*,20,1,5,\d+,\d+,does_not_meet$/);
  });
  it("the row CSV carries every column added in T1-T5", () => {
    const header = rowsToCsv([]).split("\n")[0].split(",");
    for (const col of [
      "take",
      "model",
      "httpStatus",
      "providerError",
      "providerMessage",
      "rateLimitRemaining",
      "rateLimitReset",
      "serverMs",
      "attemptMs",
      "rateLimitWaitMs",
      "acceptRepeats",
      "mode",
      "engine",
      "alternatives",
    ]) {
      expect(header).toContain(col);
    }
  });
});
