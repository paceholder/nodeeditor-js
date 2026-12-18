import { describe, expect, it } from "vitest";
import { mirrorViewport } from "./minimap-viewport.js";

describe("the minimap shows the main view's area corner to corner", () => {
  it("has the main view's shape at its own width", () => {
    const g = mirrorViewport(
      { zoom: 1, panX: 0, panY: 0 },
      { width: 1000, height: 500 },
      200,
    );
    expect(g).toMatchObject({ width: 200, height: 100, scale: 0.2 });
  });

  it("puts every world point at the same relative position as the main view", () => {
    const main = { zoom: 1.5, panX: 120, panY: -40 };
    const size = { width: 800, height: 600 };
    const g = mirrorViewport(main, size, 160);
    expect(g).toBeDefined();
    if (!g) return;
    for (const [x, y] of [
      [0, 0],
      [100, 50],
      [-300, 410],
    ] as const) {
      const mainAt = {
        x: x * main.zoom + main.panX,
        y: y * main.zoom + main.panY,
      };
      const miniAt = {
        x: x * g.viewport.zoom + g.viewport.panX,
        y: y * g.viewport.zoom + g.viewport.panY,
      };
      expect(miniAt.x / g.width).toBeCloseTo(mainAt.x / size.width, 10);
      expect(miniAt.y / g.height).toBeCloseTo(mainAt.y / size.height, 10);
    }
  });

  it("follows a taller main view with a taller picture", () => {
    const v = { zoom: 1, panX: 0, panY: 0 };
    const short = mirrorViewport(v, { width: 800, height: 400 }, 200);
    const tall = mirrorViewport(v, { width: 800, height: 800 }, 200);
    expect(short?.height).toBe(100);
    expect(tall?.height).toBe(200);
  });

  it("has nothing to show while a size is zero or not a number", () => {
    const v = { zoom: 1, panX: 0, panY: 0 };
    expect(mirrorViewport(v, { width: 0, height: 100 }, 200)).toBeUndefined();
    expect(mirrorViewport(v, { width: 100, height: 0 }, 200)).toBeUndefined();
    expect(mirrorViewport(v, { width: 100, height: 100 }, 0)).toBeUndefined();
    expect(
      mirrorViewport(v, { width: 100, height: 100 }, Number.NaN),
    ).toBeUndefined();
  });
});
