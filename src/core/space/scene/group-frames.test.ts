import { describe, expect, it } from "vitest";
import { type GroupId, groupId, nodeId } from "../../base/ids/ids.js";
import type { GraphModel } from "../../graph-model.js";
import { createGeometryRegistry } from "../geometry/geometry-registry.js";
import {
  DEFAULT_GROUP_FRAME_METRICS,
  groupFrame,
  groupLockBox,
  groupPinBox,
} from "../geometry/group-frame.js";
import { createImageSymbolGeometry } from "../geometry/presets/image-symbol-geometry.js";
import { rect } from "../geometry/spaces.js";
import { createGeometryScene } from "./geometry-scene.js";
import { buildModel, twoPortNode } from "./scene-fixtures.js";

const a = nodeId("a");
const b = nodeId("b");
const c = nodeId("c");

/** Give node `a` a new title. */
function retitle(model: GraphModel, title: string): void {
  const old = model.reader.getNode(a)?.title;
  const result = model.submit({
    ops: [
      {
        op: "update",
        entity: "node",
        id: a,
        fields: {
          title: old === undefined ? { new: title } : { old, new: title },
        },
      },
    ],
  });
  if (result.status !== "accepted") throw new Error("rename rejected");
}

function group(model: GraphModel, nodes: readonly (typeof a)[]): GroupId {
  const result = model.groupNodes(nodes);
  if (result.status !== "accepted") throw new Error("group failed");
  return result.changed.groups[0] as GroupId;
}

/** Nodes are 40 x 20 around their position; a at the origin, b to its right, c far away. */
function scene3() {
  const model = buildModel([
    twoPortNode("a", 0, 0),
    twoPortNode("b", 100, 40),
    twoPortNode("c", 1000, 0),
  ]);
  const scene = createGeometryScene(model);
  return { model, scene };
}

describe("group frame derived from members", () => {
  it("is the union of the members' body bounds plus the same padding on every side, with the title strip centred on the top edge, without a browser", () => {
    const { model, scene } = scene3();
    const id = group(model, [a, b]);
    // Bodies span x -20..120 and y -10..50; padding 16, title strip 24.
    expect(scene.group(id)?.frame).toEqual(rect(-36, -26, 172, 92));
    expect(scene.group(id)?.titleStrip).toEqual(rect(-36, -36, 172, 20));
    expect(scene.group(id)?.members).toEqual([a, b]);
    expect(scene.groupMetrics).toEqual(DEFAULT_GROUP_FRAME_METRICS);
  });

  it("covers the label a member draws under its body, so the frame never touches a symbol's title", () => {
    const model = buildModel([twoPortNode("a", 0, 0)]);
    const registry = createGeometryRegistry();
    registry.register("t", createImageSymbolGeometry({ labelHeight: 20 }));
    const scene = createGeometryScene(model, { registry });
    const id = group(model, [a]);
    // Body y -10..10, label band 10..30, padding 16 below the label.
    expect(scene.group(id)?.frame).toEqual(rect(-36, -26, 72, 72));
    expect(scene.node(a)?.paintedBounds).toEqual(rect(-20, -10, 40, 40));
  });

  it("covers a title wider than its symbol, centred under the body", () => {
    const model = buildModel([twoPortNode("a", 0, 0)]);
    const registry = createGeometryRegistry();
    registry.register("t", createImageSymbolGeometry({ labelHeight: 20 }));
    const scene = createGeometryScene(model, { registry });
    const id = group(model, [a]);
    retitle(model, "A title of 20 chars");
    // 19 characters at 13 units, 0.6 of the size each, plus the 4-unit halo: 152.2 wide.
    const width = 19 * 13 * 0.6 + 4;
    expect(scene.node(a)?.paintedBounds).toEqual(
      rect(-width / 2, -10, width, 40),
    );
    expect(scene.group(id)?.frame).toEqual(
      rect(-width / 2 - 16, -26, width + 32, 72),
    );
  });

  it("follows a rename: a longer title widens the frame, a short one gives the body's width back", () => {
    const model = buildModel([twoPortNode("a", 0, 0)]);
    const registry = createGeometryRegistry();
    registry.register("t", createImageSymbolGeometry({ labelHeight: 20 }));
    const scene = createGeometryScene(model, { registry });
    const id = group(model, [a]);
    retitle(model, "A much longer title than before");
    expect(scene.group(id)?.frame.w).toBeGreaterThan(200);
    retitle(model, "ok");
    expect(scene.group(id)?.frame).toEqual(rect(-36, -26, 72, 72));
  });

  it("takes the app's measured title width over the estimate", () => {
    const model = buildModel([twoPortNode("a", 0, 0)]);
    const registry = createGeometryRegistry();
    registry.register(
      "t",
      createImageSymbolGeometry({ labelHeight: 20, labelWidth: () => 100 }),
    );
    const scene = createGeometryScene(model, { registry });
    const id = group(model, [a]);
    expect(scene.group(id)?.frame).toEqual(rect(-66, -26, 132, 72));
  });

  it("a symbol without a title band does not rebuild on a rename", () => {
    const geometry = createImageSymbolGeometry({ labelHeight: 0 });
    expect(geometry.dependsOn).toBeUndefined();
    expect(geometry.labelWidth).toBeUndefined();
    expect(createImageSymbolGeometry().dependsOn).toEqual(["title"]);
  });

  it("takes padding and title height from the scene options", () => {
    const model = buildModel([twoPortNode("a", 0, 0)]);
    const scene = createGeometryScene(model, {
      groupFrame: { padding: 10, titleHeight: 0 },
    });
    const id = group(model, [a]);
    expect(scene.group(id)?.frame).toEqual(rect(-30, -20, 60, 40));
  });

  it("follows a moved, resized, rotated, added and removed member", () => {
    const { model, scene } = scene3();
    const id = group(model, [a, b]);
    const frame = () => scene.group(id)?.frame;
    model.moveNodes([{ node: b, position: { x: 200, y: 40 } }]);
    expect(frame()).toEqual(rect(-36, -26, 272, 92));
    model.submit({
      ops: [
        {
          op: "update",
          entity: "node",
          id: b,
          fields: { capabilities: { new: { resize: true } } },
        },
      ],
    });
    model.submit({
      ops: [
        {
          op: "update",
          entity: "node",
          id: b,
          fields: {
            size: {
              old: { width: 40, height: 20 },
              new: { width: 80, height: 20 },
            },
          },
        },
      ],
    });
    expect(frame()).toEqual(rect(-36, -26, 292, 92));
    model.rotateNodes([b], 1);
    // An 80 x 20 body turned a quarter is 20 x 80 around (200, 40).
    expect(frame()).toEqual(rect(-36, -26, 262, 122));
    model.addToGroup(id, [c]);
    expect(frame()?.w).toBe(1072);
    model.removeFromGroup([b, c]);
    expect(frame()).toEqual(rect(-36, -26, 72, 52));
  });

  it("drops the frame when the group is removed and restores it on undo", () => {
    const { model, scene } = scene3();
    const id = group(model, [a, b]);
    model.ungroup([id]);
    expect(scene.group(id)).toBeUndefined();
    expect(scene.groups()).toEqual([]);
    model.undo();
    expect(scene.group(id)?.members).toEqual([a, b]);
  });

  it("rebuilds only the groups of changed nodes (targeted invalidation)", () => {
    const { model, scene } = scene3();
    const first = group(model, [a]);
    group(model, [b]);
    const before = scene.stats().groupRebuilds;
    model.moveNodes([{ node: a, position: { x: 5, y: 5 } }]);
    expect(scene.stats().groupRebuilds).toBe(before + 1);
    model.moveNodes([{ node: c, position: { x: 900, y: 0 } }]);
    expect(scene.stats().groupRebuilds).toBe(before + 1);
    model.renameGroup(first, "Renamed");
    expect(scene.stats().groupRebuilds).toBe(before + 2);
    expect(scene.group(first)?.record.title).toBe("Renamed");
  });

  it("lists groups in document order and culls by rectangle", () => {
    const { model, scene } = scene3();
    const far = group(model, [c]);
    const near = group(model, [a, b]);
    expect(scene.groups().map((g) => g.id)).toEqual([far, near]);
    expect(scene.groups(rect(-10, -10, 20, 20)).map((g) => g.id)).toEqual([
      near,
    ]);
    scene.rebuild();
    expect(scene.groups().map((g) => g.id)).toEqual([far, near]);
  });

  it("computes the frame of any list of bounds, and none for an empty list", () => {
    expect(groupFrame([], DEFAULT_GROUP_FRAME_METRICS)).toBeUndefined();
    expect(
      groupFrame(
        [rect(0, 0, 10, 10), rect(20, 20, 10, 10)],
        DEFAULT_GROUP_FRAME_METRICS,
      ),
    ).toEqual(rect(-16, -16, 62, 62));
  });
});

describe("group picking (z-order and interactive order)", () => {
  it("a node inside a frame wins over the frame, and the interior is not a hit", () => {
    const { model, scene } = scene3();
    group(model, [a, b]);
    expect(scene.pick({ x: 0, y: 0 }, { zoom: 1 }).map((h) => h.kind)).toEqual([
      "node",
    ]);
    // Blank interior between the two nodes.
    expect(scene.pick({ x: 50, y: 10 }, { zoom: 1 })).toEqual([]);
  });

  it("the title strip and the border are hits naming their part", () => {
    const { model, scene } = scene3();
    const id = group(model, [a, b]);
    expect(scene.pick({ x: 0, y: -26 }, { zoom: 1 })).toEqual([
      { kind: "group", groupId: id, part: "title" },
    ]);
    // Bottom edge is at y 66; left edge at x -36.
    expect(scene.pick({ x: 50, y: 67 }, { zoom: 1 })).toEqual([
      { kind: "group", groupId: id, part: "border" },
    ]);
    expect(scene.pick({ x: -34, y: 20 }, { zoom: 1 })).toEqual([
      { kind: "group", groupId: id, part: "border" },
    ]);
    expect(scene.pick({ x: 50, y: 75 }, { zoom: 1 })).toEqual([]);
  });

  it("group hits follow every other candidate and can be turned off", () => {
    const { model, scene } = scene3();
    const id = group(model, [a, b]);
    // A free node dropped by keyboard onto the title strip keeps priority over it.
    model.moveNodes([{ node: c, position: { x: 0, y: -26 } }]);
    expect(scene.pick({ x: 0, y: -26 }, { zoom: 1 })).toEqual([
      { kind: "node", nodeId: c },
      { kind: "group", groupId: id, part: "title" },
    ]);
    expect(scene.pick({ x: 60, y: -26 }, { zoom: 1, groups: false })).toEqual(
      [],
    );
  });

  it("the lock target keeps a constant size in screen pixels at zoom 0.5 and 2 and sits on the top edge", () => {
    const { model, scene } = scene3();
    const id = group(model, [a, b]);
    const frame = scene.group(id)?.frame;
    if (!frame) throw new Error("no frame");
    for (const zoom of [0.5, 2]) {
      const box = groupLockBox(frame, scene.groupMetrics, zoom);
      expect(box.w * zoom).toBeCloseTo(16);
      // Clear of the rounded corner: half the padding, or the inset in pixels when that is more.
      expect(frame.x + frame.w - (box.x + box.w)).toBeCloseTo(
        Math.max(4 / zoom, 8),
      );
      // Centred on the top edge.
      expect(box.y + box.h / 2).toBeCloseTo(frame.y);
      const centre = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
      expect(scene.pick(centre, { zoom })).toEqual([
        { kind: "group", groupId: id, part: "lock" },
      ]);
      // One pixel left of the box is title strip, not lock.
      const outside = { x: box.x - 1 / zoom, y: centre.y };
      expect(scene.pick(outside, { zoom })[0]).toMatchObject({ part: "title" });
    }
  });

  it("with group icons left out, a press on the padlock or the pin hits the title strip instead", () => {
    const { model, scene } = scene3();
    const id = group(model, [a, b]);
    const frame = scene.group(id)?.frame;
    if (!frame) throw new Error("no frame");
    const zoom = 1;
    for (const box of [
      groupLockBox(frame, scene.groupMetrics, zoom),
      groupPinBox(frame, scene.groupMetrics, zoom),
    ]) {
      const centre = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
      expect(scene.pick(centre, { zoom, groupIcons: false })).toEqual([
        { kind: "group", groupId: id, part: "title" },
      ]);
    }
  });

  it("where two frames overlap, the later group in document order is first", () => {
    const { model, scene } = scene3();
    const first = group(model, [a]);
    const second = group(model, [b]);
    model.moveNodes([{ node: b, position: { x: 10, y: 0 } }]);
    const hits = scene.pick({ x: 5, y: -26 }, { zoom: 1 });
    expect(hits.map((h) => (h.kind === "group" ? h.groupId : ""))).toEqual([
      second,
      first,
    ]);
    expect(groupId(first)).toBe(first);
  });
});
