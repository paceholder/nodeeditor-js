import { describe, expect, it } from "vitest";
import {
  connectionId,
  createGeometryScene,
  nodeId,
  polygonShape,
  portId,
  type Rect,
  roundRectShape,
  transformRect,
} from "../../../core/index.js";
import {
  buildModel,
  twoPortNode,
} from "../../../core/space/scene/scene-fixtures.js";
import { GAP_PX, INSET_PX, placeNodeDecorations } from "./decoration-layout.js";
import type {
  ConnectionAnchor,
  Decoration,
  NodeAnchor,
} from "./decoration-types.js";
import { placeConnectionDecorations } from "./decoration-wire-layout.js";

function scene(rotation: 0 | 1 = 0) {
  const model = buildModel(
    [
      twoPortNode("a", 0, 0, { w: 100, h: 60, rotation }),
      twoPortNode("b", 300, 0, { w: 100, h: 60 }),
    ],
    [["c", "a", "aR", "b", "bL"]],
  );
  const s = createGeometryScene(model);
  const node = s.node(nodeId("a"));
  const wire = s.connection(connectionId("c"));
  if (!node || !wire) throw new Error("fixture");
  const bounds = transformRect(node.toLocal, node.bodyBounds) as Rect<"local">;
  return { node, wire, bounds };
}

const d = (key: string, anchor: NodeAnchor): Decoration<NodeAnchor> => ({
  key,
  anchor,
});
const w = (
  key: string,
  anchor: ConnectionAnchor,
): Decoration<ConnectionAnchor> => ({
  key,
  anchor,
});

describe("Stacked decorations", () => {
  it("decorations on one node corner form a row inward from the corner, in the policy's order, without overlapping", () => {
    const { node, bounds } = scene();
    const placed = placeNodeDecorations(
      node,
      bounds,
      [d("a", "top-right"), d("b", "top-right"), d("c", "top-right")],
      1,
      () => 10,
      6,
    );
    const xs = placed.map((p) =>
      p.place.kind === "point" ? p.place.center.x : NaN,
    );
    const right = bounds.x + bounds.w - INSET_PX;
    expect(xs).toEqual([
      right - 5,
      right - 15 - GAP_PX,
      right - 25 - 2 * GAP_PX,
    ]);
    for (const p of placed)
      if (p.place.kind === "point")
        expect(p.place.center.y).toBe(bounds.y + INSET_PX + 5);
  });

  it("on a node too small for its row only the first decoration is drawn", () => {
    const { node, bounds } = scene();
    const placed = placeNodeDecorations(
      node,
      bounds,
      [d("a", "top-left"), d("b", "top-left"), d("c", "top-left")],
      1,
      () => 40,
      6,
    );
    expect(placed.map((p) => p.decoration.key)).toEqual(["a"]);
  });

  it("two marks at one wire end: the first starts at the end, the next lies further along the wire", () => {
    const { wire } = scene();
    const placed = placeConnectionDecorations(
      wire,
      [w("arrow", { end: portId("bL") }), w("bar", { end: portId("bL") })],
      1,
      () => 10,
    );
    const [arrow, bar] = placed.map((p) => p.place);
    if (arrow?.kind !== "point" || bar?.kind !== "point")
      throw new Error("points");
    expect(arrow.start).toEqual(wire.path?.p1);
    // The wire runs left to right, so inward from its second end is leftward.
    expect(arrow.direction.x).toBeCloseTo(-1);
    expect(bar.start.x).toBeCloseTo(arrow.start.x - 10 - GAP_PX);
  });
});

describe("Connection anchors", () => {
  it("an end is found by its port, so the order the ends were drawn in does not matter", () => {
    const { wire } = scene();
    const [first] = placeConnectionDecorations(
      wire,
      [w("m", { end: portId("aR") })],
      1,
      () => 0,
    );
    expect(first?.place.kind === "point" && first.place.start).toEqual(
      wire.path?.p0,
    );
  });

  it("the whole path and a point along it are anchors too", () => {
    const { wire } = scene();
    const placed = placeConnectionDecorations(
      wire,
      [w("dash", "path"), w("mid", { along: 0.5 })],
      1,
      () => 0,
    );
    expect(placed[0]?.place.kind).toBe("path");
    const mid = placed[1]?.place;
    if (mid?.kind !== "point" || !wire.path) throw new Error("point");
    expect(mid.center.x).toBeCloseTo((wire.path.p0.x + wire.path.p1.x) / 2);
  });
});

describe("Node anchors", () => {
  it("the outline anchor hands the painter the body with the node's rounded corners, or a declared shape such as a picture's polygon as it is", () => {
    const { node, bounds } = scene();
    const outline = (entry: typeof node) =>
      placeNodeDecorations(entry, bounds, [d("s", "outline")], 1, () => 0, 6)[0]
        ?.place;
    if (node.hitShape.kind !== "rect") throw new Error("rect");
    expect(outline(node)).toEqual({
      kind: "outline",
      shape: roundRectShape(node.hitShape.bounds, 6),
    });
    const triangle = polygonShape([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 5, y: 8 },
    ]);
    if (!triangle.ok) throw new Error("polygon");
    expect(outline({ ...node, hitShape: triangle.value })).toEqual({
      kind: "outline",
      shape: triangle.value,
    });
  });

  it("a port anchor sits at the port, in the node's own space, also on a rotated node", () => {
    for (const rotation of [0, 1] as const) {
      const { node, bounds } = scene(rotation);
      const [p] = placeNodeDecorations(
        node,
        bounds,
        [d("m", { port: portId("aR") })],
        1,
        () => 0,
        6,
      );
      if (p?.place.kind !== "point") throw new Error("point");
      // The right-edge port is at the middle of the body's right edge in local space.
      expect(p.place.start.x).toBeCloseTo(bounds.x + bounds.w);
      expect(p.place.start.y).toBeCloseTo(bounds.y + bounds.h / 2);
    }
  });
});
