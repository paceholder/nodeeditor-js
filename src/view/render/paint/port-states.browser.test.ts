/// <reference types="@vitest/browser-playwright" />
/**
 * Connected ports are filled and free ports are rings, with the same outer edge, in both
 * schemes: size never says "connected".
 */
import { describe, expect, it } from "vitest";
import {
  buildModel,
  twoPortNode,
} from "../../../core/space/scene/scene-fixtures.js";
import {
  cleanupScope,
  frames,
  makeHost,
  pixelAt,
} from "../../browser-support.js";
import { mouse } from "../../interact/input/input-test-support.js";
import { mountView } from "../../mount-view.js";
import { createPainterRegistries } from "../registries/painters.js";

const cleanup = cleanupScope();
const PORT = [255, 0, 0];
const NODE = [0, 0, 255];

/** a at (100, 150) and b at (300, 150), 80 x 40; aR is wired to bL, aL is free. */
async function mount() {
  const model = buildModel(
    [
      twoPortNode("a", 100, 150, { w: 80, h: 40 }),
      twoPortNode("b", 300, 150, { w: 80, h: 40 }),
    ],
    [["c", "a", "aR", "b", "bL"]],
  );
  const painters = createPainterRegistries();
  painters.nodes.replace("t", { paint: () => {} });
  painters.connections.replace("default", { paint: () => {} });
  const view = mountView(makeHost(400, 300), {
    model,
    painters,
    theme: {
      portFill: "#ff0000",
      nodeFill: "#0000ff",
      portRadius: 6,
    },
  });
  cleanup(() => view.dispose());
  await frames();
  const rgb = (x: number, y: number) =>
    pixelAt(view.canvases.scene, x, y).slice(0, 3);
  const alpha = (x: number, y: number) => pixelAt(view.canvases.scene, x, y)[3];
  return { view, rgb, alpha };
}

describe("Connected ports are filled and free ports hollow", () => {
  it("a connected port is filled in its colour; a free one is a ring of it around the node fill", async () => {
    const { rgb } = await mount();
    // aR at (140, 150) is connected; aL at (60, 150) is free.
    expect(rgb(140, 150)).toEqual(PORT);
    expect(rgb(60, 150)).toEqual(NODE);
    // The free port's ring, 1.5 px wide just inside its 6 px radius (edges are smoothed).
    const ring = rgb(60, 150 - 6);
    expect(ring[0]).toBeGreaterThan(240);
    expect(ring[2]).toBeLessThan(15);
  });

  it("both have the same outer edge", async () => {
    const { alpha } = await mount();
    for (const x of [60, 140]) {
      expect(alpha(x, 150 - 5)).toBeGreaterThan(200);
      expect(alpha(x, 150 - 8)).toBe(0);
    }
  });
});

describe("The port under the pointer grows, with an optional halo", () => {
  it("a hovered port grows by 1.4 about its anchor and shrinks back when the pointer leaves", async () => {
    const { view, alpha } = await mount();
    // aL at (60, 150), radius 6: 8 px out is outside it, but inside 6 x 1.4 = 8.4.
    expect(alpha(60, 150 - 8)).toBe(0);
    mouse(view).move(60, 150);
    await frames(2);
    expect(alpha(60, 150 - 8)).toBeGreaterThan(100);
    mouse(view).move(20, 280);
    await frames(2);
    expect(alpha(60, 150 - 8)).toBe(0);
  });

  it("nothing is drawn around the port under the pointer, only the port grown", async () => {
    const { view, alpha } = await mount();
    mouse(view).move(60, 150);
    await frames(2);
    expect(alpha(60, 150 - 11)).toBe(0);
  });
});
