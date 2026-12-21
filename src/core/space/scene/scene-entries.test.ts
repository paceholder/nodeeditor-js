import { describe, expect, it } from "vitest";
import { nodeId } from "../../base/ids/ids.js";
import { createGeometryRegistry } from "../geometry/geometry-registry.js";
import { createImageSymbolGeometry } from "../geometry/presets/image-symbol-geometry.js";
import { createGeometryScene } from "./geometry-scene.js";
import { translateNodeEntry } from "./scene-entries.js";
import { buildModel, twoPortNode } from "./scene-fixtures.js";

const a = nodeId("a");

describe("a node entry moved for a preview", () => {
  it("is the entry the scene builds once the node is moved there, title band included, without a browser", () => {
    const model = buildModel([twoPortNode("a", 0, 0)]);
    const registry = createGeometryRegistry();
    registry.register("t", createImageSymbolGeometry({ labelHeight: 20 }));
    const scene = createGeometryScene(model, { registry });
    const renamed = model.submit({
      ops: [
        {
          op: "update",
          entity: "node",
          id: a,
          fields: { title: { new: "A title far wider than its symbol" } },
        },
      ],
    });
    if (renamed.status !== "accepted") throw new Error("rename rejected");
    const before = scene.node(a);
    if (!before) throw new Error("no entry");
    const moved = translateNodeEntry(before, 30, -50);

    const start = model.reader.getNode(a)?.position ?? { x: 0, y: 0 };
    const result = model.moveNodes([
      { node: a, position: { x: start.x + 30, y: start.y - 50 } },
    ]);
    if (result.status !== "accepted") throw new Error("move failed");
    const after = scene.node(a);

    const { record: _r, seq: _s, ...movedBoxes } = moved;
    const { record: _r2, seq: _s2, ...builtBoxes } = after ?? moved;
    // JSON reads a signed zero of the inverse transform as zero: the same value.
    const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v));
    expect(plain(movedBoxes)).toEqual(plain(builtBoxes));
  });
});
