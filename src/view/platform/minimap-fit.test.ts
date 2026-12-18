import { describe, expect, it } from "vitest";
import type { Rect, Viewport } from "../../core/index.js";
import { fitArea, fitMinimap, viewArea } from "./minimap-fit.js";

const size = { width: 1000, height: 500 };
const doc = (x: number, y: number, w: number, h: number) =>
  ({ x, y, w, h }) as Rect<"world">;

function fitFor(
  main: Viewport,
  document: Rect<"world"> | undefined,
  width = 200,
) {
  const fit = fitMinimap(main, size, width, fitArea(main, size, document));
  if (!fit) throw new Error("no fit");
  return fit;
}

const insideBox = (f: ReturnType<typeof fitFor>) => {
  const eps = 1e-6;
  expect(f.frame.x).toBeGreaterThanOrEqual(-eps);
  expect(f.frame.y).toBeGreaterThanOrEqual(-eps);
  expect(f.frame.x + f.frame.w).toBeLessThanOrEqual(f.width + eps);
  expect(f.frame.y + f.frame.h).toBeLessThanOrEqual(f.height + eps);
};

describe("the minimap fit of the document and the main view's area", () => {
  it("has the main view's shape at the wanted width", () => {
    expect(fitFor({ zoom: 1, panX: 0, panY: 0 }, undefined)).toMatchObject({
      width: 200,
      height: 100,
    });
  });

  it("keeps the frame inside the box for every viewport and document", () => {
    const docs = [
      undefined,
      doc(0, 0, 10, 10),
      doc(-50000, -20000, 100000, 40000),
      doc(300, 300, 4000, 90),
    ];
    for (const d of docs) {
      for (const zoom of [0.05, 1, 40]) {
        for (const [panX, panY] of [
          [0, 0],
          [-90000, 400],
          [5000, -7000],
        ] as const) {
          insideBox(fitFor({ zoom, panX, panY }, d));
        }
      }
    }
  });

  it("shows an empty model as the frame alone, centred", () => {
    const f = fitFor({ zoom: 1, panX: 0, panY: 0 }, undefined);
    expect(f.frame.x + f.frame.w / 2).toBeCloseTo(100);
    expect(f.frame.y + f.frame.h / 2).toBeCloseTo(50);
  });

  it("does not move the picture when the main view pans inside the document", () => {
    const d = doc(0, 0, 10000, 5000);
    const a = fitFor({ zoom: 1, panX: -100, panY: -100 }, d);
    const b = fitFor({ zoom: 1, panX: -3000, panY: -2000 }, d);
    expect(b.viewport).toEqual(a.viewport);
    expect(b.frame.x).toBeGreaterThan(a.frame.x);
  });

  it("holds both the document and the frame when the view looks away", () => {
    const d = doc(0, 0, 1000, 500);
    const f = fitFor({ zoom: 1, panX: -50000, panY: 0 }, d);
    insideBox(f);
    expect(f.toWorld(0, 0).x).toBeLessThan(0);
  });

  it("scales a tiny and a huge document down or up to the box", () => {
    const tiny = fitFor({ zoom: 1, panX: 0, panY: 0 }, doc(0, 0, 1, 1));
    const huge = fitFor({ zoom: 1, panX: 0, panY: 0 }, doc(0, 0, 1e7, 5e6));
    expect(tiny.scale).toBeGreaterThan(huge.scale);
    insideBox(tiny);
    insideBox(huge);
  });

  it("maps a box point back to the world point drawn there", () => {
    const main = { zoom: 2, panX: -300, panY: 80 };
    const f = fitFor(main, doc(-400, -100, 3000, 900));
    const world = f.toWorld(70, 30);
    expect(world.x * f.viewport.zoom + f.viewport.panX).toBeCloseTo(70);
    expect(world.y * f.viewport.zoom + f.viewport.panY).toBeCloseTo(30);
    const mid = f.toWorld(f.frame.x + f.frame.w / 2, f.frame.y + f.frame.h / 2);
    const v = viewArea(main, size);
    expect(mid.x).toBeCloseTo(v.x + v.w / 2);
  });

  it("follows a resize of the main view", () => {
    const main = { zoom: 1, panX: 0, panY: 0 };
    const tall = fitMinimap(
      main,
      { width: 1000, height: 1000 },
      200,
      fitArea(main, { width: 1000, height: 1000 }, undefined),
    );
    expect(tall?.height).toBe(200);
  });

  it("has no picture while the view or the width has no size", () => {
    const main = { zoom: 1, panX: 0, panY: 0 };
    const area = doc(0, 0, 1, 1);
    expect(
      fitMinimap(main, { width: 0, height: 10 }, 200, area),
    ).toBeUndefined();
    expect(fitMinimap(main, size, 0, area)).toBeUndefined();
  });
});
