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
import { createPaintFrame } from "../../primitives/frame.js";
import { DEFAULT_THEME } from "../../theme/tokens.js";
import { paintConnectPreview } from "./connect-preview-painter.js";

/** Each filled arc: its centre and the fill colour in effect. */
function arcsFilled(pointer: { x: number; y: number }, onTarget: boolean) {
  const scene = createGeometryScene(
    buildModel([twoPortNode("a", 40, 50), twoPortNode("b", 160, 50)]),
  );
  const state: Record<string, unknown> = {};
  const arcs: { x: number; y: number }[] = [];
  const fills: { x: number; y: number; fill: unknown }[] = [];
  const ctx = new Proxy(state, {
    get: (t, k) => {
      if (k === "arc")
        return (x: number, y: number) => {
          arcs.push({ x, y });
        };
      if (k === "beginPath") return () => (arcs.length = 0);
      if (k === "fill")
        return () => {
          for (const a of arcs) fills.push({ ...a, fill: t.fillStyle });
        };
      if (typeof k === "string" && !(k in t)) return () => undefined;
      return t[k as string];
    },
    set: (t, k, v) => {
      t[k as string] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  const target = { node: nodeId("b"), port: portId("bL") };
  paintConnectPreview(
    ctx,
    scene,
    createBezierRouter(),
    createPaintFrame(
      { width: 220, height: 100, dpr: 1 },
      { zoom: 1, panX: 0, panY: 0 },
      DEFAULT_THEME,
    ),
    {
      kind: "connect",
      source: { node: nodeId("a"), port: portId("aR") },
      pointer,
      target: onTarget ? target : undefined,
      candidates: [],
    },
  );
  const anchor = scene.node(nodeId("b"))?.anchors[0]?.position;
  scene.dispose();
  return { fills, anchor };
}

describe("A dragged wire end shows a point", () => {
  it("over empty canvas a solid point in the port colours is drawn at the pointer end", () => {
    const { fills } = arcsFilled({ x: 100, y: 80 }, false);
    expect(fills).toContainEqual({
      x: 100,
      y: 80,
      // The port colour, which is the node's border colour by default.
      fill: DEFAULT_THEME.nodeStroke,
    });
  });

  it("on a target port no point is drawn: the port itself answers", () => {
    const { fills } = arcsFilled({ x: 118, y: 52 }, true);
    expect(fills).toEqual([]);
  });
});
