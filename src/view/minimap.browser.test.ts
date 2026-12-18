import { describe, expect, it, vi } from "vitest";
import { nodeId } from "../core/index.js";
import { buildModel, twoPortNode } from "../core/space/scene/scene-fixtures.js";
import {
  cleanupScope,
  frames,
  makeHost,
  pixelAt,
  selNode,
} from "./browser-support.js";
import { mouse } from "./interact/input/input-test-support.js";
import { mountView } from "./mount-view.js";
import { boxNodePainter } from "./render/registries/fallback-painters.js";
import { createPainterRegistries } from "./render/registries/painters.js";
import type { MinimapOptions } from "./view-types.js";

const cleanup = cleanupScope();
const RED: [number, number, number, number] = [255, 0, 0, 255];

function setup(
  minimap: MinimapOptions | false = { width: 100 },
  size: readonly [number, number] = [400, 200],
) {
  const model = buildModel([twoPortNode("a", 200, 100, { w: 60, h: 30 })]);
  const painters = createPainterRegistries();
  const painted = vi.fn();
  painters.nodes.replace("t", {
    ...boxNodePainter,
    paint(...args: Parameters<typeof boxNodePainter.paint>) {
      painted();
      boxNodePainter.paint(...args);
    },
  });
  const host = makeHost(size[0], size[1]);
  const view = mountView(host, {
    model,
    painters,
    theme: { nodeFill: "#ff0000" },
    minimap,
  });
  cleanup(() => view.dispose());
  return { model, view, host, painted };
}

const box = (view: { element: HTMLElement }) =>
  view.element.querySelector<HTMLElement>('[data-layer="minimap"]');
const move = (model: ReturnType<typeof buildModel>, x: number) => {
  const planned = model.plan({
    kind: "moveNodes",
    moves: [{ node: nodeId("a"), position: { x, y: 100 } }],
  });
  if (planned.kind !== "ready") throw new Error("move was not planned");
  model.submit(planned.patch);
};

describe("the minimap shows the main view's area, scaled down", () => {
  it("is as wide as asked, has the main view's shape and shows a node at the same relative place", async () => {
    const { view } = setup();
    await frames();
    const rect = box(view)?.getBoundingClientRect();
    expect(rect?.width).toBe(100);
    expect(rect?.height).toBe(50);
    // The node is at the centre of the 400 by 200 view, so at the centre of the 100 by 50 box.
    expect(pixelAt(view.canvases.minimap, 50, 25)).toEqual(RED);
    expect(pixelAt(view.canvases.minimap, 10, 10)[3]).toBe(0);
  });

  it("follows a pan and a zoom of the main view", async () => {
    const { view } = setup();
    await frames();
    view.viewport.set({ zoom: 1, panX: 80, panY: 0 });
    await frames();
    // 80 pixels of pan is 20 in a picture a quarter the size.
    expect(pixelAt(view.canvases.minimap, 70, 25)).toEqual(RED);
    expect(pixelAt(view.canvases.minimap, 50, 25)[3]).toBe(0);
    view.viewport.set({ zoom: 2, panX: 0, panY: 0 });
    await frames();
    // At zoom 2 the node's centre is at (400, 200) of the main view: the box's corner.
    expect(pixelAt(view.canvases.minimap, 99, 49)).toEqual(RED);
  });

  it("follows a resize of the main view with the same shape", async () => {
    const { view, host } = setup();
    await frames();
    host.style.height = "400px";
    await vi.waitFor(() => {
      expect(box(view)?.getBoundingClientRect().height).toBe(100);
    });
  });

  it("follows the model", async () => {
    const { model, view } = setup();
    await frames();
    move(model, 300);
    await frames();
    expect(pixelAt(view.canvases.minimap, 75, 25)).toEqual(RED);
    expect(pixelAt(view.canvases.minimap, 50, 25)[3]).toBe(0);
  });
});

describe("the minimap draws at the overview level without details", () => {
  it("calls no node painter and shows no selection", async () => {
    const { view, painted } = setup();
    await frames();
    const calls = painted.mock.calls.length;
    const before = view.canvases.minimap.toDataURL();
    // Only the minimap repaints: hide it and show it again.
    view.minimap.setVisible(false);
    view.minimap.setVisible(true);
    await frames();
    expect(painted.mock.calls.length).toBe(calls);
    view.selection.replace([selNode("a")]);
    await frames();
    expect(view.canvases.minimap.toDataURL()).toBe(before);
  });

  it("passes presses and the wheel through to the view beneath", async () => {
    const { view } = setup();
    await frames();
    const element = box(view);
    if (!element) throw new Error("no minimap");
    expect(getComputedStyle(element).pointerEvents).toBe("none");
    expect(getComputedStyle(view.canvases.minimap).pointerEvents).toBe("none");
    expect(element.getAttribute("aria-hidden")).toBe("true");
  });

  it("keeps a dragged node at rest until the drag is committed", async () => {
    const { model, view } = setup();
    await frames();
    view.viewport.set({ zoom: 1, panX: 0, panY: 0 });
    const m = mouse(view);
    m.down(200, 100);
    m.move(260, 100);
    m.move(300, 100);
    await frames();
    expect(pixelAt(view.canvases.minimap, 50, 25)).toEqual(RED);
    expect(pixelAt(view.canvases.minimap, 75, 25)[3]).toBe(0);
    m.up(300, 100);
    await frames();
    expect(model.reader.getNode(nodeId("a"))?.position.x).toBe(300);
    expect(pixelAt(view.canvases.minimap, 75, 25)).toEqual(RED);
  });

  it("paints nothing while nothing changes", async () => {
    const { view } = setup();
    await frames();
    const before = view.renderStats().framesPainted;
    await frames(8);
    expect(view.renderStats().framesPainted).toBe(before);
  });
});

describe("the minimap's placement", () => {
  const corners = [
    ["top-left", { left: true, top: true }],
    ["top-right", { left: false, top: true }],
    ["bottom-left", { left: true, top: false }],
    ["bottom-right", { left: false, top: false }],
  ] as const;

  it("sits in each corner with the inset, and follows a change at run time", async () => {
    const { view } = setup({ width: 100, inset: 10 });
    await frames();
    for (const [corner, where] of corners) {
      view.minimap.setPlacement(corner);
      await frames();
      const main = view.element.getBoundingClientRect();
      const r = box(view)?.getBoundingClientRect();
      if (!r) throw new Error("no minimap");
      expect(r.left - main.left).toBe(where.left ? 10 : 400 - 10 - 100);
      expect(r.top - main.top).toBe(where.top ? 10 : 200 - 10 - 50);
      // It still shows the main view's area.
      expect(pixelAt(view.canvases.minimap, 50, 25)).toEqual(RED);
    }
  });

  it("is not made without the option, and appears when a corner is asked for", async () => {
    const { view } = setup(false);
    await frames();
    expect(box(view)).toBeNull();
    expect(view.minimap.visible()).toBe(false);
    view.minimap.setPlacement("top-left");
    await frames();
    expect(box(view)).not.toBeNull();
    // The default width is 200, so the node is at the centre of a 200 by 100 box.
    expect(box(view)?.getBoundingClientRect().width).toBe(200);
    expect(pixelAt(view.canvases.minimap, 100, 50)).toEqual(RED);
  });

  it("paints nothing with none, and shows the current area when shown again", async () => {
    const { view } = setup();
    await frames();
    view.minimap.setPlacement("none");
    await frames();
    expect(box(view)?.style.display).toBe("none");
    view.viewport.set({ zoom: 1, panX: 80, panY: 0 });
    await frames();
    view.minimap.setPlacement("bottom-right");
    await frames();
    expect(pixelAt(view.canvases.minimap, 70, 25)).toEqual(RED);
  });

  it("a minimap hidden by setVisible keeps its corner and is not painted", async () => {
    const { view } = setup({ width: 100, inset: 10 });
    await frames();
    view.minimap.setVisible(false);
    await frames();
    expect(view.minimap.visible()).toBe(false);
    expect(view.minimap.placement()).toBe("bottom-right");
    const stats = view.renderStats().layers.minimap.lastPaintMs;
    view.viewport.set({ zoom: 1, panX: 40, panY: 0 });
    await frames();
    expect(view.renderStats().layers.minimap.lastPaintMs).toBe(stats);
  });
});

describe("the minimap's look follows the view's settings", () => {
  it("a colour given to the minimap shows there and the main view keeps its own", async () => {
    const { view } = setup({
      width: 100,
      theme: { nodeFill: "#00ff00" },
    });
    await frames();
    expect(pixelAt(view.canvases.minimap, 50, 25)).toEqual([0, 255, 0, 255]);
    expect(pixelAt(view.canvases.scene, 200, 100)).toEqual(RED);
  });

  it("the box takes its background and border from the theme tokens", async () => {
    const { view } = setup();
    await frames();
    view.setTheme({
      minimapFill: "rgb(1, 2, 3)",
      minimapStroke: "rgb(4, 5, 6)",
    });
    await frames();
    const style = getComputedStyle(box(view) as HTMLElement);
    expect(style.backgroundColor).toBe("rgb(1, 2, 3)");
    expect(style.borderTopColor).toBe("rgb(4, 5, 6)");
  });
});

describe("the minimap's options replace as a whole at run time", () => {
  it("a new width, inset and colour apply, and a field left out returns to its default", async () => {
    const { view } = setup({ width: 100, inset: 10 });
    await frames();
    view.minimap.setOptions({
      placement: "top-left",
      width: 120,
      inset: 20,
      theme: { nodeFill: "#00ff00" },
    });
    await frames();
    const main = view.element.getBoundingClientRect();
    const r = box(view)?.getBoundingClientRect();
    expect(r?.width).toBe(120);
    expect(r?.height).toBe(60);
    expect((r?.left ?? 0) - main.left).toBe(20);
    expect(pixelAt(view.canvases.minimap, 60, 30)).toEqual([0, 255, 0, 255]);
    view.minimap.setOptions({ placement: "top-left" });
    await frames();
    expect(box(view)?.getBoundingClientRect().width).toBe(200);
    expect(pixelAt(view.canvases.minimap, 100, 50)).toEqual(RED);
  });

  it("false removes the minimap", async () => {
    const { view } = setup();
    await frames();
    view.minimap.setOptions(false);
    await frames();
    expect(view.minimap.visible()).toBe(false);
    expect(view.minimap.placement()).toBe("none");
  });
});
