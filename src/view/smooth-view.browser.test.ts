import { describe, expect, it } from "vitest";
import { buildModel, twoPortNode } from "../core/space/scene/scene-fixtures.js";
import { cleanupScope, frames, makeHost, until } from "./browser-support.js";
import { mountView } from "./mount-view.js";

const cleanup = cleanupScope();

function setup() {
  const model = buildModel([
    twoPortNode("a", 0, 0, { w: 100, h: 50 }),
    twoPortNode("b", 1000, 600, { w: 100, h: 50 }),
  ]);
  const view = mountView(makeHost(600, 400), { model });
  cleanup(() => view.dispose());
  view.viewport.set({ zoom: 1, panX: 0, panY: 0 });
  return view;
}

describe("smooth zoom and fit", () => {
  it("a smooth zoom in takes several frames and ends on the step's zoom", async () => {
    const view = setup();
    view.commands.run("view.zoomIn", { factor: 1.4, smooth: true });
    expect(view.viewport.get().zoom).toBe(1);
    // The first frame only starts the clock, so wait for the first step instead of
    // counting frames: a slow runner may need more of them.
    await until(() => view.viewport.get().zoom > 1);
    expect(view.viewport.get().zoom).toBeLessThan(1.4);
    await until(() => Math.abs(view.viewport.get().zoom - 1.4) < 1e-6);
  });

  it("quick smooth presses add up to the combined zoom", async () => {
    const view = setup();
    for (let i = 0; i < 3; i++)
      view.commands.run("view.zoomIn", { factor: 1.4, smooth: true });
    await until(() => Math.abs(view.viewport.get().zoom - 1.4 ** 3) < 1e-6);
  });

  it("a smooth fit ends where the jumping fit ends", async () => {
    const view = setup();
    view.commands.run("view.fitAll");
    const jumped = view.viewport.get();
    view.viewport.set({ zoom: 1, panX: 0, panY: 0 });
    view.commands.run("view.fitAll", { smooth: true });
    expect(view.viewport.get().zoom).toBe(1);
    await until(() => Math.abs(view.viewport.get().zoom - jumped.zoom) < 1e-4);
    await frames(4);
    expect(view.viewport.get().panX).toBeCloseTo(jumped.panX, 1);
    expect(view.viewport.get().panY).toBeCloseTo(jumped.panY, 1);
  });

  it("a pan by the app stops the movement where the viewport is", async () => {
    const view = setup();
    view.commands.run("view.zoomIn", { factor: 4, smooth: true });
    await frames(2);
    view.viewport.set({ zoom: 1.2, panX: 5, panY: 5 });
    await frames(20);
    expect(view.viewport.get()).toEqual({ zoom: 1.2, panX: 5, panY: 5 });
  });

  it("a command without smooth still jumps", () => {
    const view = setup();
    view.commands.run("view.zoomIn", { factor: 2 });
    expect(view.viewport.get().zoom).toBe(2);
  });
});
