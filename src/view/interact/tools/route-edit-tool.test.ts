import { describe, expect, it } from "vitest";
import {
  type ConnectionId,
  createOrthogonalRouter,
  createRouterRegistry,
  type RouteConstraint,
} from "../../../core/index.js";
import { createRouteEditorRegistry } from "../../render/registries/route-editor-registry.js";
import {
  createSnapshotToolHarness,
  recordOf,
} from "../../test-support/snapshot-tool-harness.js";
import {
  cornerNode,
  createToolHarness,
  type ToolHarness,
} from "../../test-support/tool-harness.js";
import { createOrthogonalSegmentEditor } from "../route-edit/orthogonal-segment-editor.js";
import { connectionKey } from "../selection/selection-model.js";
import type { InteractionOptionsInput } from "./interaction-options.js";

const V = (at: number): RouteConstraint => ({
  kind: "segment",
  orientation: "vertical",
  at,
});

/**
 * a(0,0) -> b(200,80): the wire runs (40,10) (120,10) (120,90) (200,90), so its only inner
 * segment is the vertical one at x = 120, y 10..90.
 */
function setup(opts: {
  editor?: boolean;
  select?: boolean;
  route?: readonly RouteConstraint[];
  options?: InteractionOptionsInput;
}) {
  const routeEditors = createRouteEditorRegistry();
  if (opts.editor !== false) {
    routeEditors.register("default", createOrthogonalSegmentEditor());
  }
  const h = createToolHarness({
    nodes: [cornerNode("a", 0, 0), cornerNode("b", 200, 80)],
    connections: [["c1", "a", "aR", "b", "bL"]],
    routers: createRouterRegistry({ default: createOrthogonalRouter() }),
    routeEditors,
    ...(opts.options ? { options: opts.options } : {}),
  });
  const id = h.model.reader.connections()[0]?.id as ConnectionId;
  if (opts.route) {
    h.model.execute({ kind: "setRoute", connection: id, route: opts.route });
  }
  if (opts.select !== false) h.selection.replace([connectionKey(id)]);
  return { h, id };
}

const routeOf = (h: ToolHarness, id: ConnectionId) =>
  h.model.reader.getConnection(id)?.route;

describe("route-edit tool: entities a drag involves", () => {
  it("a drag involves its connection: removing it cancels with nothing committed", () => {
    const { h, id } = setup({});
    h.down({ x: 120, y: 50 });
    h.move({ x: 140, y: 50 });
    expect(h.router.activeTool).toBe("route-edit");
    h.model.execute({ kind: "disconnect", connection: id });
    expect(h.router.activeTool).toBeUndefined();
    expect(h.cancellations).toEqual([{ reason: "entity-removed", ids: [id] }]);
    expect(h.log.previews.at(-1)).toBeNull();
    expect(h.log.commits).toEqual([]);
  });
});

describe("route-edit tool: changes to involved entities from a backend-owned document", () => {
  /** The wire of `setup`, selected, on a backend-owned document. */
  const synced = () => {
    const routeEditors = createRouteEditorRegistry();
    routeEditors.register("default", createOrthogonalSegmentEditor());
    const h = createSnapshotToolHarness({
      nodes: [cornerNode("a", 0, 0), cornerNode("b", 200, 80)],
      connections: [["c1", "a", "aR", "b", "bL"]],
      routers: createRouterRegistry({ default: createOrthogonalRouter() }),
      routeEditors,
    });
    const id = h.model.reader.connections()[0]?.id as ConnectionId;
    h.selection.replace([connectionKey(id)]);
    return { h, id };
  };

  it("a push removing the wire cancels with entity-removed and submits nothing", () => {
    const { h, id } = synced();
    h.down({ x: 120, y: 50 });
    h.move({ x: 140, y: 50 });
    h.push((s) => {
      s.connections = [];
    });
    expect(h.cancellations).toEqual([{ reason: "entity-removed", ids: [id] }]);
    h.up({ x: 140, y: 50 });
    expect(h.backend.calls).toEqual([]);
  });

  it("a push changing the wire's route cancels with external-change", () => {
    const { h, id } = synced();
    h.down({ x: 120, y: 50 });
    h.move({ x: 140, y: 50 });
    h.push((s) => {
      recordOf(s.connections, "c1").route = [V(100)];
    });
    expect(h.cancellations).toEqual([{ reason: "external-change", ids: [id] }]);
    h.up({ x: 140, y: 50 });
    expect(h.backend.calls).toEqual([]);
  });

  it("a rollback after the backend rejects an edit of the wire cancels with external-change", async () => {
    const { h, id } = synced();
    h.model.execute({ kind: "setRoute", connection: id, route: [V(130)] });
    h.down({ x: 130, y: 50 });
    h.move({ x: 150, y: 50 });
    expect(h.router.activeTool).toBe("route-edit");
    await h.answer(0, "rejected");
    expect(routeOf(h, id)).toBeUndefined();
    expect(h.cancellations).toEqual([{ reason: "external-change", ids: [id] }]);
    h.up({ x: 150, y: 50 });
    expect(h.backend.calls).toHaveLength(1);
  });

  it("an unrelated push does not cancel; the release submits one setRoute", () => {
    const { h, id } = synced();
    h.down({ x: 120, y: 50 });
    h.move({ x: 160, y: 55 });
    h.push((s) => {
      recordOf(s.nodes, "b").title = "Renamed";
    });
    h.up({ x: 160, y: 55 });
    expect(h.cancellations).toEqual([]);
    expect(h.backend.calls).toHaveLength(1);
    expect(routeOf(h, id)).toEqual([V(160)]);
  });
});

describe("route-edit tool: drag", () => {
  it("a drag on a handle previews each move and commits one setRoute", () => {
    const { h, id } = setup({});
    expect(h.down({ x: 120, y: 50 }).handled).toBe(true);
    expect(h.router.activeTool).toBe("route-edit");
    h.move({ x: 140, y: 52 });
    h.move({ x: 160, y: 55 });
    expect(h.log.previews).toEqual([
      { kind: "route", connection: id, route: [V(140)] },
      { kind: "route", connection: id, route: [V(160)] },
    ]);
    h.up({ x: 160, y: 55 });
    expect(h.log.commits).toEqual([
      { kind: "setRoute", connection: id, route: [V(160)] },
    ]);
    expect(h.log.previews.at(-1)).toBeNull();
    expect(routeOf(h, id)).toEqual([V(160)]);
    // The wire stays selected and no node moved.
    expect(h.selection.connectionIds()).toEqual([id]);
  });

  it("undo restores the constraints", () => {
    const { h, id } = setup({});
    h.down({ x: 120, y: 50 });
    h.move({ x: 150, y: 50 });
    h.up({ x: 150, y: 50 });
    expect(routeOf(h, id)).toEqual([V(150)]);
    h.model.undo();
    expect(routeOf(h, id)).toBeUndefined();
  });

  it("Escape discards the preview and commits nothing", () => {
    const { h, id } = setup({});
    h.down({ x: 120, y: 50 });
    h.move({ x: 150, y: 50 });
    h.key("Escape");
    expect(h.log.commits).toEqual([]);
    expect(h.log.previews.at(-1)).toBeNull();
    expect(h.router.activeTool).toBeUndefined();
    expect(routeOf(h, id)).toBeUndefined();
  });

  it("a press below the drag threshold commits nothing", () => {
    const { h } = setup({});
    h.down({ x: 120, y: 50 });
    h.move({ x: 121, y: 50 });
    h.up({ x: 121, y: 50 });
    expect(h.log.commits).toEqual([]);
    expect(h.log.previews).toEqual([]);
  });

  it("a drag of a pinned segment back to its start commits nothing", () => {
    const { h } = setup({ route: [V(100)] });
    h.down({ x: 100, y: 50 });
    h.move({ x: 150, y: 50 });
    h.move({ x: 100, y: 50 });
    h.up({ x: 100, y: 50 });
    expect(h.log.commits).toEqual([]);
  });
});

describe("route-edit tool: split and normalization", () => {
  // The wire runs (40,10) (120,10) (120,90) (200,90); the diamond of the vertical middle
  // segment sits 16 below its square: (120, 66).
  it("a press on the diamond wins over the square and shows the move cursor", () => {
    const { h } = setup({});
    h.down({ x: 120, y: 66 });
    expect(h.router.activeTool).toBe("route-edit");
    expect(h.log.cursors.at(-1)).toBe("move");
  });

  it("dragging the diamond adds bends in one history entry", () => {
    const { h, id } = setup({});
    const before = h.model.reader.connections().length;
    h.down({ x: 120, y: 66 });
    h.move({ x: 150, y: 66 });
    h.move({ x: 160, y: 66 });
    h.up({ x: 160, y: 66 });
    expect(h.log.commits).toHaveLength(1);
    const route = routeOf(h, id) ?? [];
    expect(route.length).toBeGreaterThanOrEqual(2);
    expect(route.some((p) => p.orientation === "horizontal")).toBe(true);
    expect(route.some((p) => p.at === 160)).toBe(true);
    expect(h.model.reader.connections()).toHaveLength(before);
    h.model.undo();
    expect(routeOf(h, id)).toBeUndefined();
  });

  it("the first segment can be dragged: a step appears after the stub", () => {
    const { h, id } = setup({});
    h.down({ x: 80, y: 10 });
    h.move({ x: 80, y: 30 });
    h.move({ x: 80, y: 40 });
    h.up({ x: 80, y: 40 });
    expect(routeOf(h, id)).toEqual([
      { kind: "segment", orientation: "horizontal", at: 40 },
    ]);
  });

  it("Drag back to the start: no pin and no history entry", () => {
    const { h, id } = setup({});
    h.down({ x: 80, y: 10 });
    h.move({ x: 80, y: 40 });
    h.move({ x: 80, y: 10 });
    h.up({ x: 80, y: 10 });
    expect(h.log.commits).toEqual([]);
    expect(routeOf(h, id)).toBeUndefined();
  });
});

describe("route-edit tool: acceptance", () => {
  it("an unselected wire is not accepted", () => {
    const { h } = setup({ select: false });
    h.down({ x: 120, y: 50 });
    expect(h.router.activeTool).toBe("select-move");
  });

  it("Kind without an editor starts no route edit", () => {
    const { h, id } = setup({ editor: false });
    h.down({ x: 120, y: 50 });
    expect(h.router.activeTool).not.toBe("route-edit");
    h.move({ x: 160, y: 50 });
    h.up({ x: 160, y: 50 });
    expect(h.log.commits).toEqual([]);
    expect(routeOf(h, id)).toBeUndefined();
  });

  it("First and last segments are draggable too", () => {
    const { h } = setup({});
    h.down({ x: 80, y: 10 });
    expect(h.router.activeTool).toBe("route-edit");
    h.up({ x: 80, y: 10 });
    h.down({ x: 160, y: 90 });
    expect(h.router.activeTool).toBe("route-edit");
  });
});

describe("route-edit tool: double-click", () => {
  const click = (h: ToolHarness) => {
    h.down({ x: 100, y: 50 });
    h.up({ x: 100, y: 50 });
  };

  it("two presses within doubleClickMs on a pinned handle free it", () => {
    const { h, id } = setup({ route: [V(100)] });
    click(h);
    expect(h.log.commits).toEqual([]);
    click(h);
    expect(h.log.commits).toEqual([
      { kind: "setRoute", connection: id, route: [] },
    ]);
    expect(routeOf(h, id)).toBeUndefined();
  });

  it("two slow presses do not", () => {
    const { h, id } = setup({
      route: [V(100)],
      options: { doubleClickMs: 1 },
    });
    click(h);
    click(h);
    expect(h.log.commits).toEqual([]);
    expect(routeOf(h, id)).toEqual([V(100)]);
  });

  it("a double-click on a free handle does nothing", () => {
    const { h, id } = setup({});
    h.down({ x: 120, y: 50 });
    h.up({ x: 120, y: 50 });
    h.down({ x: 120, y: 50 });
    h.up({ x: 120, y: 50 });
    expect(h.log.commits).toEqual([]);
    expect(routeOf(h, id)).toBeUndefined();
  });

  it("a drag between the presses breaks the double-click", () => {
    const { h } = setup({ route: [V(100)] });
    click(h);
    h.down({ x: 100, y: 50 });
    h.move({ x: 110, y: 50 });
    h.up({ x: 110, y: 50 });
    expect(h.log.commits).toHaveLength(1);
    expect(h.log.commits[0]).toMatchObject({ route: [V(110)] });
  });
});
