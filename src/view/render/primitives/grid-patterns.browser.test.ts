import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, type GridPattern } from "../theme/tokens.js";
import { createPaintFrame } from "./frame.js";
import { paintGrid } from "./grid.js";

const BLACK = [0, 0, 0];
const WHITE = [255, 255, 255];
const GREY = [128, 128, 128];
const MARK = [192, 192, 192];

/**
 * Paint the background of a 200 x 200 canvas at zoom 1 and no pan, with a 20-unit grid whose
 * major positions are every fifth (world 0, 100, 200), and return a pixel reader. Lines are
 * grey (minor) and white (major); marks are light grey.
 */
function paintPattern(gridPattern: GridPattern) {
  const canvas = document.createElement("canvas");
  canvas.width = 200;
  canvas.height = 200;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no 2D context");
  const theme = {
    ...DEFAULT_THEME,
    gridPattern,
    backgroundColor: "#000000",
    gridMinorColor: "#808080",
    gridMajorColor: "#ffffff",
    gridMarkColor: "#c0c0c0",
    gridSpacing: 20,
    gridMajorEvery: 5,
  };
  const frame = createPaintFrame(
    { width: 200, height: 200, dpr: 1 },
    { zoom: 1, panX: 0, panY: 0 },
    theme,
  );
  paintGrid(ctx, frame);
  return (x: number, y: number) =>
    Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3));
}

describe("background patterns on a real canvas", () => {
  it("lines: a major line at world 100 and a minor line at world 20 run across the layer", () => {
    const px = paintPattern("lines");
    expect(px(100, 50)).toEqual(WHITE);
    expect(px(20, 57)).toEqual(GREY);
    expect(px(10, 57)).toEqual(BLACK);
  });

  it("dots: a 2-pixel square where two major lines would cross, a 1-pixel square at another grid point, sharp edges, all in the mark colour, and nothing between them", () => {
    const px = paintPattern("dots");
    for (const [x, y] of [
      [100, 100],
      [101, 101],
    ] as const) {
      expect(px(x, y)).toEqual(MARK);
    }
    expect(px(99, 100)).toEqual(BLACK);
    expect(px(102, 100)).toEqual(BLACK);
    expect(px(20, 100)).toEqual(MARK);
    expect(px(19, 100)).toEqual(BLACK);
    expect(px(21, 100)).toEqual(BLACK);
    expect(px(20, 101)).toEqual(BLACK);
    expect(px(50, 100)).toEqual(BLACK);
    expect(px(100, 50)).toEqual(BLACK);
    expect(px(10, 10)).toEqual(BLACK);
  });

  it("crosses: a cross at each major point, the 1-pixel dot of the dots pattern at the other grid points, in the mark colour, and the background between them", () => {
    const px = paintPattern("crosses");
    // A major arm is 4 pixels from the centre pixel.
    for (const [x, y] of [
      [100, 100],
      [104, 100],
      [96, 100],
      [100, 96],
      [100, 104],
    ] as const) {
      expect(px(x, y)).toEqual(MARK);
    }
    expect(px(105, 100)).toEqual(BLACK);
    expect(px(95, 100)).toEqual(BLACK);
    expect(px(102, 102)).toEqual(BLACK);
    // A minor point is a single-pixel dot, not a cross.
    expect(px(20, 100)).toEqual(MARK);
    expect(px(21, 100)).toEqual(BLACK);
    expect(px(19, 100)).toEqual(BLACK);
    expect(px(20, 101)).toEqual(BLACK);
    expect(px(50, 100)).toEqual(BLACK);
  });

  it("none: only the background colour", () => {
    const px = paintPattern("none");
    for (const [x, y] of [
      [100, 100],
      [20, 100],
      [100, 50],
      [0, 0],
    ] as const) {
      expect(px(x, y)).toEqual(BLACK);
    }
  });
});
