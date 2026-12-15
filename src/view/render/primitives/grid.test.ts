import { describe, expect, it } from "vitest";
import { fakeContext, testFrame } from "../../test-support.js";
import { DEFAULT_THEME, type ThemeTokens } from "../theme/tokens.js";
import { createPaintFrame } from "./frame.js";
import { paintGrid } from "./grid.js";

describe("grid lines on device pixels", () => {
  it("every line sits on a device pixel centre at a pixel ratio of 1.5", () => {
    const dpr = 1.5;
    const frame = createPaintFrame(
      { width: 301, height: 203, dpr },
      { zoom: 1.37, panX: 13.3, panY: -7.9 },
      DEFAULT_THEME,
    );
    const xs: number[] = [];
    const ys: number[] = [];
    const ctx = {
      setTransform() {},
      fillRect() {},
      beginPath() {},
      stroke() {},
      moveTo(x: number, y: number) {
        if (y === 0) xs.push(x);
        else ys.push(y);
      },
      lineTo() {},
    } as unknown as CanvasRenderingContext2D;
    paintGrid(ctx, frame);
    expect(xs.length).toBeGreaterThan(5);
    expect(ys.length).toBeGreaterThan(5);
    for (const css of [...xs, ...ys]) {
      const device = css * dpr;
      expect(device - Math.floor(device)).toBeCloseTo(0.5, 9);
    }
  });
});

describe("grid lines at the zoom limits", () => {
  // Vertical lines of the whole layer at a pixel ratio of 1.5, with the view far from the origin.
  const verticals = (zoom: number) => {
    const dpr = 1.5;
    const width = 400;
    const worldX = 12345.678;
    const frame = createPaintFrame(
      { width, height: 300, dpr },
      { zoom, panX: -worldX * zoom, panY: 77.7 },
      DEFAULT_THEME,
    );
    const fake = fakeContext();
    paintGrid(fake.ctx, frame);
    const xs = fake.methods
      .filter((m) => m.name === "moveTo" && m.args[1] === 0)
      .map((m) => m.args[0] as number)
      .sort((a, b) => a - b);
    return { xs, dpr, width };
  };

  for (const zoom of [1e3, 1e-3]) {
    it(`at zoom ${zoom} the lines are at least 8 px apart, evenly spaced within one device pixel, and on device pixel centres`, () => {
      const { xs, dpr, width } = verticals(zoom);
      expect(xs.length).toBeGreaterThan(3);
      expect(xs.length).toBeLessThanOrEqual(width / 8 + 2);
      const gaps = xs.slice(1).map((x, i) => x - (xs[i] ?? 0));
      const smallest = Math.min(...gaps);
      expect(smallest).toBeGreaterThanOrEqual(8 - 1 / dpr);
      expect(Math.max(...gaps) - smallest).toBeLessThanOrEqual(1 / dpr + 1e-9);
      for (const css of xs) {
        const device = css * dpr;
        expect(device - Math.floor(device)).toBeCloseTo(0.5, 6);
      }
    });
  }
});

describe("grid pattern choice", () => {
  const paintWith = (theme: Partial<ThemeTokens>) => {
    const fake = fakeContext();
    paintGrid(fake.ctx, testFrame(undefined, { ...DEFAULT_THEME, ...theme }));
    return fake.calls.filter((c) => !c.includes("="));
  };

  it("the default theme draws lines: two strokes and no dots", () => {
    expect(DEFAULT_THEME.gridPattern).toBe("lines");
    const calls = paintWith({});
    expect(calls.filter((c) => c === "stroke")).toHaveLength(2);
    expect(calls).not.toContain("arc");
    expect(calls).not.toContain("fill");
  });

  it("the pattern none paints the background colour and nothing else", () => {
    expect(paintWith({ gridPattern: "none" })).toEqual([
      "setTransform",
      "fillRect",
    ]);
  });

  it("dots and crosses draw no grid lines across the layer", () => {
    for (const gridPattern of ["dots", "crosses"] as const) {
      const fake = fakeContext();
      const frame = testFrame(undefined, { ...DEFAULT_THEME, gridPattern });
      paintGrid(fake.ctx, frame);
      const long = fake.methods.filter(
        (m) =>
          m.name === "lineTo" &&
          (m.args[0] === frame.width || m.args[1] === frame.height),
      );
      expect(long, gridPattern).toEqual([]);
    }
  });
});
