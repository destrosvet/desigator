import { describe, expect, it } from "vitest";
import { scoreHistogram } from "@/lib/score-histogram";

describe("subject score histogram", () => {
  it("counts boundaries and the maximum exactly once", () => {
    const result = scoreHistogram([0, 10, 20, 90, 100], 100);
    expect(result.bins.map(bin => bin.count)).toEqual([1, 1, 1, 0, 0, 0, 0, 0, 0, 2]);
  });
  it("includes fractional averages and corrections beyond either end of the scale", () => {
    const result = scoreHistogram([-2.2, 0, 89.8, 90, 101.2], 100);
    expect(result.minimum).toBe(-3);
    expect(result.maximum).toBe(102);
    expect(result.bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(5);
    expect(result.bins[0].count).toBe(2);
    expect(result.bins[8].count).toBe(2);
    expect(result.bins[9].count).toBe(1);
  });
  it("handles an empty subject and zero totals without invalid bin sizes", () => {
    expect(scoreHistogram([], 0).bins.every(bin => bin.count === 0 && bin.to > bin.from)).toBe(true);
    expect(scoreHistogram([0, 0], 0).bins[0].count).toBe(2);
  });
});
