/// <reference types="@vitest/browser-playwright" />
import { describe, expect, it } from "vitest";
import { viewportToWorld } from "../core/index.js";
import {
  buildModel,
  graphOps,
  twoPortNode,
} from "../core/space/scene/scene-fixtures.js";
import { cleanupScope, frames, makeHost } from "./browser-support.js";
import type { ViewOptions } from "./mount-view.js";
import { mountView } from "./mount-view.js";

const cleanup = cleanupScope();

const spread = () =>
  buildModel([
    twoPortNode("a", 0, 0),
    twoPortNode("b", 2000, 1200),
    twoPortNode("c", -500, 900),
  ]);

function mounted(options: Partial<ViewOptions>) {
  const host = makeHost(500, 300);
  const view = mountView(host, { model: spread(), ...options });
  cleanup(() => view.dispose());
  return view;
}

describe("initial fit", () => {
  it("Fit on first load: all nodes visible with the padding, once", async () => {
    const view = mounted({ initialFit: { paddingPx: 20 } });
    let changes = 0;
    view.on("viewport", () => changes++);
    await frames();
    const v = view.viewport.get();
    expect(v.zoom).toBeLessThan(1);
    // The spread content ends up inside the container minus the padding.
    const topLeft = viewportToWorld(v, { x: 20, y: 20 });
    const bottomRight = viewportToWorld(v, { x: 480, y: 280 });
    expect(topLeft.x).toBeLessThanOrEqual(-500);
    expect(bottomRight.x).toBeGreaterThanOrEqual(2000);
    expect(topLeft.y).toBeLessThanOrEqual(0);
    expect(bottomRight.y).toBeGreaterThanOrEqual(1200);
    // Fit happened once: a later resize of the host does not refit.
    const fitted = view.viewport.get();
    view.element.parentElement?.style.setProperty("width", "400px");
    await frames();
    expect(view.viewport.get()).toEqual(fitted);
    expect(changes).toBe(1);
  });

  it("Fit on first load: a minimum zoom stops the fit there, with the content still centred", async () => {
    const view = mounted({ initialFit: { minZoom: 0.5 } });
    await frames();
    const v = view.viewport.get();
    expect(v.zoom).toBe(0.5);
    // The middle of the content's extent (-500..2000+, 0..1200+) is at the container's middle.
    const centre = viewportToWorld(v, { x: 250, y: 150 });
    expect(centre.x).toBeGreaterThan(700);
    expect(centre.x).toBeLessThan(800);
    expect(centre.y).toBeGreaterThan(580);
    expect(centre.y).toBeLessThan(680);
  });

  it("Fit on first load: skipped with an initial viewport", async () => {
    const initialViewport = { zoom: 1, panX: 7, panY: 9 };
    const view = mounted({ initialFit: true, initialViewport });
    await frames();
    expect(view.viewport.get()).toEqual(initialViewport);
  });

  it("Fit on first load: without the option the viewport stays at the default", async () => {
    const view = mounted({});
    await frames();
    expect(view.viewport.get()).toEqual({ zoom: 1, panX: 0, panY: 0 });
  });

  describe("a model that is empty at the first layout", () => {
    const content = () =>
      graphOps([
        twoPortNode("a", 0, 0),
        twoPortNode("b", 2000, 1200),
        twoPortNode("c", -500, 900),
      ]);

    it("fits the first content when it arrives, once", async () => {
      const model = buildModel([]);
      const view = mounted({ model, initialFit: { paddingPx: 20 } });
      await frames();
      expect(view.viewport.get()).toEqual({ zoom: 1, panX: 0, panY: 0 });
      model.submit({ ops: content() });
      await frames();
      const fitted = view.viewport.get();
      expect(fitted.zoom).toBeLessThan(1);
      const topLeft = viewportToWorld(fitted, { x: 20, y: 20 });
      const bottomRight = viewportToWorld(fitted, { x: 480, y: 280 });
      expect(topLeft.x).toBeLessThanOrEqual(-500);
      expect(bottomRight.x).toBeGreaterThanOrEqual(2000);
      // A later change of the content does not fit again.
      model.submit({ ops: graphOps([twoPortNode("d", 5000, 5000)]) });
      await frames();
      expect(view.viewport.get()).toEqual(fitted);
    });

    it("does not fit content that arrives after the user moved the view", async () => {
      const model = buildModel([]);
      const view = mounted({ model, initialFit: true });
      await frames();
      view.viewport.panBy(30, 10);
      const moved = view.viewport.get();
      model.submit({ ops: content() });
      await frames();
      expect(view.viewport.get()).toEqual(moved);
    });

    it("does not wait for content when an initial viewport is given", async () => {
      const model = buildModel([]);
      const initialViewport = { zoom: 1, panX: 7, panY: 9 };
      const view = mounted({ model, initialFit: true, initialViewport });
      await frames();
      model.submit({ ops: content() });
      await frames();
      expect(view.viewport.get()).toEqual(initialViewport);
    });
  });
});
