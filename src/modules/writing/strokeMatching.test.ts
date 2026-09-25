import { describe, expect, it } from "vitest";
import { isNoiseStroke, matchTrace } from "./strokeMatching";

describe("Writing trace measurement contracts", () => {
  const downStroke = Array.from({ length: 13 }, (_, index) => ({
    x: 20,
    y: 10 + index * 5,
  }));
  const crossStroke = Array.from({ length: 13 }, (_, index) => ({
    x: 20 + index * 5,
    y: 40,
  }));

  it("accepts a covered trace without requiring authored stroke order", () => {
    expect(matchTrace([downStroke, crossStroke], [crossStroke, downStroke])).toEqual({
      passed: true,
      containmentScore: 100,
      coverageScore: 100,
    });
  });

  it("retains containment and coverage rejection for a distant trace", () => {
    const distant = downStroke.map((point) => ({ x: point.x + 70, y: point.y }));
    expect(matchTrace([downStroke, crossStroke], [distant])).toMatchObject({ passed: false });
  });

  it("keeps taps and tiny palm movements neutral as noise", () => {
    expect(isNoiseStroke([{ x: 10, y: 10 }])).toBe(true);
    expect(
      isNoiseStroke([
        { x: 10, y: 10 },
        { x: 10.2, y: 10.1 },
        { x: 10.3, y: 10.2 },
        { x: 10.4, y: 10.3 },
      ]),
    ).toBe(true);
  });
});
