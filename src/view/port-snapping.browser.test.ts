/// <reference types="@vitest/browser-playwright" />
import { describe, expect, it } from "vitest";
import { createGraphModel, type NodeRecord } from "../core/index.js";
import { cleanupScope, frames, makeHost, pixelAt } from "./browser-support.js";
import { mouse } from "./interact/input/input-test-support.js";
import type { ToolOptionsInput } from "./interact/tools/thresholds.js";
import { mountView } from "./mount-view.js";

const cleanup = cleanupScope();

/** Two 80 by 50 nodes with a port on each side: "Left" at (200, 150), "Right" at (400, 150). */
async function setup(options: ToolOptionsInput) {
  const model = createGraphModel();
  model.registry.register({
    type: "box",
    label: "Box",
    defaultSize: { width: 80, height: 50 },
    ports: () => [
      { direction: "input", placement: { x: 0, y: 0.5 }, typeKey: "pipe" },
      { direction: "output", placement: { x: 1, y: 0.5 }, typeKey: "pipe" },
    ],
  });
  model.createNode("box", { x: 200, y: 150 }, { title: "Left" });
  model.createNode("box", { x: 400, y: 150 }, { title: "Right" });
  const byTitle = (t: string): NodeRecord => {
    const n = model.reader.nodes().find((x) => x.title === t);
    if (!n) throw new Error(t);
    return n;
  };
  const view = mountView(makeHost(800, 400), {
    model,
    input: { platform: "other", toolOptions: options },
  });
  cleanup(() => view.dispose());
  await frames(3);
  const pos = (t: string) => model.reader.getNode(byTitle(t).id)?.position;
  return { model, view, pos, pointer: mouse(view) };
}

/** Whether any pixel of the row is not transparent, over a span of the canvas. */
function inked(
  canvas: HTMLCanvasElement,
  y: number,
  from: number,
  to: number,
): boolean {
  for (let x = from; x <= to; x++) {
    if (pixelAt(canvas, x, y)[3] > 0) return true;
  }
  return false;
}

describe("alignment guides", () => {
  it("levelling shows a guide on the interaction layer only, releasing clears it and one undo reverts the move", async () => {
    const { model, view, pos, pointer } = await setup({
      snapMode: "alignment",
      alignmentReach: 2,
    });
    // Left's right port is at (240, 150); Right's left port is at (360, 150).
    pointer.down(200, 150);
    pointer.move(230, 155, {});
    pointer.move(260, 155, {});
    await frames(3);
    // The moved port is levelled with y = 150 and the guide runs from it to the other port.
    expect(inked(view.canvases.interaction, 150, 300, 330)).toBe(true);
    expect(inked(view.canvases.scene, 150, 300, 330)).toBe(false);
    pointer.up(260, 155);
    await frames(3);
    expect(pos("Left")).toEqual({ x: 260, y: 150 });
    expect(inked(view.canvases.interaction, 150, 300, 330)).toBe(false);
    expect(model.historyState().undoLabel).toBe("Move");
    expect(model.reader.connections()).toHaveLength(0);
    model.undo();
    expect(pos("Left")).toEqual({ x: 200, y: 150 });
  });

  it("the guide is drawn in the theme token colour", async () => {
    const { view, pointer } = await setup({
      snapMode: "alignment",
      alignmentReach: 2,
    });
    view.setTheme({ alignmentGuideColor: "#ff0000" });
    pointer.down(200, 150);
    pointer.move(230, 155, {});
    pointer.move(260, 155, {});
    await frames(3);
    const [r, g, b] = pixelAt(view.canvases.interaction, 315, 150);
    expect(r).toBeGreaterThan(200);
    expect(g).toBeLessThan(80);
    expect(b).toBeLessThan(80);
    pointer.up(260, 155);
  });
});

describe("port snapping", () => {
  it("a moved port snaps onto another node's port with a ring, and a release moves the node and connects nothing", async () => {
    const { model, view, pos, pointer } = await setup({
      snapMode: "off",
      portSnapping: {},
    });
    // Left's right port (240, 150) dragged to 6 units from Right's left port (360, 150).
    pointer.down(200, 150);
    pointer.move(260, 150, {});
    pointer.move(326, 153, {});
    await frames(3);
    // The ring is around the target port; the selection colour is the default amber.
    const [r, g, b, a] = pixelAt(view.canvases.interaction, 360, 150 - 7);
    expect(a).toBeGreaterThan(0);
    expect(r).toBeGreaterThan(b);
    expect(g).toBeGreaterThan(b);
    pointer.up(326, 153);
    await frames(3);
    expect(pos("Left")).toEqual({ x: 320, y: 150 });
    expect(model.reader.connections()).toHaveLength(0);
    expect(model.historyState().undoLabel).toBe("Move");
    expect(pixelAt(view.canvases.interaction, 360, 150 - 7)[3]).toBe(0);
  });
});
