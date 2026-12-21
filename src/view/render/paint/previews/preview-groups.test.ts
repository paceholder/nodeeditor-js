import { describe, expect, it } from "vitest";
import {
  createGeometryRegistry,
  createGeometryScene,
  createImageSymbolGeometry,
  createRouterRegistry,
  type GroupId,
  type NodeEntry,
  nodeId,
  translateNodeEntry,
} from "../../../../core/index.js";
import {
  buildModel,
  twoPortNode,
} from "../../../../core/space/scene/scene-fixtures.js";
import { previewGroups } from "./preview-groups.js";

const a = nodeId("a");
const b = nodeId("b");

/** Two image symbols, 40 x 20, with a title much wider than either, in one group. */
function grouped() {
  const model = buildModel([twoPortNode("a", 0, 0), twoPortNode("b", 100, 40)]);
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
  const result = model.groupNodes([a, b]);
  if (result.status !== "accepted") throw new Error("group failed");
  const group = result.changed.groups[0] as GroupId;
  const source = {
    reader: model.reader,
    scene,
    routers: createRouterRegistry(),
  };
  return { model, scene, group, source };
}

function dragged(
  scene: ReturnType<typeof grouped>["scene"],
  dx: number,
  dy: number,
): Map<string, NodeEntry> {
  const e = scene.node(a);
  if (!e) throw new Error("no entry");
  return new Map([[a as string, translateNodeEntry(e, dx, dy)]]);
}

describe("a group's frame while its members are dragged", () => {
  it("is the frame the scene draws, title under a symbol included, before the pointer moves", () => {
    const { scene, group, source } = grouped();
    const { frames } = previewGroups(
      [{ group, members: [a, b], joining: false }],
      dragged(scene, 0, 0),
      source,
    );
    const stored = scene.group(group)?.frame;
    expect(stored?.w).toBeGreaterThan(172); // wider than the bodies alone
    expect(frames[0]?.frame).toEqual(stored);
  });

  it("is the frame the scene draws after the drop, so it does not shrink while dragged and grow back on release", () => {
    const { model, scene, group, source } = grouped();
    const { frames } = previewGroups(
      [{ group, members: [a, b], joining: false }],
      dragged(scene, 30, -50),
      source,
    );
    const start = model.reader.getNode(a)?.position ?? { x: 0, y: 0 };
    const result = model.moveNodes([
      { node: a, position: { x: start.x + 30, y: start.y - 50 } },
    ]);
    if (result.status !== "accepted") throw new Error("move failed");
    expect(frames[0]?.frame).toEqual(scene.group(group)?.frame);
  });
});
