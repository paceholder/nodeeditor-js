import { describe, expect, it } from "vitest";
import {
  connectionId,
  type GroupId,
  nodeId,
  portId,
} from "../../base/ids/ids.js";
import type { GraphModel } from "../../graph-model.js";
import type { Point, Rect } from "../geometry/spaces.js";
import { createOrthogonalRouter } from "../routing/orthogonal-router.js";
import { createRouterRegistry } from "../routing/router-registry.js";
import { verticesOf } from "../routing/test-kit.js";
import { createGeometryScene, type GeometryScene } from "./geometry-scene.js";
import { buildModel, type NodeSpec } from "./scene-fixtures.js";

type W = "world";
const n = nodeId;

/** A 40 x 20 node centred on (x, y) with a port facing down and one facing left. */
const node = (id: string, x: number, y: number): NodeSpec => ({
  id,
  x,
  y,
  ports: [
    { id: `${id}B`, placement: { x: 0.5, y: 1 } },
    { id: `${id}L`, placement: { x: 0, y: 0.5 } },
  ],
});

function group(model: GraphModel, ids: readonly string[]): GroupId {
  const result = model.groupNodes(ids.map(n));
  if (result.status !== "accepted") throw new Error("group failed");
  return result.changed.groups[0] as GroupId;
}

const ortho = () => createRouterRegistry({ default: createOrthogonalRouter() });

function vertices(scene: GeometryScene, id = "w"): Point<W>[] {
  const path = scene.connection(connectionId(id))?.path;
  if (!path) throw new Error("no path");
  return verticesOf(path);
}

/** Whether the segment from `a` to `b` passes through the inside of `r` (its edge does not count). */
function crossesInside(a: Point<W>, b: Point<W>, r: Rect<W>): boolean {
  const x0 = Math.min(a.x, b.x);
  const x1 = Math.max(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const y1 = Math.max(a.y, b.y);
  return x1 > r.x && x0 < r.x + r.w && y1 > r.y && y0 < r.y + r.h;
}

function frameOf(scene: GeometryScene, id: GroupId): Rect<W> {
  const frame = scene.group(id)?.frame;
  if (!frame) throw new Error("no frame");
  return frame;
}

describe("a wire that leaves a group stays out of its frame", () => {
  it("a bottom port to a port above and to the right leaves the frame downward, bends outside it and never crosses it again", () => {
    const model = buildModel(
      [node("m", 0, 0), node("o", 200, -60)],
      [["w", "m", "mB", "o", "oL"]],
    );
    const id = group(model, ["m"]);
    const scene = createGeometryScene(model, { routers: ortho() });
    const frame = frameOf(scene, id);
    const [port, bend, ...rest] = vertices(scene);
    expect(port).toEqual({ x: 0, y: 10 });
    // Straight down out of the frame, then at least the clearance of 20 beyond it.
    expect(bend?.x).toBe(0);
    expect(bend?.y).toBeGreaterThanOrEqual(frame.y + frame.h + 20);
    const after = [bend as Point<W>, ...rest];
    for (let i = 1; i < after.length; i++)
      expect(
        crossesInside(after[i - 1] as Point<W>, after[i] as Point<W>, frame),
      ).toBe(false);
    expect(after.at(-1)).toEqual({ x: 180, y: -60 });
  });

  it("perpendicular ports keep one bend, below the frame", () => {
    const model = buildModel(
      [node("m", 0, 0), node("o", 200, 120)],
      [["w", "m", "mB", "o", "oL"]],
    );
    const id = group(model, ["m"]);
    const scene = createGeometryScene(model, { routers: ortho() });
    const frame = frameOf(scene, id);
    const v = vertices(scene);
    expect(v).toEqual([
      { x: 0, y: 10 },
      { x: 0, y: 120 },
      { x: 180, y: 120 },
    ]);
    expect(v[1]?.y).toBeGreaterThan(frame.y + frame.h);
  });

  it("a wire between two members of the same group routes as it would without the group", () => {
    const specs = [node("m", 0, 0), node("k", 200, -60)];
    const conns = [["w", "m", "mB", "k", "kL"]] as const;
    const plain = createGeometryScene(buildModel(specs, conns), {
      routers: ortho(),
    });
    const model = buildModel(specs, conns);
    group(model, ["m", "k"]);
    const grouped = createGeometryScene(model, { routers: ortho() });
    expect(vertices(grouped)).toEqual(vertices(plain));
  });

  it("is rerouted when another member moves and the frame grows past its bend", () => {
    const model = buildModel(
      [node("m", 0, 0), node("k", 0, -100), node("o", 200, -60)],
      [["w", "m", "mB", "o", "oL"]],
    );
    const id = group(model, ["m", "k"]);
    const scene = createGeometryScene(model, { routers: ortho() });
    model.moveNodes([{ node: n("k"), position: { x: 0, y: 100 } }]);
    const frame = frameOf(scene, id);
    expect(frame.y + frame.h).toBe(126);
    expect(vertices(scene)[1]?.y).toBeGreaterThanOrEqual(146);
  });

  it("is rerouted when its node joins a group and when it leaves it", () => {
    const model = buildModel(
      [node("m", 0, 0), node("o", 200, -60)],
      [["w", "m", "mB", "o", "oL"]],
    );
    const scene = createGeometryScene(model, { routers: ortho() });
    const free = vertices(scene);
    const id = group(model, ["m"]);
    const frame = frameOf(scene, id);
    expect(vertices(scene)[1]?.y).toBeGreaterThanOrEqual(
      frame.y + frame.h + 20,
    );
    model.ungroup([id]);
    expect(vertices(scene)).toEqual(free);
  });
});

describe("a group's frame holds the wires between its members", () => {
  const inside = (p: Point<W>, r: Rect<W>) =>
    p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

  it("a wire between two members that bends beyond their bodies stays inside the frame", () => {
    // m's bottom port to k's left port, k below and to the left: the wire swings around k.
    const model = buildModel(
      [node("m", 0, 0), node("k", -20, 80)],
      [["w", "m", "mB", "k", "kL"]],
    );
    const id = group(model, ["m", "k"]);
    const scene = createGeometryScene(model, { routers: ortho() });
    const frame = frameOf(scene, id);
    const v = vertices(scene);
    expect(v.some((p) => p.x < -40)).toBe(true);
    for (const p of v) expect(inside(p, frame)).toBe(true);
  });

  it("follows a wire between members when it is added and removed, and reroutes the wires that leave", () => {
    const model = buildModel(
      [node("m", 0, 0), node("k", -20, 80), node("o", 300, 0)],
      [["x", "m", "mB", "o", "oL"]],
    );
    const id = group(model, ["m", "k"]);
    const scene = createGeometryScene(model, { routers: ortho() });
    const before = frameOf(scene, id);
    model.connect(
      { node: n("m"), port: portId("mB") },
      { node: n("k"), port: portId("kL") },
    );
    const grown = frameOf(scene, id);
    expect(grown.x).toBeLessThan(before.x);
    // The leaving wire was routed again around the grown frame.
    expect(vertices(scene, "x")[1]?.y).toBeGreaterThanOrEqual(
      grown.y + grown.h + 20,
    );
    model.undo();
    expect(frameOf(scene, id)).toEqual(before);
  });
});
