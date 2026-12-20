/// <reference types="@vitest/browser-playwright" />
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  createOrthogonalRouter,
  createRouterRegistry,
  nodeId,
  type PathGeometry,
  portId,
  type RouterRegistry,
} from "../core/index.js";
import { buildModel, twoPortNode } from "../core/space/scene/scene-fixtures.js";
import { cleanupScope, frames, makeHost } from "./browser-support.js";
import { mountView } from "./mount-view.js";
import { createPainterRegistries } from "./render/registries/painters.js";

const cleanup = cleanupScope();

type Painted = { layer: "scene" | "interaction"; id: string; kind: string };

/** a -> b with a `default` connection c1, painted by a recording painter. */
async function setup(routers?: RouterRegistry) {
  const model = buildModel(
    [twoPortNode("a", 100, 100), twoPortNode("b", 400, 250)],
    [["c1", "a", "aR", "b", "bL"]],
  );
  const painted: Painted[] = [];
  const painters = createPainterRegistries();
  const view = mountView(makeHost(500, 350), {
    model,
    painters,
    ...(routers ? { routers } : {}),
    initialViewport: { zoom: 1, panX: 0, panY: 0 },
  });
  cleanup(() => view.dispose());
  const record = {
    paint(
      ctx: CanvasRenderingContext2D,
      i: { connection: { id: string }; path: PathGeometry },
    ) {
      painted.push({
        layer: ctx.canvas === view.canvases.scene ? "scene" : "interaction",
        id: i.connection.id,
        kind: i.path.kind,
      });
    },
  };
  painters.connections.replace("default", record);
  painters.connections.replace("ortho", record);
  await frames();
  return { model, view, painted };
}

const kindsOn = (painted: Painted[], layer: Painted["layer"]) => [
  ...new Set(painted.filter((p) => p.layer === layer).map((p) => p.kind)),
];

describe("routes in a mounted view", () => {
  it("a view mounted without routes paints Bezier as before", async () => {
    const { view, painted } = await setup();
    expect(kindsOn(painted, "scene")).toEqual(["cubic"]);
    expect(view.routers.has("default")).toBe(false);
  });

  it("replacing a kind's route repaints it orthogonally without remount, history or geometry work", async () => {
    const { model, view, painted } = await setup();
    let backgrounds = 0;
    view.painters.background.set(() => void backgrounds++);
    let interactions = 0;
    view.interactionPainters.add({
      order: 0,
      paint: () => void interactions++,
    });
    await frames();
    const history = model.historyState();
    const stats = view.geometryStats();
    backgrounds = 0;
    interactions = 0;
    painted.length = 0;

    view.routers.replace("default", createOrthogonalRouter());
    await frames();

    expect(kindsOn(painted, "scene")).toEqual(["polyline"]);
    expect(model.historyState()).toEqual(history);
    const after = view.geometryStats();
    expect(after?.nodeRebuilds).toBe(stats?.nodeRebuilds);
    expect(
      (after?.connectionRebuilds ?? 0) - (stats?.connectionRebuilds ?? 0),
    ).toBe(1);
    expect(backgrounds).toBe(0);
    expect(interactions).toBe(0);
  });
});

describe("routes in previews", () => {
  it("Move preview keeps the orthogonal shape on every frame", async () => {
    const { view, painted } = await setup(
      createRouterRegistry({ default: createOrthogonalRouter() }),
    );
    // The ghost node keeps its local body box while its world box moves with it.
    const bounds: { layer: string; json: string }[] = [];
    view.painters.nodes.replace("t", {
      paint: (ctx, i) =>
        void bounds.push({
          layer: ctx.canvas === view.canvases.scene ? "scene" : "interaction",
          json: JSON.stringify(i.bounds),
        }),
    });
    await frames();
    for (const dy of [10, 40, 80, 120]) {
      painted.length = 0;
      view.setToolPreview({
        kind: "move",
        offset: { x: 0, y: dy },
        moving: [nodeId("a")],
        locked: [],
      });
      await frames(2);
      expect(kindsOn(painted, "interaction")).toEqual(["polyline"]);
    }
    const local = new Set(bounds.map((b) => b.json));
    expect(bounds.some((b) => b.layer === "interaction")).toBe(true);
    expect(local.size).toBe(1);
    view.setToolPreview(null);
  });

  it("a resize preview routes the incident connection orthogonally", async () => {
    const { view, painted } = await setup(
      createRouterRegistry({ default: createOrthogonalRouter() }),
    );
    painted.length = 0;
    view.setToolPreview({
      kind: "resize",
      node: nodeId("a"),
      size: { width: 80, height: 20 },
      position: { x: 120, y: 100 },
      fixed: { x: -1, y: -1 },
    });
    await frames(2);
    expect(kindsOn(painted, "interaction")).toEqual(["polyline"]);
  });

  it("Connection drag with a Bezier default: the provisional path is a cubic, the committed orthogonal kind a polyline", async () => {
    const routers = createRouterRegistry();
    routers.register("ortho", createOrthogonalRouter());
    const { model, view, painted } = await setup(routers);
    const ctx = view.canvases.interaction.getContext("2d");
    if (!ctx) throw new Error("no context");
    const curve = vi.spyOn(ctx, "bezierCurveTo");
    view.setToolPreview({
      kind: "connect",
      source: { node: nodeId("a"), port: portId("aR") },
      pointer: { x: 300, y: 300 },
      target: undefined,
      candidates: [],
    });
    await frames(2);
    expect(curve).toHaveBeenCalled();
    expect(curve.mock.lastCall?.slice(4)).toEqual([300, 300]);
    view.setToolPreview(null);
    curve.mockRestore();

    painted.length = 0;
    const r = model.submit({
      ops: [
        {
          op: "add",
          entity: "connection",
          record: {
            id: connectionId("c2"),
            kind: "ortho",
            ends: [
              { node: nodeId("b"), port: portId("bR") },
              { node: nodeId("a"), port: portId("aL") },
            ],
          },
        },
      ],
    });
    expect(r.status).toBe("accepted");
    await frames();
    const c2 = painted.filter((p) => p.id === "c2" && p.layer === "scene");
    expect(c2.map((p) => p.kind)).toContain("polyline");
  });

  it("with an orthogonal default the connect preview is a polyline whose free end follows the pointer", async () => {
    const { view } = await setup(
      createRouterRegistry({ default: createOrthogonalRouter() }),
    );
    const ctx = view.canvases.interaction.getContext("2d");
    if (!ctx) throw new Error("no context");
    const curve = vi.spyOn(ctx, "bezierCurveTo");
    const line = vi.spyOn(ctx, "lineTo");
    for (const pointer of [
      { x: 300, y: 300 },
      { x: 320, y: 40 },
    ]) {
      line.mockClear();
      view.setToolPreview({
        kind: "connect",
        source: { node: nodeId("a"), port: portId("aR") },
        pointer,
        target: undefined,
        candidates: [],
      });
      await frames(2);
      expect(line.mock.calls.map((c) => c.join(","))).toContain(
        `${pointer.x},${pointer.y}`,
      );
    }
    expect(curve).not.toHaveBeenCalled();
    view.setToolPreview(null);
    curve.mockRestore();
    line.mockRestore();
  });
});
