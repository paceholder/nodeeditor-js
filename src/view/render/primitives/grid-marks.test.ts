import { describe, expect, it } from "vitest";
import type { Viewport } from "../../../core/index.js";
import {
  type FakeContext,
  fakeContext,
  testFrame,
} from "../../test-support.js";
import { DEFAULT_THEME, type GridPattern } from "../theme/tokens.js";
import { paintGrid } from "./grid.js";

interface Pass {
  readonly paint: "fill" | "stroke";
  readonly style: string;
  readonly alpha: number;
  readonly lineWidth: number;
  /** Dot squares in device pixels: left, top and side. */
  readonly dots: { x: number; y: number; side: number }[];
  /** Cross centres (the middle of each horizontal arm) and arm lengths, in device pixels. */
  readonly crosses: { x: number; y: number; arm: number }[];
  /** Every moveTo or lineTo point, in order. */
  readonly points: [number, number][];
}

/** Group what the painter did into passes, one per fill or stroke after a beginPath. */
function passes(fake: FakeContext): Pass[] {
  const out: Pass[] = [];
  const state: Record<string, string> = {};
  let open: Omit<Pass, "paint" | "style" | "alpha" | "lineWidth"> | undefined;
  let m = 0;
  for (const call of fake.calls) {
    const eq = call.indexOf("=");
    if (eq >= 0) {
      state[call.slice(0, eq)] = call.slice(eq + 1);
      continue;
    }
    const { name, args } = fake.methods[m++] ?? { name: "", args: [] };
    const n = args as [number, number, number, number];
    if (name === "beginPath") open = { dots: [], crosses: [], points: [] };
    if (!open) continue;
    if (name === "rect") {
      expect(n[2]).toBe(n[3]);
      open.dots.push({ x: n[0], y: n[1], side: n[2] });
    }
    if (name === "moveTo" || name === "lineTo") open.points.push([n[0], n[1]]);
    if (name === "fill" || name === "stroke") {
      // A cross is moveTo, lineTo (horizontal arm), moveTo, lineTo (vertical arm).
      for (let i = 0; name === "stroke" && i + 3 < open.points.length; i += 4) {
        const [a, b] = [open.points[i], open.points[i + 1]];
        if (a && b) {
          open.crosses.push({
            x: (a[0] + b[0]) / 2,
            y: a[1],
            arm: (b[0] - a[0]) / 2,
          });
        }
      }
      out.push({
        ...open,
        paint: name,
        style: state[name === "fill" ? "fillStyle" : "strokeStyle"] ?? "",
        alpha: Number(state.globalAlpha ?? 1),
        lineWidth: Number(state.lineWidth ?? Number.NaN),
      });
      open = undefined;
    }
  }
  return out;
}

const theme = {
  ...DEFAULT_THEME,
  gridSpacing: 20,
  gridMajorEvery: 5,
  gridMinorColor: "#808080",
  gridMajorColor: "#ffffff",
  gridMarkColor: "#a0a0a0",
};

function paint(
  gridPattern: GridPattern,
  viewport: Viewport = { zoom: 1, panX: 0, panY: 0 },
  size = { width: 200, height: 200, dpr: 1 },
): Pass[] {
  const fake = fakeContext();
  paintGrid(fake.ctx, testFrame(viewport, { ...theme, gridPattern }, size));
  return passes(fake).filter((p) => p.dots.length + p.points.length > 0);
}

describe("dots at grid points", () => {
  it("one fill for the minor dots, then one for the larger major dots where both grid indexes are major", () => {
    const [minor, major] = paint("dots");
    expect(minor?.paint).toBe("fill");
    // Both levels take the mark colour; a major dot is larger.
    expect(minor?.style).toBe("#a0a0a0");
    expect(major?.style).toBe("#a0a0a0");
    // World 0..200 at zoom 1: indexes 0..10 on each axis, majors at 0, 5 and 10. A major dot
    // is 2 pixels with its corner at the pixel edge 100, a minor one 1 pixel, the centre's pixel.
    expect(major?.dots.map((d) => [d.x + 0, d.y + 0])).toEqual(
      [0, 100, 200].flatMap((y) => [0, 100, 200].map((x) => [x, y])),
    );
    expect(major?.dots[0]?.side).toBe(2);
    expect(minor?.dots).toHaveLength(11 * 11 - 9);
    expect(minor?.dots).toContainEqual({ x: 20, y: 100, side: 1 });
    expect(minor?.dots).not.toContainEqual(
      expect.objectContaining({ x: 100, y: 100 }),
    );
    expect(minor?.points).toEqual([]);
  });

  it("every dot is a square of whole device pixels at a pixel ratio of 1.5", () => {
    const drawn = paint(
      "dots",
      { zoom: 1.37, panX: 13.3, panY: -7.9 },
      { width: 301, height: 203, dpr: 1.5 },
    );
    const [minor, major] = drawn;
    // 1 and 2 CSS pixels are 1.5 and 3 device pixels, rounded to 2 and 3.
    expect(minor?.dots[0]?.side).toBe(2);
    expect(major?.dots[0]?.side).toBe(3);
    for (const d of drawn.flatMap((p) => p.dots)) {
      expect(Number.isInteger(d.x) && Number.isInteger(d.y)).toBe(true);
    }
  });
});

describe("dot and cross levels follow the grid levels", () => {
  it("zoomed out, the dots step up a level and the minor dots fade", () => {
    // Zoom 0.12: 20 units are 2.4 px, so the level is 100 units, 12 px apart: half faded.
    const [minor, major] = paint("dots", { zoom: 0.12, panX: 0, panY: 0 });
    expect(minor?.alpha).toBeCloseTo(0.5);
    expect(major?.alpha).toBe(1);
    expect(minor?.dots).toContainEqual(
      expect.objectContaining({ x: 12, y: 12 }),
    );
  });

  it("where the minor marks would be invisible, only the major marks are drawn", () => {
    // Zoom 0.08: the level is 100 units, exactly 8 px apart.
    for (const p of ["dots", "crosses"] as const) {
      const drawn = paint(p, { zoom: 0.08, panX: 0, panY: 0 });
      expect(drawn, p).toHaveLength(1);
      expect(drawn[0]?.alpha).toBe(1);
    }
  });
});

describe("crosses: dots with a cross at every major point", () => {
  it("the minor points are the dots pattern's minor dots, one fill; the major points are crosses, one stroke", () => {
    const [minor, major] = paint("crosses");
    const [dotsMinor] = paint("dots");
    expect(minor?.paint).toBe("fill");
    expect(minor?.dots).toEqual(dotsMinor?.dots);
    expect(minor?.dots).toHaveLength(11 * 11 - 9);
    expect(minor?.style).toBe("#a0a0a0");
    expect(major?.paint).toBe("stroke");
    expect(major?.style).toBe("#a0a0a0");
    expect(major?.dots).toEqual([]);
    expect(major?.crosses.map((c) => [c.x, c.y])).toEqual(
      [0.5, 100.5, 200.5].flatMap((y) =>
        [0.5, 100.5, 200.5].map((x) => [x, y]),
      ),
    );
    // An arm of 4 CSS pixels, plus the half pixel to the pixel edge.
    expect(major?.crosses[0]?.arm).toBe(4.5);
  });

  it("every cross centre sits on a device pixel centre at a pixel ratio of 1.5, with lines one device pixel wide", () => {
    const dpr = 1.5;
    const drawn = paint(
      "crosses",
      { zoom: 1.37, panX: 13.3, panY: -7.9 },
      { width: 301, height: 203, dpr },
    );
    const strokes = drawn.filter((p) => p.paint === "stroke");
    expect(strokes).toHaveLength(1);
    // Marks are drawn in device pixels: a line width of 1 is one device pixel.
    for (const p of strokes) expect(p.lineWidth).toBe(1);
    const centres = strokes.flatMap((p) => p.crosses);
    expect(centres.length).toBeGreaterThanOrEqual(4);
    for (const c of centres) {
      for (const device of [c.x, c.y]) {
        expect(device - Math.floor(device)).toBe(0.5);
      }
      // 4 CSS pixels are 6 device pixels, plus the half pixel to the edge.
      expect(c.arm).toBe(6.5);
    }
  });
});
