/// <reference types="@vitest/browser-playwright" />
import { describe, expect, it } from "vitest";
import {
  createBezierRouter,
  createGeometryScene,
  nodeId,
  portId,
} from "../../../../core/index.js";
import {
  buildModel,
  twoPortNode,
} from "../../../../core/space/scene/scene-fixtures.js";
import { cleanupScope, frames, makeHost } from "../../../browser-support.js";
import { mountView } from "../../../mount-view.js";
import { createPaintFrame, setMatrix } from "../../primitives/frame.js";
import { DEFAULT_THEME } from "../../theme/tokens.js";
import { paintConnectPreview } from "./connect-preview-painter.js";

const cleanup = cleanupScope();
const theme = {
  ...DEFAULT_THEME,
  connectionWidth: 4,
  connectionKindOverrides: { default: { connectionColor: "#ff0000" } },
};
const nodes = [twoPortNode("a", 40, 50), twoPortNode("b", 160, 50)];

/** How many pixels are the kind's pure red: the colour of the wire, not of a glyph. */
function redPixels(canvas: HTMLCanvasElement): number {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (
      (data[i] ?? 0) > 240 &&
      (data[i + 1] ?? 255) < 20 &&
      (data[i + 2] ?? 255) < 20 &&
      (data[i + 3] ?? 0) > 240
    )
      count++;
  }
  return count;
}

function previewCanvas(connectionKind: string | undefined): HTMLCanvasElement {
  const model = buildModel(nodes);
  const scene = createGeometryScene(model);
  cleanup(() => scene.dispose());
  const canvas = document.createElement("canvas");
  canvas.width = 220;
  canvas.height = 100;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  const frame = createPaintFrame(
    { width: 220, height: 100, dpr: 1 },
    { zoom: 1, panX: 0, panY: 0 },
    theme,
  );
  setMatrix(ctx, frame.worldToDevice);
  const env = { reader: model.reader, scene };
  paintConnectPreview(ctx, env, createBezierRouter(), frame, {
    kind: "connect",
    source: { node: nodeId("a"), port: portId("aR") },
    pointer: { x: 140, y: 50 },
    target: { node: nodeId("b"), port: portId("bL") },
    candidates: [
      {
        endpoint: { node: nodeId("b"), port: portId("bL") },
        evaluation: {
          state: "compatible",
          occupiedMark: false,
          reason: undefined,
          code: undefined,
          ...(connectionKind === undefined ? {} : { connectionKind }),
        },
      },
    ],
  });
  return canvas;
}

describe("the connection being drawn and the finished connection have one colour", () => {
  it("the provisional line and the committed line are both in the colour of the kind", async () => {
    const model = buildModel(nodes, [["c1", "a", "aR", "b", "bL"]]);
    const host = makeHost(220, 100);
    const view = mountView(host, {
      model,
      theme,
      initialViewport: { zoom: 1, panX: 0, panY: 0 },
    });
    cleanup(() => view.dispose());
    await frames(3);
    expect(redPixels(view.canvases.scene)).toBeGreaterThan(0);
    expect(redPixels(previewCanvas("default"))).toBeGreaterThan(0);
  });

  it("without a known kind the provisional line keeps the general colour", () => {
    expect(redPixels(previewCanvas(undefined))).toBe(0);
  });
});
