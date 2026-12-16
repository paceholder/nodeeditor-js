import { describe, expect, it } from "vitest";
import { summarize } from "../report/stats.js";
import { summarizeIntervals } from "./frame-sampler.js";

describe("frame interval summary of the perf page", () => {
  it("has no frames and zero rates for an empty run", () => {
    expect(summarizeIntervals([])).toEqual({
      frames: 0,
      fps: 0,
      p50: 0,
      p95: 0,
      p99: 0,
      max: 0,
      slow: 0,
    });
  });

  it("takes its percentiles from the same nearest-rank rule as the baseline report", () => {
    const intervals = Array.from({ length: 200 }, (_, i) => 10 + (i % 37));
    const { p50, p95, p99 } = summarize(intervals);
    expect(summarizeIntervals(intervals)).toMatchObject({ p50, p95, p99 });
  });

  it("counts intervals over a 60 Hz frame as slow and reports the longest and the mean rate", () => {
    const stats = summarizeIntervals([16, 16, 20, 40]);
    expect(stats.slow).toBe(2);
    expect(stats.max).toBe(40);
    expect(stats.fps).toBeCloseTo(1000 / 23, 5);
    expect(stats.frames).toBe(4);
  });
});
