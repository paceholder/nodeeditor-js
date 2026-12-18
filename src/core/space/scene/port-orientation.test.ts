import { describe, expect, it } from "vitest";
import { connectionId, nodeId, portId } from "../../base/ids/ids.js";
import type { PortPlacement } from "../../data/model/records.js";
import type { QuarterTurns } from "../../data/model/values.js";
import { createGeometryScene } from "./geometry-scene.js";
import { buildModel, type NodeSpec } from "./scene-fixtures.js";

/** A 40 by 20 node at the origin with one port `a.p` and a far node `b` to wire to. */
function sceneWith(
  placement: PortPlacement,
  over: { rotation?: QuarterTurns; mirrored?: boolean } = {},
) {
  const nodes: NodeSpec[] = [
    { id: "a", x: 0, y: 0, ports: [{ id: "a.p", placement }], ...over },
    { id: "b", x: 300, y: 300, ports: [{ id: "b.p" }] },
  ];
  const model = buildModel(nodes, [["c", "a", "a.p", "b", "b.p"]]);
  const scene = createGeometryScene(model);
  const anchor = scene
    .node(nodeId("a"))
    ?.anchors.find((x) => x.portId === portId("a.p"));
  if (!anchor) throw new Error("no anchor");
  const path = scene.connection(connectionId("c"))?.path;
  if (path?.kind !== "cubic") throw new Error("expected a cubic path");
  /** The way the wire leaves the port: from the end towards its first handle. */
  const leaves = {
    x: Math.sign(path.c1.x - path.p0.x),
    y: Math.sign(path.c1.y - path.p0.y),
  };
  return { anchor, leaves };
}

describe("port orientation in degrees", () => {
  it("Orientation set by the app: a port at the middle of the right edge oriented 90 sends wires downward", () => {
    const { anchor, leaves } = sceneWith({ x: 1, y: 0.5, orientation: 90 });
    expect(anchor.position).toEqual({ x: 20, y: 0 });
    expect(anchor.orientation).toBe(90);
    expect(anchor.normal).toEqual({ x: 0, y: 1 });
    expect(leaves).toEqual({ x: 0, y: 1 });
  });

  it("Orientation omitted: a port at the middle of the left edge sends wires to the left", () => {
    const { anchor, leaves } = sceneWith({ x: 0, y: 0.5 });
    expect(anchor.orientation).toBe(180);
    expect(anchor.normal).toEqual({ x: -1, y: 0 });
    expect(leaves).toEqual({ x: -1, y: 0 });
  });

  it("Rotated node: a port oriented 0 on a node turned a quarter turn sends wires downward", () => {
    const { anchor, leaves } = sceneWith(
      { x: 1, y: 0.5, orientation: 0 },
      { rotation: 1 },
    );
    expect(anchor.orientation).toBe(90);
    expect(anchor.normal).toEqual({ x: 0, y: 1 });
    expect(leaves).toEqual({ x: 0, y: 1 });
  });

  it("a mirrored node flips the orientation: 45 reads as 135", () => {
    const { anchor } = sceneWith(
      { x: 1, y: 0, orientation: 45 },
      { mirrored: true },
    );
    expect(anchor.orientation).toBe(135);
    expect(anchor.normal.x).toBeCloseTo(-Math.SQRT1_2, 12);
    expect(anchor.normal.y).toBeCloseTo(Math.SQRT1_2, 12);
  });

  it("a stored orientation of -45 reads as 315 on the anchor", () => {
    const { anchor } = sceneWith({ x: 1, y: 0, orientation: -45 });
    expect(anchor.orientation).toBe(315);
  });
});
