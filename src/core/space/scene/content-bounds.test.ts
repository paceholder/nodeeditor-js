import { describe, expect, it } from "vitest";
import { nodeId } from "../../base/ids/ids.js";
import type { Rect } from "../geometry/spaces.js";
import { createBruteForceIndex } from "../spatial-index/brute-force-index.js";
import { createGeometryScene } from "./geometry-scene.js";
import { buildModel, twoPortNode } from "./scene-fixtures.js";

const a = nodeId("a");
const b = nodeId("b");

const contains = (outer: Rect<"world">, inner: Rect<"world">): boolean =>
  outer.x <= inner.x &&
  outer.y <= inner.y &&
  outer.x + outer.w >= inner.x + inner.w &&
  outer.y + outer.h >= inner.y + inner.h;

describe("scene content bounds", () => {
  it("is undefined for an empty scene", () => {
    const scene = createGeometryScene(buildModel([]));
    expect(scene.contentBounds()).toBeUndefined();
  });

  it("covers every node after inserts and moves", () => {
    const model = buildModel([
      twoPortNode("a", 0, 0),
      twoPortNode("b", 500, 300),
    ]);
    const scene = createGeometryScene(model);
    const first = scene.contentBounds() as Rect<"world">;
    expect(contains(first, scene.node(a)?.paintedBounds as Rect<"world">)).toBe(
      true,
    );
    expect(contains(first, scene.node(b)?.paintedBounds as Rect<"world">)).toBe(
      true,
    );
    model.moveNodes([{ node: b, position: { x: 2000, y: -400 } }]);
    const moved = scene.contentBounds() as Rect<"world">;
    expect(contains(moved, scene.node(b)?.paintedBounds as Rect<"world">)).toBe(
      true,
    );
  });

  it("shrinks again after the node at the edge is removed", () => {
    const model = buildModel([
      twoPortNode("a", 0, 0),
      twoPortNode("b", 5000, 0),
    ]);
    const scene = createGeometryScene(model);
    const wide = scene.contentBounds() as Rect<"world">;
    model.deleteEntities({ nodes: [b] });
    const narrow = scene.contentBounds() as Rect<"world">;
    expect(narrow.w).toBeLessThan(wide.w / 10);
    expect(
      contains(narrow, scene.node(a)?.paintedBounds as Rect<"world">),
    ).toBe(true);
  });

  it("holds a group frame that reaches beyond its members", () => {
    const model = buildModel([
      twoPortNode("a", 0, 0),
      twoPortNode("b", 100, 40),
    ]);
    const scene = createGeometryScene(model);
    const grouped = model.groupNodes([a, b]);
    if (grouped.status !== "accepted") throw new Error("group failed");
    const frame = scene.groups()[0]?.frame as Rect<"world">;
    expect(contains(scene.contentBounds() as Rect<"world">, frame)).toBe(true);
  });

  it("is the same for the tree and the brute force index within the margin", () => {
    const nodes = [twoPortNode("a", 0, 0), twoPortNode("b", 300, 200)];
    const tree = createGeometryScene(
      buildModel(nodes),
    ).contentBounds() as Rect<"world">;
    const brute = createGeometryScene(buildModel(nodes), {
      index: createBruteForceIndex<string>(),
    }).contentBounds() as Rect<"world">;
    expect(tree).toEqual(brute);
  });
});
