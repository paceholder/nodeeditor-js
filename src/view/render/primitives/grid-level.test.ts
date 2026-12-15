import { describe, expect, it } from "vitest";
import { gridLevel, indexRange, isMajorIndex } from "./grid-level.js";

describe("background grid density", () => {
  it("keeps the base step while lines are far enough apart", () => {
    expect(gridLevel(20, 5, 1)).toEqual({
      minorStep: 20,
      majorEvery: 5,
      minorAlpha: 1,
    });
  });

  it("steps up by the major ratio as the view zooms out", () => {
    expect(gridLevel(20, 5, 0.3)?.minorStep).toBe(100);
    expect(gridLevel(20, 5, 0.05)?.minorStep).toBe(500);
    expect(gridLevel(20, 5, 0.005)?.minorStep).toBe(2500);
  });

  it("on-screen minor gap stays within [8, 40) px at any zoom from 0.001 to 1000", () => {
    for (let zoom = 0.001; zoom <= 1000; zoom *= 1.07) {
      const level = gridLevel(20, 5, zoom);
      const gap = (level?.minorStep ?? 0) * zoom;
      expect(gap, String(zoom)).toBeGreaterThanOrEqual(8 - 1e-9);
      expect(gap, String(zoom)).toBeLessThan(40 + 1e-9);
    }
  });

  it("minor lines fade in from the minimum gap", () => {
    // 100 world units at zoom 0.08 is exactly 8 px: minors invisible.
    expect(gridLevel(20, 5, 0.08)?.minorAlpha).toBeCloseTo(0);
    expect(gridLevel(20, 5, 0.12)?.minorAlpha).toBeCloseTo(0.5);
    expect(gridLevel(20, 5, 0.16)?.minorAlpha).toBe(1);
  });

  it("a major-every of 1 still steps up by 2", () => {
    expect(gridLevel(20, 1, 0.3)).toMatchObject({
      minorStep: 40,
      majorEvery: 1,
    });
  });

  it("an unusable step or zoom draws no grid", () => {
    expect(gridLevel(0, 5, 1)).toBeUndefined();
    expect(gridLevel(Number.NaN, 5, 1)).toBeUndefined();
    expect(gridLevel(20, 5, 0)).toBeUndefined();
    expect(gridLevel(20, 5, Number.POSITIVE_INFINITY)).toBeUndefined();
  });

  it("the levels are bounded both ways: absurdly far out no grid, absurdly far in the finest level stays", () => {
    expect(gridLevel(20, 5, 1e-12)).toBeUndefined();
    const finest = gridLevel(20, 5, 1e12);
    expect(finest?.minorStep).toBeCloseTo(20 / 5 ** 12, 20);
    expect(finest?.minorAlpha).toBe(1);
  });
});

describe("grid levels in both zoom directions", () => {
  it("zooming back in brings the finer level back", () => {
    expect(gridLevel(20, 5, 0.3)?.minorStep).toBe(100);
    expect(gridLevel(20, 5, 1)?.minorStep).toBe(20);
  });

  it("zooming in past the base spacing draws finer levels than it, at any zoom", () => {
    // At zoom 2 the 4-unit level is exactly 8 px apart: it appears, still invisible.
    expect(gridLevel(20, 5, 2)).toEqual({
      minorStep: 4,
      majorEvery: 5,
      minorAlpha: 0,
    });
    expect(gridLevel(20, 5, 3)?.minorAlpha).toBeCloseTo(0.5);
    expect(gridLevel(20, 5, 4)?.minorStep).toBe(4);
    expect(gridLevel(20, 5, 1000)?.minorStep).toBeCloseTo(0.032, 12);
    expect(gridLevel(20, 5, 0.001)?.minorStep).toBe(12500);
  });

  it("each step keeps every n-th position of the finer level: a major position of one level is a position of the next", () => {
    const fine = gridLevel(20, 5, 0.5);
    const coarse = gridLevel(20, 5, 0.1);
    expect(fine?.minorStep).toBe(20);
    expect(coarse?.minorStep).toBe(100);
    // Index 5 of the fine level (100 world units) is major there and index 1 of the coarse one.
    expect(isMajorIndex(5, 5)).toBe(true);
    expect(isMajorIndex(1, 5)).toBe(false);
    expect(isMajorIndex(-10, 5)).toBe(true);
  });
});

describe("visible grid indexes", () => {
  it("cover the interval from the position at or before its start to the one at or after its end", () => {
    expect(indexRange(-30, 100, 20)).toEqual({ first: -2, last: 4 });
    expect(indexRange(0, 40, 20)).toEqual({ first: 0, last: 2 });
  });

  it("an index too large to count exactly draws no grid instead of looping", () => {
    expect(indexRange(1e20, 100, 0.032)).toBeUndefined();
  });
});
