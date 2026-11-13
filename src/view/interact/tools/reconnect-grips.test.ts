import { describe, expect, it } from "vitest";
import {
  type ConnectionId,
  createOrthogonalRouter,
  createRouteRegistry,
  nodeId,
  portId,
} from "../../../core/index.js";
import { gripEndAt } from "../../render/paint/previews/endpoint-grip.js";
import { createRouteEditorRegistry } from "../../render/registries/route-editor-registry.js";
import {
  cornerNode,
  createToolHarness,
} from "../../test-support/tool-harness.js";
import { createOrthogonalSegmentEditor } from "../route-edit/orthogonal-segment-editor.js";
import { connectionKey } from "../selection/selection-model.js";
import { reconnectGripsOf } from "./reconnect-tool.js";
import { createToolContext } from "./tool-context.js";

/** a.R = (40, 10) feeds b.L = (200, 90); the orthogonal wire's only inner segment is at x = 120. */
const setup = (over: { select?: boolean; options?: object } = {}) => {
  const routeEditors = createRouteEditorRegistry();
  routeEditors.register("default", createOrthogonalSegmentEditor());
  const h = createToolHarness({
    nodes: [cornerNode("a", 0, 0), cornerNode("b", 200, 80)],
    connections: [["w", "a", "aR", "b", "bL"]],
    routes: createRouteRegistry({ default: createOrthogonalRouter() }),
    routeEditors,
    options: { reconnect: {}, ...over.options },
  });
  const id = h.model.reader.connections()[0]?.id as ConnectionId;
  if (over.select !== false) h.selection.replace([connectionKey(id)]);
  return { h, id };
};

/** The tool context the harness builds, rebuilt here to read the grips directly. */
const contextOf = (h: ReturnType<typeof setup>["h"], zoom = 1) =>
  createToolContext({
    reader: h.model.reader,
    scene: h.scene,
    selection: h.selection,
    viewport: () => ({ zoom, panX: 0, panY: 0 }),
    can: () => ({ available: true }),
    plan: h.model.plan,
    options: () => ({ reconnect: {} }),
  })();

describe("endpoint grips", () => {
  it("a selected connection has one grip on each port's anchor", () => {
    const { h, id } = setup();
    const found = reconnectGripsOf(contextOf(h));
    expect(found?.connection).toBe(id);
    expect(found?.grips).toEqual([
      { end: "from", at: { x: 40, y: 10 } },
      { end: "to", at: { x: 200, y: 90 } },
    ]);
  });

  it("the capture radius is constant in CSS pixels at zoom 0.5 and 2", () => {
    const { h } = setup();
    for (const zoom of [0.5, 2]) {
      const found = reconnectGripsOf(contextOf(h, zoom));
      if (!found) throw new Error("grips expected");
      const at = (screenPx: number) => ({ x: 40 + screenPx / zoom, y: 10 });
      expect(gripEndAt(found, at(7), zoom), `zoom ${zoom}`).toBe("from");
      expect(gripEndAt(found, at(9), zoom), `zoom ${zoom}`).toBeUndefined();
    }
  });

  it("a partial option keeps the capture radius and the empty-drop default", () => {
    const { h } = setup();
    const ctx = createToolContext({
      reader: h.model.reader,
      scene: h.scene,
      selection: h.selection,
      viewport: () => ({ zoom: 1, panX: 0, panY: 0 }),
      can: () => ({ available: true }),
      plan: h.model.plan,
      options: () => ({ reconnect: { onEmptyDrop: "delete" } }),
    })();
    expect(ctx.options.reconnect).toEqual({
      onEmptyDrop: "delete",
      gripRadiusPx: 8,
    });
  });

  it("there are no grips with two connections selected, with none selected or with the tool off", () => {
    const { h } = setup();
    h.model.connect(
      { node: nodeId("b"), port: portId("bR") },
      { node: nodeId("a"), port: portId("aL") },
    );
    const ids = h.model.reader.connections().map((c) => c.id);
    h.selection.replace(ids.map(connectionKey));
    expect(reconnectGripsOf(contextOf(h))).toBeUndefined();
    h.selection.clear();
    expect(reconnectGripsOf(contextOf(h))).toBeUndefined();
    const off = setup({ options: { reconnect: false } });
    expect(
      reconnectGripsOf(
        createToolContext({
          reader: off.h.model.reader,
          scene: off.h.scene,
          selection: off.h.selection,
          viewport: () => ({ zoom: 1, panX: 0, panY: 0 }),
          can: () => ({ available: true }),
          plan: off.h.model.plan,
        })(),
      ),
    ).toBeUndefined();
  });

  it("a connection the capability model forbids detaching shows no grips", () => {
    const { h } = setup();
    h.model.submit({
      ops: [
        {
          op: "update",
          entity: "node",
          id: nodeId("a"),
          fields: { capabilities: { new: { disconnect: false } } },
        },
      ],
    });
    expect(reconnectGripsOf(contextOf(h))).toBeUndefined();
  });

  it("an endpoint grip wins over the route handles, which still work away from the ends", () => {
    const { h } = setup();
    h.down({ x: 40, y: 10 });
    expect(h.router.activeTool).toBe("reconnect");
    h.up({ x: 40, y: 10 });
    h.selection.replace([
      connectionKey(h.model.reader.connections()[0]?.id as ConnectionId),
    ]);
    h.down({ x: 120, y: 50 });
    expect(h.router.activeTool).toBe("route-edit");
  });
});
