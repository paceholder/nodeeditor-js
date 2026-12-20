import { describe, expect, it } from "vitest";
import {
  type ConnectionId,
  createOrthogonalRouter,
  createRouterRegistry,
  nodeId,
  type Point,
  pathPointAt,
  portId,
} from "../../../core/index.js";
import { createRouteEditorRegistry } from "../../render/registries/route-editor-registry.js";
import {
  cornerNode,
  createToolHarness,
} from "../../test-support/tool-harness.js";
import { createOrthogonalSegmentEditor } from "../route-edit/orthogonal-segment-editor.js";
import { connectionKey } from "../selection/selection-model.js";
import { wireGrabAt } from "./reconnect-tool.js";
import { routeCursorAt } from "./route-edit-tool.js";
import { createToolContext } from "./tool-context.js";
import { createWireGrabWiring } from "./wire-grab.js";

/** a.R = (40, 10) feeds b.L = (200, 90); the default wire is a curve between them. */
const setup = (over: { orthogonal?: boolean } = {}) => {
  const routeEditors = createRouteEditorRegistry();
  routeEditors.register("default", createOrthogonalSegmentEditor());
  const h = createToolHarness({
    nodes: [cornerNode("a", 0, 0), cornerNode("b", 200, 80)],
    connections: [["w", "a", "aR", "b", "bL"]],
    ...(over.orthogonal
      ? {
          routers: createRouterRegistry({ default: createOrthogonalRouter() }),
          routeEditors,
        }
      : {}),
    options: { reconnect: {} },
  });
  const id = h.model.reader.connections()[0]?.id as ConnectionId;
  return { h, id };
};
type Setup = ReturnType<typeof setup>["h"];

const contextOf = (h: Setup, options: object = { reconnect: {} }) =>
  createToolContext({
    reader: h.model.reader,
    scene: h.scene,
    selection: h.selection,
    viewport: () => ({ zoom: 1, panX: 0, panY: 0 }),
    can: () => ({ available: true }),
    plan: h.model.plan,
    options: () => options,
  })();

/** The point of the wire at path parameter `t`. */
function onWire(h: Setup, id: ConnectionId, t: number): Point<"world"> {
  const path = h.scene.connection(id)?.path;
  if (!path) throw new Error("no path");
  return pathPointAt(path, t);
}

describe("grabbing a connection close to an end pulls that end off", () => {
  it("a point near the first end takes the first end, near the last the second end", () => {
    const { h, id } = setup();
    const ctx = contextOf(h);
    const near = wireGrabAt(onWire(h, id, 0.15), ctx);
    expect(near).toMatchObject({ connection: id, end: "first", port: "aR" });
    expect(near?.fixed).toEqual({ node: nodeId("b"), port: portId("bL") });
    const far = wireGrabAt(onWire(h, id, 0.85), ctx);
    expect(far).toMatchObject({ connection: id, end: "second", port: "bL" });
    expect(far?.fixed).toEqual({ node: nodeId("a"), port: portId("aR") });
  });

  it("the grab point is the nearest point of the path, and its parameter says where", () => {
    const { h, id } = setup();
    const press = onWire(h, id, 0.15);
    const grab = wireGrabAt(press, contextOf(h));
    expect(grab).toBeDefined();
    expect(grab?.t).toBeCloseTo(0.15, 1);
    expect(grab?.at.x).toBeCloseTo(press.x, 0);
    expect(grab?.at.y).toBeCloseTo(press.y, 0);
  });

  it("nothing is grabbed with the tool off, off the wire or over a port", () => {
    const { h, id } = setup();
    const press = onWire(h, id, 0.15);
    expect(wireGrabAt(press, contextOf(h, {}))).toBeUndefined();
    expect(wireGrabAt({ x: 120, y: 300 }, contextOf(h))).toBeUndefined();
    // On a port's anchor the port wins.
    expect(wireGrabAt({ x: 40, y: 10 }, contextOf(h))).toBeUndefined();
  });

  it("nothing is grabbed when the capability model forbids detaching", () => {
    const { h, id } = setup();
    const press = onWire(h, id, 0.15);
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
    expect(wireGrabAt(press, contextOf(h))).toBeUndefined();
  });

  it("the wire is taken hold of from 12 CSS pixels away and no farther", () => {
    const { h, id } = setup();
    const ctx = contextOf(h);
    const on = onWire(h, id, 0.15);
    const off = (d: number) => ({ x: on.x, y: on.y - d }) as Point<"world">;
    expect(wireGrabAt(off(9), ctx)?.connection).toBe(id);
    expect(wireGrabAt(off(20), ctx)).toBeUndefined();
  });

  it("no selection is needed, and a press on the wire starts the reconnect tool", () => {
    const { h, id } = setup();
    expect(h.selection.size).toBe(0);
    h.down(onWire(h, id, 0.15));
    expect(h.router.activeTool).toBe("reconnect");
  });

  it("a press with a modifier, or on a port, is not the reconnect tool's", () => {
    const { h, id } = setup();
    const press = onWire(h, id, 0.15);
    h.down(press, { modifiers: { shift: true } });
    expect(h.router.activeTool).not.toBe("reconnect");
    h.up(press);
    h.down({ x: 40, y: 10 });
    expect(h.router.activeTool).toBe("connect");
  });

  it("a route handle of a selected orthogonal wire is edited, not pulled off", () => {
    const { h, id } = setup({ orthogonal: true });
    h.selection.replace([connectionKey(id)]);
    h.down({ x: 120, y: 50 });
    expect(h.router.activeTool).toBe("route-edit");
    h.up({ x: 120, y: 50 });
    h.selection.clear();
    h.down({ x: 120, y: 50 });
    expect(h.router.activeTool).not.toBe("reconnect");
  });

  it("a route handle inside an end's grab zone shows the route cursor and no grab cue", () => {
    const routeEditors = createRouteEditorRegistry();
    routeEditors.register("default", createOrthogonalSegmentEditor());
    const routers = createRouterRegistry({ default: createOrthogonalRouter() });
    // a.R = (40, 10) feeds b.L = (400, 90): a long wire whose vertical segment is near a.
    const h = createToolHarness({
      nodes: [cornerNode("a", 0, 0), cornerNode("b", 400, 80)],
      connections: [["w", "a", "aR", "b", "bL"]],
      routers,
      routeEditors,
      options: { reconnect: {} },
    });
    const id = h.model.reader.connections()[0]?.id as ConnectionId;
    expect(
      h.model.execute({
        kind: "setRoute",
        connection: id,
        route: [{ kind: "segment", orientation: "vertical", at: 80 }],
      }).status,
    ).toBe("accepted");
    h.selection.replace([connectionKey(id)]);
    const ctx = createToolContext({
      reader: h.model.reader,
      scene: h.scene,
      selection: h.selection,
      viewport: () => ({ zoom: 1, panX: 0, panY: 0 }),
      can: () => ({ available: true }),
      plan: h.model.plan,
      options: () => ({ reconnect: {} }),
      routeEditors,
    })();
    // The middle of the vertical segment, a fifth of the way along the wire.
    const handle = { x: 80, y: 50 } as Point<"world">;
    expect(wireGrabAt(handle, ctx)?.end).toBe("first");
    let cues = 0;
    const wiring = createWireGrabWiring({
      model: h.model,
      context: () => ctx,
      preview: () => null,
      interactionPainters: {
        add: () => () => undefined,
        invalidate: () => cues++,
      },
    });
    wiring.track(handle);
    expect(cues).toBe(0);
    expect(routeCursorAt(handle, ctx)).toBe("ew-resize");
    h.down(handle);
    expect(h.router.activeTool).toBe("route-edit");
    wiring.dispose();
  });

  it("the middle half of a wire is not grabbed, so it stays free for selecting and editing", () => {
    const { h, id } = setup();
    const ctx = contextOf(h);
    for (const t of [0.35, 0.5, 0.65]) {
      expect(wireGrabAt(onWire(h, id, t), ctx)).toBeUndefined();
    }
    h.down(onWire(h, id, 0.5));
    expect(h.router.activeTool).toBe("select-move");
  });
});
