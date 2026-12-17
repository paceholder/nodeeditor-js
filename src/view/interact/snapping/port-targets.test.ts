import { describe, expect, it } from "vitest";
import { nodeId } from "../../../core/index.js";
import {
  cornerNode,
  createToolHarness,
} from "../../test-support/tool-harness.js";
import { boundsOf, portsOf, reachRect, targetsIn } from "./port-targets.js";

const N = nodeId;
const none = new Set<ReturnType<typeof N>>();

/** `count` 40 x 20 nodes on a 100-unit grid, ten to a row. */
function grid(count: number) {
  return Array.from({ length: count }, (_, i) =>
    cornerNode(`g${i}`, (i % 100) * 100, Math.floor(i / 100) * 100),
  );
}

describe("alignment reach and targets", () => {
  it("a port inside the reach is found and a port beyond it is not", () => {
    const h = createToolHarness({
      nodes: [
        cornerNode("moved", 0, 0),
        cornerNode("near", 80, 0),
        cornerNode("far", 400, 0),
      ],
    });
    const bounds = boundsOf(h.scene, [N("moved")], { x: 0, y: 0 });
    expect(bounds).toBeDefined();
    if (!bounds) return;
    // The moved node is 40 wide: a reach of 1 grows it by 40 on every side, to x = 80.
    const found = targetsIn(
      h.scene,
      reachRect(bounds, 1.5),
      new Set([N("moved")]),
    );
    expect(found.map((p) => p.port).sort()).toEqual(["nearL", "nearR"]);
  });

  it("the moved nodes' own ports are not targets", () => {
    const h = createToolHarness({
      nodes: [cornerNode("a", 0, 0), cornerNode("b", 60, 0)],
    });
    const bounds = boundsOf(h.scene, [N("a")], { x: 0, y: 0 });
    if (!bounds) throw new Error("no bounds");
    const found = targetsIn(h.scene, reachRect(bounds, 2), new Set([N("a")]));
    expect(found.map((p) => p.port).sort()).toEqual(["bL", "bR"]);
    expect(found.some((p) => p.port === "aL" || p.port === "aR")).toBe(false);
  });

  it("ports of moved nodes are read at the offset they have been shifted by", () => {
    const h = createToolHarness({ nodes: [cornerNode("a", 0, 0)] });
    const at = portsOf(h.scene, [N("a")], { x: 10, y: 5 });
    const right = at.find((p) => p.port === "aR");
    expect(right?.position).toEqual({ x: 50, y: 15 });
    expect(right?.normal).toEqual({ x: 1, y: 0 });
  });

  it("the nodes read depend on the nodes within reach, not on the size of the graph", () => {
    const reads = (count: number) => {
      const h = createToolHarness({
        nodes: [...grid(count), cornerNode("moved", 50, 40)],
      });
      let read = 0;
      const counting = {
        queryRect: h.scene.queryRect.bind(h.scene),
        portCovered: h.scene.portCovered.bind(h.scene),
        node(id: Parameters<typeof h.scene.node>[0]) {
          read++;
          return h.scene.node(id);
        },
      };
      const bounds = boundsOf(counting, [N("moved")], { x: 0, y: 0 });
      if (!bounds) throw new Error("no bounds");
      read = 0;
      targetsIn(counting, reachRect(bounds, 1), new Set([N("moved")]));
      return read;
    };
    const small = reads(1000);
    const large = reads(20000);
    expect(small).toBeGreaterThan(0);
    expect(large).toBe(small);
  }, 120_000);

  it("a port covered by a node above it is not a target", () => {
    // `over` lies across `under`'s right port at (40, 10) and was added after it.
    const h = createToolHarness({
      nodes: [cornerNode("under", 0, 0), cornerNode("over", 20, 0)],
    });
    const rect = { x: -10, y: -10, w: 100, h: 40 } as never;
    const ids = (moved: string[]) =>
      targetsIn(h.scene, rect, new Set(moved.map(N))).map((p) => p.port);
    expect(ids([])).not.toContain("underR");
    expect(ids([])).toContain("underL");
    // A node being dragged away covers nothing.
    expect(ids(["over"])).toContain("underR");
  });

  it("a node with no entry in the scene gives no ports and no bounds", () => {
    const h = createToolHarness({ nodes: [cornerNode("a", 0, 0)] });
    expect(portsOf(h.scene, [N("missing")], { x: 0, y: 0 })).toEqual([]);
    expect(boundsOf(h.scene, [N("missing")], { x: 0, y: 0 })).toBeUndefined();
    expect(
      targetsIn(h.scene, { x: 1e6, y: 1e6, w: 1, h: 1 } as never, none),
    ).toEqual([]);
  });
});
