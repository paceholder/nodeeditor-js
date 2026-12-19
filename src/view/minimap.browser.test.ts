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
  /** One node only: the picture is large enough to show its fill. */
  alone = false,
) {
  // Two nodes far apart: the main view shows only the first.
  const model = buildModel([
    twoPortNode("a", 200, 100, { w: 60, h: 30 }),
    ...(alone ? [] : [twoPortNode("b", 1800, 100, { w: 60, h: 600 })]),
  ]);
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
const frameOf = (view: { element: HTMLElement }) =>
  view.element.querySelector<HTMLElement>("[data-minimap-frame]");
const move = (model: ReturnType<typeof buildModel>, x: number) => {
  const planned = model.plan({
    kind: "moveNodes",
    moves: [{ node: nodeId("a"), position: { x, y: 100 } }],
  });
  if (planned.kind !== "ready") throw new Error("move was not planned");
  model.submit(planned.patch);
};
/** The columns (device pixels) of the minimap canvas that hold a red node pixel. */
function redColumns(
  canvas: HTMLCanvasElement,
  rgb?: readonly [number, number, number],
): number[] {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  const columns = new Set<number>();
  for (let i = 0; i < data.length; i += 4) {
    // Small nodes are antialiased and mostly outline: any ink counts, or the colour asked for.
    const ink = (data[i + 3] ?? 0) > 60;
    if (
      ink &&
      (!rgb ||
        (Math.abs((data[i] ?? 0) - rgb[0]) < 40 &&
          Math.abs((data[i + 1] ?? 0) - rgb[1]) < 40 &&
          Math.abs((data[i + 2] ?? 0) - rgb[2]) < 40))
    ) {
      columns.add((i / 4) % width);
    }
  }
  return [...columns].sort((x, y) => x - y);
}
/** Count the paints of the minimap's canvas from now on. */
function countPaints(view: { canvases: { minimap: HTMLCanvasElement } }) {
  const spy = vi.spyOn(view.canvases.minimap, "getContext");
  cleanup(() => spy.mockRestore());
  return () => spy.mock.calls.length;
}

describe("the minimap shows the whole document and the main view's frame", () => {
  it("is as wide as asked, has the main view's shape and shows every node", async () => {
    const { view } = setup();
    await frames();
    const rect = box(view)?.getBoundingClientRect();
    expect(rect?.width).toBe(100);
    expect(rect?.height).toBe(50);
    const columns = redColumns(view.canvases.minimap);
    const dpr = window.devicePixelRatio;
    const left = columns.some((x) => x < 30 * dpr);
    const right = columns.some((x) => x > 70 * dpr);
    expect(left && right).toBe(true);
  });

  it("marks the main view's area with a frame that stays inside the box", async () => {
    const { view } = setup();
    await frames();
    const inside = (): void => {
      const f = frameOf(view)?.getBoundingClientRect();
      const b = box(view)?.getBoundingClientRect();
      if (!f || !b) throw new Error("no frame");
      expect(f.left).toBeGreaterThanOrEqual(b.left);
      expect(f.top).toBeGreaterThanOrEqual(b.top);
      expect(f.right).toBeLessThanOrEqual(b.right + 1);
      expect(f.bottom).toBeLessThanOrEqual(b.bottom + 1);
      expect(f.width).toBeLessThan(b.width);
    };
    inside();
    view.viewport.set({ zoom: 1, panX: -1500, panY: 0 });
    await frames();
    inside();
    view.viewport.set({ zoom: 1, panX: -90000, panY: 300 });
    await frames();
    inside();
    view.viewport.set({ zoom: 0.01, panX: 0, panY: 0 });
    await frames();
    inside();
  });

  it("moves the frame with a pan inside the document and sizes it with a zoom, painting no node", async () => {
    const { view } = setup();
    await frames();
    // Start with the main view inside the document, so the fit does not depend on it.
    view.viewport.set({ zoom: 1, panX: -500, panY: 0 });
    await frames();
    const paints = countPaints(view);
    const at = (): DOMRect => {
      const f = frameOf(view)?.getBoundingClientRect();
      if (!f) throw new Error("no frame");
      return f;
    };
    const first = at();
    view.viewport.set({ zoom: 1, panX: -900, panY: 0 });
    await frames();
    expect(at().left).toBeGreaterThan(first.left);
    expect(paints()).toBe(0);
    view.viewport.set({ zoom: 2, panX: -1800, panY: 0 });
    await frames();
    expect(at().width).toBeLessThan(first.width);
    expect(paints()).toBe(0);
  });

  it("repaints the nodes when the document grows past the picture", async () => {
    const { model, view } = setup();
    await frames();
    const paints = countPaints(view);
    move(model, 4000);
    await frames();
    expect(paints()).toBeGreaterThan(0);
  });

  it("holds both the document and the frame when the main view looks away", async () => {
    const { view } = setup();
    await frames();
    view.viewport.set({ zoom: 1, panX: -90000, panY: 0 });
    await frames();
    const f = frameOf(view)?.getBoundingClientRect();
    const b = box(view)?.getBoundingClientRect();
    expect(f && b && f.right <= b.right + 1 && f.left >= b.left).toBe(true);
    // The nodes are still in the picture, squeezed to the left.
    expect(redColumns(view.canvases.minimap).length).toBeGreaterThan(0);
  });

  it("keeps its size when nodes are added far away", async () => {
    const { model, view } = setup();
    await frames();
    move(model, 9000);
    await frames();
    const r = box(view)?.getBoundingClientRect();
    expect(r?.width).toBe(100);
    expect(r?.height).toBe(50);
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
    const before = redColumns(view.canvases.minimap);
    move(model, 900);
    await frames();
    expect(redColumns(view.canvases.minimap)).not.toEqual(before);
  });

  it("colours the frame from the theme tokens", async () => {
    const { view } = setup();
    await frames();
    view.setTheme({
      minimapFrameFill: "rgb(7, 8, 9)",
      minimapFrameStroke: "rgb(10, 11, 12)",
    });
    await frames();
    const style = getComputedStyle(frameOf(view) as HTMLElement);
    expect(style.backgroundColor).toBe("rgb(7, 8, 9)");
    expect(style.borderTopColor).toBe("rgb(10, 11, 12)");
  });

  it("without minimap colours of its own it follows the scheme: background, node border and selection", async () => {
    const { view } = setup();
    view.setTheme({
      backgroundColor: "rgb(250, 250, 250)",
      nodeStroke: "rgb(1, 2, 3)",
      selectionColor: "rgb(0, 0, 255)",
    });
    await frames();
    const boxStyle = getComputedStyle(box(view) as HTMLElement);
    const frameStyle = getComputedStyle(frameOf(view) as HTMLElement);
    // The box is the canvas colour, nearly opaque; the frame a faint wash of the accent.
    expect(boxStyle.backgroundColor).toMatch(/250, 250, 250|0\.98/);
    expect(boxStyle.borderTopColor).toBe("rgb(1, 2, 3)");
    expect(frameStyle.borderTopColor).toBe("rgb(0, 0, 255)");
    expect(frameStyle.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
  });
});

describe("the minimap draws plain rectangles without details", () => {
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

  it("takes presses itself, leaves its canvas to the box and is hidden from assistive technology", async () => {
    const { view } = setup();
    await frames();
    const element = box(view);
    if (!element) throw new Error("no minimap");
    expect(getComputedStyle(element).pointerEvents).toBe("auto");
    expect(getComputedStyle(view.canvases.minimap).pointerEvents).toBe("none");
    expect(element.getAttribute("aria-hidden")).toBe("true");
  });

  it("keeps a dragged node at rest until the drag is committed", async () => {
    const { model, view } = setup();
    await frames();
    view.viewport.set({ zoom: 1, panX: 0, panY: 0 });
    const before = view.canvases.minimap.toDataURL();
    const m = mouse(view);
    m.down(200, 100);
    m.move(260, 100);
    m.move(300, 100);
    await frames();
    expect(view.canvases.minimap.toDataURL()).toBe(before);
    m.up(300, 100);
    await frames();
    expect(model.reader.getNode(nodeId("a"))?.position.x).toBe(300);
    expect(view.canvases.minimap.toDataURL()).not.toBe(before);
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
      expect(redColumns(view.canvases.minimap).length).toBeGreaterThan(0);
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
    expect(redColumns(view.canvases.minimap).length).toBeGreaterThan(0);
  });

  it("paints nothing with none, and shows the picture again when shown", async () => {
    const { view } = setup();
    await frames();
    view.minimap.setPlacement("none");
    await frames();
    expect(box(view)?.style.display).toBe("none");
    view.viewport.set({ zoom: 1, panX: 80, panY: 0 });
    await frames();
    view.minimap.setPlacement("bottom-right");
    await frames();
    expect(redColumns(view.canvases.minimap).length).toBeGreaterThan(0);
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
    const { view } = setup(
      { width: 100, theme: { nodeFill: "#00ff00" } },
      [400, 200],
      true,
    );
    await frames();
    expect(
      redColumns(view.canvases.minimap, [0, 255, 0]).length,
    ).toBeGreaterThan(0);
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
    const { view } = setup({ width: 100, inset: 10 }, [400, 200], true);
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
    expect(
      redColumns(view.canvases.minimap, [0, 255, 0]).length,
    ).toBeGreaterThan(0);
    view.minimap.setOptions({ placement: "top-left" });
    await frames();
    expect(box(view)?.getBoundingClientRect().width).toBe(200);
    expect(redColumns(view.canvases.minimap).length).toBeGreaterThan(0);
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
