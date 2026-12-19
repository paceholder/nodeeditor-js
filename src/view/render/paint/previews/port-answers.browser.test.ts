/// <reference types="@vitest/browser-playwright" />
/**
 * While a wire is dragged the ports near the pointer answer on the interaction layer: a
 * faint halo on those the rules allow, a fade on the others, and the port under the pointer
 * carries one answer (halo, growth, badge) with no ring around it and no point on it.
 */
import { describe, expect, it } from "vitest";
import {
  createDefaultConnectionPolicy,
  createGeometryScene,
  createGraphModel,
  nodeId,
  portId,
} from "../../../../core/index.js";
import {
  graphOps,
  twoPortNode,
} from "../../../../core/space/scene/scene-fixtures.js";
import {
  cleanupScope,
  frames,
  makeHost,
  pixelAt,
} from "../../../browser-support.js";
import { mouse } from "../../../interact/input/input-test-support.js";
import { mountView } from "../../../mount-view.js";
import { createPaintFrame } from "../../primitives/frame.js";
import { createPainterRegistries } from "../../registries/painters.js";
import { DEFAULT_THEME } from "../../theme/tokens.js";
import { paintPortAnswers } from "./port-answers.js";

const cleanup = cleanupScope();

/** s's right port at (60, 150); b's left port at (160, 110); c's left port at (160, 190). */
async function mount() {
  const model = createGraphModel({
    connectionPolicy: createDefaultConnectionPolicy({
      compatible: (a, b) =>
        a.id === "cL" || b.id === "cL" ? "c takes nothing" : true,
    }),
  });
  model.submit({
    ops: graphOps([
      twoPortNode("s", 40, 150, { w: 40, h: 20 }),
      twoPortNode("b", 180, 110, { w: 40, h: 20 }),
      twoPortNode("c", 180, 190, { w: 40, h: 20 }),
    ]),
  });
  const view = mountView(makeHost(400, 300), { model });
  cleanup(() => view.dispose());
  await frames();
  const alpha = (x: number, y: number) =>
    pixelAt(view.canvases.interaction, x, y)[3] ?? 0;
  return { view, alpha };
}

describe("Ports near a dragged wire answer", () => {
  it("a rejected port is faded before the pointer reaches it, and nothing is drawn around an allowed one", async () => {
    const { view, alpha } = await mount();
    const m = mouse(view);
    m.down(60, 150);
    m.move(110, 150);
    await frames(2);
    // Well beside b's port, even grown, nothing; c's port centre is under a fade.
    expect(alpha(160 - 12, 110)).toBe(0);
    expect(alpha(160, 190)).toBeGreaterThan(120);
    m.up(110, 150);
  });

  it("on an accepting port: nothing around it and no point at the wire's end", async () => {
    const { view, alpha } = await mount();
    const m = mouse(view);
    m.down(60, 150);
    m.move(110, 130);
    m.move(160, 110);
    await frames(2);
    // The port grown 1.8 times reaches 7.2 px; nothing is drawn past it.
    expect(alpha(160, 110 - 9)).toBe(0);
    expect(alpha(160, 110 - 5)).toBeGreaterThan(0);
    m.up(160, 110);
  });
});

describe("A port waiting for the backend stays neutral", () => {
  /** The pixel just past b's grown port when the port under the pointer is in `state`. */
  function pastPort(state: "compatible" | "pending") {
    const model = createGraphModel();
    model.submit({
      ops: graphOps([
        twoPortNode("a", 40, 50, { w: 40, h: 20 }),
        twoPortNode("b", 160, 50, { w: 40, h: 20 }),
      ]),
    });
    const scene = createGeometryScene(model);
    cleanup(() => scene.dispose());
    const canvas = document.createElement("canvas");
    canvas.width = 220;
    canvas.height = 100;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    const theme = {
      ...DEFAULT_THEME,
      selectionColor: "#0000ff",
      textColor: "#00ff00",
    };
    const frame = createPaintFrame(
      { width: 220, height: 100, dpr: 1 },
      { zoom: 1, panX: 0, panY: 0 },
      theme,
    );
    const target = { node: nodeId("b"), port: portId("bL") };
    paintPortAnswers(
      ctx,
      { reader: model.reader, scene, painters: createPainterRegistries() },
      frame,
      {
        target,
        candidates: [
          {
            endpoint: target,
            evaluation: {
              state,
              occupiedMark: false,
              reason: undefined,
              code: undefined,
            },
          },
        ],
        nearby: [{ endpoint: target, distancePx: 0, passes: true }],
      },
    );
    // Above the grown port (radius 7.2).
    return [...ctx.getImageData(140, 50 - 10, 1, 1).data];
  }

  it("neither an accepted nor a pending port has anything drawn around it", () => {
    expect(pastPort("compatible")[3]).toBe(0);
    expect(pastPort("pending")[3]).toBe(0);
  });
});

describe("A rejection explains itself in a callout that points at the port", () => {
  it("a rejected port under the pointer shows the callout in its own fill, below the port when the wire comes from above", async () => {
    const { view } = await mount();
    view.setTheme({ calloutFill: "#ff00ff", nodeShadowColor: "transparent" });
    const m = mouse(view);
    m.down(60, 150);
    m.move(110, 170);
    m.move(160, 190);
    await frames(2);
    // c's port at (160, 190); the wire comes from (60, 150), above it.
    const inside = pixelAt(view.canvases.interaction, 200, 190 + 16 + 22);
    expect([...inside].slice(0, 3)).toEqual([255, 0, 255]);
    m.up(160, 190);
  });
});
