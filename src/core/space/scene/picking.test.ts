import { describe, expect, it, vi } from "vitest";
import { connectionId, nodeId } from "../../base/ids/ids.js";
import type { QuarterTurns } from "../../data/model/values.js";
import { createGraphModel } from "../../graph-model.js";
import { applyPoint } from "../geometry/affine.js";
import { createGeometryRegistry } from "../geometry/geometry-registry.js";
import { pathDistance, pathPointAt } from "../geometry/path-geometry.js";
import { createImageSymbolGeometry } from "../geometry/presets/image-symbol-geometry.js";
import { rectContainsPoint, rectsIntersect } from "../geometry/rect.js";
import { shapeContains } from "../geometry/shapes.js";
import { rect } from "../geometry/spaces.js";
import { between, seededRandom } from "../geometry/test-utils.js";
import { createStraightRouter } from "../routing/basic-routers.js";
import { createOrthogonalRouter } from "../routing/orthogonal-router.js";
import { createRouterRegistry } from "../routing/router-registry.js";
import { createBruteForceIndex } from "../spatial-index/brute-force-index.js";
import { createGeometryScene } from "./geometry-scene.js";
import type { HitCandidate } from "./picking.js";
import { buildModel, submitChunked, twoPortNode } from "./scene-fixtures.js";

const straightRoutes = () =>
  createRouterRegistry({ default: createStraightRouter() });

// Pass-through spy on exact path distance, so a test can count precise-phase work.
vi.mock("../geometry/path-geometry.js", async (importOriginal) => {
  const real =
    await importOriginal<typeof import("../geometry/path-geometry.js")>();
  return { ...real, pathDistance: vi.fn(real.pathDistance) };
});

describe("hit result identity and order", () => {
  it("port over node body: the port comes first and the node follows", () => {
    const model = buildModel([twoPortNode("a", 0, 0, { w: 100, h: 40 })]);
    const scene = createGeometryScene(model);
    // Right port sits at (50, 0): on the node outline, inside capture range.
    const hits = scene.pick({ x: 48, y: 1 }, { zoom: 1 });
    expect(hits).toEqual([
      { kind: "port", nodeId: "a", portId: "aR" },
      { kind: "node", nodeId: "a" },
    ]);
  });

  it("a connection whose ends lie on one point is hit there, not along its stored route", () => {
    const model = buildModel(
      [twoPortNode("a", 0, 0), twoPortNode("b", 40, 0)],
      [["w", "a", "aR", "b", "bL"]],
    );
    const id = connectionId("w");
    model.execute({
      kind: "setRoute",
      connection: id,
      route: [{ kind: "segment", orientation: "horizontal", at: 100 }],
    });
    const scene = createGeometryScene(model, {
      routers: createRouterRegistry({ default: createOrthogonalRouter() }),
    });
    const path = scene.connection(id)?.path;
    if (!path) throw new Error("no path");
    expect(pathDistance(path, { x: 20, y: 100 } as typeof path.p0)).toBe(0);
    const wires = (y: number) =>
      scene
        .pick({ x: 20, y }, { zoom: 1 })
        .filter((h) => h.kind === "connection");
    expect(wires(100)).toEqual([]);
    expect(wires(0)).toHaveLength(1);
  });

  it("coincident paths: both are returned in a deterministic order", () => {
    const place = { x: 1, y: 0.5 };
    const spec = (id: string, x: number) => ({
      id,
      x,
      y: 0,
      ports: [
        { id: `${id}1`, placement: place },
        { id: `${id}2`, placement: place },
      ],
    });
    const conns = [
      ["c1", "a", "a1", "b", "b1"],
      ["c2", "a", "a2", "b", "b2"],
    ] as const;
    const model = buildModel([spec("a", 0), spec("b", 400)], conns);
    const scene = createGeometryScene(model, { routers: straightRoutes() });
    const hits = scene.pick({ x: 200, y: 0 }, { zoom: 1 });
    expect(hits).toEqual([
      { kind: "connection", connectionId: "c2" },
      { kind: "connection", connectionId: "c1" },
    ]);
    const again = createGeometryScene(model, {
      routers: straightRoutes(),
      index: createBruteForceIndex<string>(),
    });
    expect(again.pick({ x: 200, y: 0 }, { zoom: 1 })).toEqual(hits);
  });

  it("connections above nodes override the default interactive order", () => {
    const model = buildModel(
      [
        twoPortNode("a", 0, 0, { w: 100, h: 40 }),
        twoPortNode("b", 300, 0, { w: 100, h: 40 }),
      ],
      [["c1", "a", "aR", "b", "bL"]],
    );
    const at = { x: 30, y: 0 }; // inside node a's body and on the connection, off the port
    const normal = createGeometryScene(model, { routers: straightRoutes() });
    const kinds = (hits: HitCandidate[]) => hits.map((h) => h.kind);
    expect(kinds(normal.pick(at, { zoom: 1 }))).toEqual(["node"]);
    // Move the point onto the overlap: node a spans x -50..50, wire starts at 50.
    const overlap = { x: 50, y: 0 };
    expect(kinds(normal.pick(overlap, { zoom: 1 }))).toEqual([
      "port",
      "node",
      "connection",
    ]);
    const connectionsOnTop = createGeometryScene(model, {
      routers: straightRoutes(),
      zOrder: ["node", "connection", "port"],
    });
    expect(kinds(connectionsOnTop.pick(overlap, { zoom: 1 }))).toEqual([
      "port",
      "connection",
      "node",
    ]);
    const perCall = normal.pick(overlap, {
      zoom: 1,
      order: ["connection", "node", "port"],
    });
    expect(kinds(perCall)).toEqual(["connection", "node", "port"]);
  });
});

describe("screen-space tolerances", () => {
  it("the default capture radius at zoom 0.5 and 4 stays 12 CSS pixels: a target 24 across", () => {
    const model = buildModel([twoPortNode("a", 0, 0, { w: 20, h: 20 })]);
    const scene = createGeometryScene(model);
    // Right port at world (10, 0). Probe points to its right, outside the 20x20 body.
    const portHit = (d: number, zoom: number) =>
      scene
        .pick({ x: 10 + d, y: 0 }, { zoom })
        .some((h) => h.kind === "port" && h.portId === "aR");
    // Zoom 0.5: 12 px = 24 world units.
    expect(portHit(23.9, 0.5)).toBe(true);
    expect(portHit(24.1, 0.5)).toBe(false);
    // Zoom 4: 12 px = 3 world units.
    expect(portHit(2.9, 4)).toBe(true);
    expect(portHit(3.1, 4)).toBe(false);
  });

  it("connection tolerance is in CSS pixels as well", () => {
    const model = buildModel(
      [twoPortNode("a", 0, 0), twoPortNode("b", 1000, 0)],
      [["c1", "a", "aR", "b", "bL"]],
    );
    const scene = createGeometryScene(model, { routers: straightRoutes() });
    const hit = (dy: number, zoom: number) =>
      scene.pick({ x: 500, y: dy }, { zoom, tolerancePx: 6 }).length > 0;
    expect(hit(11.9, 0.5)).toBe(true);
    expect(hit(12.1, 0.5)).toBe(false);
    expect(hit(1.4, 4)).toBe(true);
    expect(hit(1.6, 4)).toBe(false);
    expect(scene.pick({ x: 500, y: 0 }, { zoom: Number.NaN })).toEqual([]);
  });
});

describe("two-phase picking across transforms", () => {
  const diamond = createImageSymbolGeometry({
    outline: [
      { x: 0.5, y: 0 },
      { x: 1, y: 0.5 },
      { x: 0.5, y: 1 },
      { x: 0, y: 0.5 },
    ],
  });
  const ports = [
    { id: "t", placement: { x: 0.5, y: 0 } },
    { id: "r", placement: { x: 1, y: 0.5 } },
    { id: "b", placement: { x: 0.5, y: 1 } },
    { id: "l", placement: { x: 0, y: 0.5 } },
  ];

  it("picking agrees with the node transform in all 4 rotations x mirror", () => {
    const rnd = seededRandom(21);
    for (const rotation of [0, 1, 2, 3] as QuarterTurns[]) {
      for (const mirrored of [false, true]) {
        const model = buildModel([
          {
            id: "d",
            x: 300,
            y: -40,
            w: 25,
            h: 49,
            rotation,
            mirrored,
            type: "diamond",
            ports,
          },
        ]);
        const registry = createGeometryRegistry();
        registry.register("diamond", diamond);
        const scene = createGeometryScene(model, { registry });
        const entry = scene.node(nodeId("d"));
        if (!entry) throw new Error("setup");
        // Every anchor is a port hit at its transformed position, tip-of-diamond too.
        for (const a of entry.anchors) {
          const hits = scene.pick(a.position, { zoom: 1 });
          expect(hits[0]).toEqual({
            kind: "port",
            nodeId: "d",
            portId: a.portId,
          });
        }
        // Node hits equal local containment mapped through the same transform.
        for (let i = 0; i < 300; i++) {
          const local = { x: between(rnd, -30, 30), y: between(rnd, -30, 30) };
          const world = applyPoint(entry.toWorld, local);
          const inside = shapeContains(entry.hitShape, local);
          // Skip points inside any port capture radius: those add port hits first.
          const hits = scene
            .pick(world, { zoom: 1 })
            .filter((h) => h.kind === "node");
          expect(hits.length === 1).toBe(inside);
        }
        // The bounding box corner of the rotated diamond is not a node hit.
        const b = entry.bodyBounds;
        const corner = { x: b.x + 0.5, y: b.y + 0.5 };
        expect(
          scene.pick(corner, { zoom: 1 }).some((h) => h.kind === "node"),
        ).toBe(false);
      }
    }
  });
});

describe("large fixture", () => {
  it("rectangle query on 10k nodes matches brute force, and picking matches too", () => {
    const rnd = seededRandom(1234);
    const N = 10_000;
    const nodes = Array.from({ length: N }, (_, i) => ({
      id: `n${i}`,
      x: Math.round(between(rnd, 0, 20_000)),
      y: Math.round(between(rnd, 0, 20_000)),
      w: 30,
      h: 20,
      rotation: (i % 4) as QuarterTurns,
      mirrored: i % 3 === 0,
      ports: [
        { id: `n${i}i1`, placement: { x: 0, y: 0.25 } },
        { id: `n${i}i2`, placement: { x: 0, y: 0.75 } },
        { id: `n${i}o1`, placement: { x: 1, y: 0.25 } },
        { id: `n${i}o2`, placement: { x: 1, y: 0.75 } },
      ],
    }));
    const conns: [string, string, string, string, string][] = [];
    for (let i = 0; i < N; i++) {
      for (const k of [1, 2]) {
        const to = (i + k * 37) % N;
        conns.push([
          `c${conns.length}`,
          `n${i}`,
          `n${i}o${k}`,
          `n${to}`,
          `n${to}i${k}`,
        ]);
      }
    }
    const model = createGraphModel();
    submitChunked(model, nodes, conns);
    expect(model.reader.connections().length).toBe(20_000);

    const tree = createGeometryScene(model, { routers: straightRoutes() });
    const brute = createGeometryScene(model, {
      routers: straightRoutes(),
      index: createBruteForceIndex<string>(),
    });

    for (let q = 0; q < 20; q++) {
      const area = rect<"world">(
        between(rnd, 0, 19_000),
        between(rnd, 0, 19_000),
        800,
        600,
      );
      const items = tree.queryRect(area);
      const expectedNodes = model.reader
        .nodes()
        .filter((nr) => {
          const e = tree.node(nr.id);
          return e && rectsIntersect(e.paintedBounds, area);
        })
        .map((nr) => nr.id)
        .sort();
      const got = items
        .filter((i) => i.kind === "node")
        .map((i) => i.id as string)
        .sort();
      expect(got).toEqual(expectedNodes);
      expect(brute.queryRect(area)).toEqual(items);
    }

    for (let q = 0; q < 200; q++) {
      const point = { x: between(rnd, 0, 20_000), y: between(rnd, 0, 20_000) };
      const zoom = [0.5, 1, 2][q % 3] as number;
      const hits = tree.pick(point, { zoom });
      expect(brute.pick(point, { zoom })).toEqual(hits);
      // Independent expectation by scanning every entry.
      const expectPorts = new Set<string>();
      let nodeHits = 0;
      let connHits = 0;
      for (const nr of model.reader.nodes()) {
        const e = tree.node(nr.id);
        if (!e) continue;
        for (const a of e.anchors) {
          if (
            Math.hypot(point.x - a.position.x, point.y - a.position.y) <=
            a.captureRadiusPx / zoom
          ) {
            expectPorts.add(a.portId);
          }
        }
        if (shapeContains(e.hitShape, applyPoint(e.toLocal, point))) nodeHits++;
      }
      for (const cr of model.reader.connections()) {
        const path = tree.connection(cr.id)?.path;
        if (path && pathDistance(path, point) <= 4 / zoom) connHits++;
      }
      expect(
        new Set(hits.flatMap((h) => (h.kind === "port" ? [h.portId] : []))),
      ).toEqual(expectPorts);
      expect(hits.filter((h) => h.kind === "node").length).toBe(nodeHits);
      expect(hits.filter((h) => h.kind === "connection").length).toBe(connHits);
    }
  }, 60_000);
});

describe("picking measures only nearby path pieces", () => {
  it("long path far from the pointer: no exact distance, not a candidate", () => {
    const model = buildModel(
      [twoPortNode("a", 0, 0), twoPortNode("b", 3000, 1500)],
      [["c1", "a", "aR", "b", "bL"]],
    );
    const scene = createGeometryScene(model);
    const entry = scene.connection(connectionId("c1"));
    if (!entry?.path || !entry.paintedBounds) throw new Error("no path");
    // Inside the wire's overall box, far from every piece's box.
    const point = { x: 2900, y: 100 };
    const radius = 8; // max(tolerance 4, capture radius 8) at zoom 1
    expect(rectContainsPoint(entry.paintedBounds, point)).toBe(true);
    expect(entry.segments.length).toBeGreaterThan(4);
    for (const box of entry.segmentBounds) {
      const grown = rect<"world">(
        box.x - radius,
        box.y - radius,
        box.w + 2 * radius,
        box.h + 2 * radius,
      );
      expect(rectContainsPoint(grown, point)).toBe(false);
    }
    const counter = vi.mocked(pathDistance);
    counter.mockClear();
    expect(scene.pick(point, { zoom: 1 })).toEqual([]);
    expect(counter).not.toHaveBeenCalled();

    // A point on the curve is measured against nearby pieces only, and hits.
    const onCurve = pathPointAt(entry.path, 0.5);
    counter.mockClear();
    expect(scene.pick(onCurve, { zoom: 1 })).toEqual([
      { kind: "connection", connectionId: "c1" },
    ]);
    expect(counter.mock.calls.length).toBeGreaterThan(0);
    expect(counter.mock.calls.length).toBeLessThanOrEqual(3);
  });
});

describe("hidden ports are not pickable", () => {
  it("ports: false yields the node at a port anchor, never the port", () => {
    const model = buildModel([twoPortNode("a", 0, 0, { w: 100, h: 40 })]);
    const scene = createGeometryScene(model);
    // Right port anchor at (50, 0), on the node outline.
    expect(scene.pick({ x: 50, y: 0 }, { zoom: 0.1, ports: false })).toEqual([
      { kind: "node", nodeId: "a" },
    ]);
    expect(scene.pick({ x: 50, y: 0 }, { zoom: 0.1 })[0]).toEqual({
      kind: "port",
      nodeId: "a",
      portId: "aR",
    });
    // Outside the body but inside the capture radius: nothing without ports.
    const outside = { x: 50 + 30, y: 0 };
    expect(scene.pick(outside, { zoom: 0.1 })).toEqual([
      { kind: "port", nodeId: "a", portId: "aR" },
    ]);
    expect(scene.pick(outside, { zoom: 0.1, ports: false })).toEqual([]);
  });
});

describe("a node covers the ports of the nodes beneath it", () => {
  // Positions are node centers: `low` has its port at (20, 0); `high` is painted above it.
  const stacked = (x: number) =>
    buildModel([
      {
        id: "low",
        x: 0,
        y: 0,
        ports: [{ id: "p", placement: { x: 1, y: 0.5 } }],
      },
      { id: "high", x, y: 0, z: 1 },
    ]);
  const kinds = (model: ReturnType<typeof stacked>, order?: "portsLast") =>
    createGeometryScene(model, {
      ...(order ? { zOrder: ["node", "connection", "port"] } : {}),
    })
      .pick(
        { x: 20, y: 0 } as Parameters<
          ReturnType<typeof createGeometryScene>["pick"]
        >[0],
        { zoom: 1 },
      )
      .map((h) => h.kind);

  it("a port under a higher node is not picked, the node above it is", () => {
    expect(kinds(stacked(20))).toEqual(["node", "node"]);
  });

  it("a port on the edge of a higher node is still picked", () => {
    expect(kinds(stacked(40))[0]).toBe("port");
  });

  it("ports drawn as their own layer above everything are covered by no node", () => {
    expect(kinds(stacked(20), "portsLast")[0]).toBe("port");
  });
});

describe("raised nodes lie above the others", () => {
  // `first` is painted below `second`; their bodies overlap around (10, 0).
  const model = () =>
    buildModel([
      {
        id: "first",
        x: 0,
        y: 0,
        ports: [{ id: "p", placement: { x: 0.5, y: 0.5 } }],
      },
      { id: "second", x: 10, y: 0 },
    ]);
  const up = new Set<string>();
  const scene = createGeometryScene(model(), { raised: (id) => up.has(id) });
  const all = { x: -100, y: -100, w: 200, h: 200 } as Parameters<
    typeof scene.queryRect
  >[0];
  const painted = () => scene.queryRect(all).map((i) => i.id);
  const picked = () =>
    scene.pick({ x: 0, y: 0 } as Parameters<typeof scene.pick>[0], { zoom: 1 });

  it("a raised node is painted last and picked first, and drops back when no longer raised", () => {
    up.clear();
    expect(painted()).toEqual(["first", "second"]);
    // The port under `second` is covered.
    expect(picked().map((h) => h.kind)).toEqual(["node", "node"]);
    up.add("first");
    expect(painted()).toEqual(["second", "first"]);
    expect(picked()[0]).toMatchObject({ kind: "port", portId: "p" });
    expect(picked()[1]).toMatchObject({ kind: "node", nodeId: "first" });
    up.clear();
    expect(painted()).toEqual(["first", "second"]);
  });
});

describe("views of one scene raise their own nodes", () => {
  const model = () =>
    buildModel([
      { id: "first", x: 0, y: 0 },
      { id: "second", x: 10, y: 0 },
    ]);
  const scene = createGeometryScene(model());
  const all = { x: -100, y: -100, w: 200, h: 200 } as Parameters<
    typeof scene.queryRect
  >[0];
  const at = { x: 12, y: 0 } as Parameters<typeof scene.pick>[0];

  it("each view orders painting and picking by its own selection over one cache", () => {
    const left = scene.withRaised((id) => id === "first");
    const right = scene.withRaised((id) => id === "second");
    expect(left.queryRect(all).map((i) => i.id)).toEqual(["second", "first"]);
    expect(right.queryRect(all).map((i) => i.id)).toEqual(["first", "second"]);
    expect(left.pick(at, { zoom: 1 })[0]).toMatchObject({ nodeId: "first" });
    expect(right.pick(at, { zoom: 1 })[0]).toMatchObject({ nodeId: "second" });
    // The entries and the index are the same objects and the same writes.
    expect(left.node(nodeId("first"))).toBe(right.node(nodeId("first")));
    expect(left.stats()).toEqual(right.stats());
  });

  it("a view of the scene raises nothing when given nothing, whatever the scene's own option", () => {
    const own = createGeometryScene(model(), {
      raised: (id) => id === "first",
    });
    expect(own.queryRect(all).map((i) => i.id)).toEqual(["second", "first"]);
    expect(
      own
        .withRaised(undefined)
        .queryRect(all)
        .map((i) => i.id),
    ).toEqual(["first", "second"]);
  });
});
