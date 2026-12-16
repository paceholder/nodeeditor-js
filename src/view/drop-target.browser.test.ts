/// <reference types="@vitest/browser-playwright" />
import { describe, expect, it } from "vitest";
import {
  cleanupScope,
  frames,
  makeHost,
  pixelAt,
  until,
} from "./browser-support.js";
import { clipboardModel } from "./interact/clipboard/clipboard-fixtures.js";
import type { DropEvent, DropItem } from "./interact/drop-target/drop-types.js";
import { mountView } from "./mount-view.js";
import type { ViewOptions } from "./view-types.js";

const cleanup = cleanupScope();

const item = (over: Partial<DropItem> = {}): DropItem => ({
  payload: { component: "pump" },
  size: { width: 60, height: 40 },
  ...over,
});

function mounted(options: Partial<ViewOptions> = {}) {
  const view = mountView(makeHost(600, 400), {
    model: clipboardModel([], []),
    ...options,
  });
  cleanup(() => view.dispose());
  const box = view.element.getBoundingClientRect();
  const drops: DropEvent[] = [];
  view.on("drop", (e) => drops.push(e));
  return {
    view,
    drops,
    at: (x: number, y: number) => [box.left + x, box.top + y] as const,
  };
}

describe("drop target for content dragged in from outside", () => {
  it("the ghost follows the pointer, and cancel clears it", async () => {
    const { view, at } = mounted();
    const result = view.dropTarget.update(...at(200, 150), item());
    expect(result).toMatchObject({
      inside: true,
      position: { x: 200, y: 150 },
      topLeft: { x: 170, y: 130 },
    });
    expect(result.rejection).toBeUndefined();
    await frames();
    expect(pixelAt(view.canvases.interaction, 200, 150)[3]).toBeGreaterThan(0);
    view.dropTarget.update(...at(400, 300), item());
    await frames();
    expect(pixelAt(view.canvases.interaction, 200, 150)[3]).toBe(0);
    expect(pixelAt(view.canvases.interaction, 400, 300)[3]).toBeGreaterThan(0);
    view.dropTarget.cancel();
    await frames();
    expect(pixelAt(view.canvases.interaction, 400, 300)[3]).toBe(0);
  });

  it("a pointer outside the view draws no ghost and reports it", async () => {
    const { view, at } = mounted();
    view.dropTarget.update(...at(200, 150), item());
    const outside = view.dropTarget.update(...at(900, 150), item());
    expect(outside).toEqual({ inside: false });
    await frames();
    expect(pixelAt(view.canvases.interaction, 200, 150)[3]).toBe(0);
  });

  it("with a grid step the ghost's corner snaps and the event reports the centre and the corner", async () => {
    const { view, drops, at } = mounted({
      input: { toolOptions: { gridStep: 20 } },
    });
    const result = view.dropTarget.update(...at(203, 157), item());
    expect(result.topLeft).toEqual({ x: 180, y: 140 });
    expect(result.position).toEqual({ x: 210, y: 160 });
    view.dropTarget.release();
    expect(drops).toEqual([
      {
        payload: { component: "pump" },
        position: { x: 210, y: 160 },
        topLeft: { x: 180, y: 140 },
      },
    ]);
  });

  it("with the off snapping mode the ghost follows the pointer even with a grid step", async () => {
    const { view, at } = mounted({
      input: { toolOptions: { gridStep: 20, snapMode: "off" } },
    });
    const result = view.dropTarget.update(...at(203, 157), item());
    expect(result.position).toEqual({ x: 203, y: 157 });
  });

  it("release raises exactly one event and clears the ghost", async () => {
    const { view, drops, at } = mounted();
    view.dropTarget.update(...at(200, 150), item());
    view.dropTarget.release();
    view.dropTarget.release();
    expect(drops).toHaveLength(1);
    await frames();
    expect(pixelAt(view.canvases.interaction, 200, 150)[3]).toBe(0);
  });

  it("release after the pointer left the view, or after cancel, raises nothing", () => {
    const { view, drops, at } = mounted();
    view.dropTarget.update(...at(200, 150), item());
    view.dropTarget.update(...at(900, 150), item());
    view.dropTarget.release();
    view.dropTarget.update(...at(200, 150), item());
    view.dropTarget.cancel();
    view.dropTarget.release();
    expect(drops).toEqual([]);
  });

  it("the app's answer to the event is the ordinary create command", () => {
    const model = clipboardModel([], []);
    const { view, at } = mounted({ model });
    view.on("drop", (e) =>
      model.execute({ kind: "createNode", type: "t", position: e.position }),
    );
    view.dropTarget.update(...at(200, 150), item({ nodeType: "t" }));
    view.dropTarget.release();
    expect(model.reader.nodes()).toHaveLength(1);
    expect(model.reader.nodes()[0]?.position).toEqual({ x: 200, y: 150 });
    // One history entry: a single undo takes the node away again.
    model.undo();
    expect(model.reader.nodes()).toHaveLength(0);
  });

  it("a locked view refuses, shows the refused state and raises no drop event", () => {
    const { view, drops, at } = mounted({ locked: true });
    const result = view.dropTarget.update(...at(200, 150), item());
    expect(result.inside).toBe(true);
    expect(result.rejection?.code).toBe("capability-denied");
    view.dropTarget.release();
    expect(drops).toEqual([]);
  });

  it("locking during a drag clears the ghost and ends it", async () => {
    const { view, drops, at } = mounted();
    view.dropTarget.update(...at(200, 150), item());
    view.setLocked(true);
    view.dropTarget.release();
    expect(drops).toEqual([]);
    await frames();
    expect(pixelAt(view.canvases.interaction, 200, 150)[3]).toBe(0);
  });

  it("a node type the model may not create is refused up front with the create command's code", () => {
    const model = clipboardModel([], [], {
      capabilityDefaults: { create: false },
    });
    const { view, drops, at } = mounted({ model });
    const result = view.dropTarget.update(
      ...at(200, 150),
      item({ nodeType: "t" }),
    );
    expect(result.rejection?.code).toBe("not-creatable");
    view.dropTarget.release();
    expect(drops).toEqual([]);
  });

  it("a model that cannot be edited refuses every drop", () => {
    const full = clipboardModel([], []);
    const { view, at } = mounted({
      model: { reader: full.reader, on: full.on },
    });
    expect(
      view.dropTarget.update(...at(200, 150), item()).rejection?.code,
    ).toBe("capability-denied");
  });

  it("the ghost draws the item's icon in its tint", async () => {
    const { view, at } = mounted({
      assets: {
        resolve: async () => ({
          kind: "svg",
          text: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 10 10"><rect width="10" height="10" fill="currentColor"/></svg>',
        }),
      },
    });
    const drawn = () => {
      view.dropTarget.update(
        ...at(200, 150),
        item({ icon: { asset: "pump", tint: "#ff0000" } }),
      );
    };
    drawn();
    await until(() => {
      const [r, g, b] = pixelAt(view.canvases.interaction, 200, 150);
      return r > g + 80 && r > b + 80;
    });
  });

  it("calls after dispose do nothing and raise no event", async () => {
    const { view, drops, at } = mounted();
    view.dropTarget.update(...at(200, 150), item());
    view.dispose();
    expect(view.dropTarget.update(...at(200, 150), item())).toEqual({
      inside: false,
    });
    view.dropTarget.release();
    expect(drops).toEqual([]);
  });
});
