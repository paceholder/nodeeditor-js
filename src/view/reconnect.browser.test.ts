/// <reference types="@vitest/browser-playwright" />
import { describe, expect, it } from "vitest";
import {
  connectionId,
  createOrthogonalRouter,
  createRouteRegistry,
} from "../core/index.js";
import { buildModel, twoPortNode } from "../core/space/scene/scene-fixtures.js";
import { cleanupScope, frames, makeHost, selConn } from "./browser-support.js";
import { key, mouse } from "./interact/input/input-test-support.js";
import { createOrthogonalSegmentEditor } from "./interact/route-edit/orthogonal-segment-editor.js";
import type { ToolOptionsInput } from "./interact/tools/thresholds.js";
import { mountView } from "./mount-view.js";
import { createRouteEditorRegistry } from "./render/registries/route-editor-registry.js";

const cleanup = cleanupScope();
const W = connectionId("w");

/**
 * a(100,100) feeds b(400,250) along wire `w`; e(400,400) has a free input. Ports sit on
 * the node's left and right edges: a.R = (120,100), b.L = (380,250), e.L = (380,400),
 * a.L = (80,100).
 */
async function setup(reconnect: ToolOptionsInput["reconnect"] = {}) {
  const model = buildModel(
    [
      twoPortNode("a", 100, 100),
      twoPortNode("b", 400, 250),
      twoPortNode("e", 400, 400),
    ],
    [["w", "a", "aR", "b", "bL"]],
  );
  const routeEditors = createRouteEditorRegistry();
  routeEditors.register("default", createOrthogonalSegmentEditor());
  const view = mountView(makeHost(600, 600), {
    model,
    routes: createRouteRegistry({ default: createOrthogonalRouter() }),
    routeEditors,
    input: { toolOptions: { reconnect } },
    initialViewport: { zoom: 1, panX: 0, panY: 0 },
  });
  cleanup(() => view.dispose());
  view.selection.replace([selConn(W)]);
  await frames();
  const ends = () => {
    const c = model.reader.getConnection(W);
    return c && { from: c.from.port, to: c.to.port };
  };
  const changes: number[] = [];
  model.on("change", (e) => changes.push(e.patch.ops.length));
  return { model, view, ends, changes };
}

const ORIGINAL = { from: "aR", to: "bL" };

describe("endpoint reconnection in a mounted view", () => {
  it("dragging the target-end grip to a free compatible port moves the end: same ID, one history entry, undo restores", async () => {
    const { model, view, ends, changes } = await setup();
    const m = mouse(view);
    m.drag([380, 250], [380, 400]);
    await frames();
    expect(ends()).toEqual({ from: "aR", to: "eL" });
    expect(model.reader.connections().map((c) => c.id)).toEqual([W]);
    expect(changes).toEqual([1]);
    expect(model.historyState().undoLabel).toBe("Reconnect");
    model.undo();
    await frames();
    expect(ends()).toEqual(ORIGINAL);
  });

  it("the stored connection stays in the model while the end is dragged", async () => {
    const { view, ends, changes } = await setup();
    const m = mouse(view);
    m.down(380, 250);
    m.move(380, 300);
    m.move(380, 400);
    await frames();
    expect(ends()).toEqual(ORIGINAL);
    expect(changes).toEqual([]);
    m.up(380, 400);
  });

  it("a drop on an incompatible port keeps the original and reports the refusal", async () => {
    const { view, ends, changes } = await setup();
    const rejected: string[] = [];
    view.on("connection-rejected", (e) => rejected.push(e.rejection.code));
    // The wire's own source node: the default policy refuses joining a node to itself.
    mouse(view).drag([380, 250], [80, 100]);
    await frames();
    expect(ends()).toEqual(ORIGINAL);
    expect(changes).toEqual([]);
    expect(rejected).toHaveLength(1);
  });

  it("a drop on empty space keeps the connection with the default option", async () => {
    const { view, ends, changes } = await setup();
    mouse(view).drag([380, 250], [520, 120]);
    await frames();
    expect(ends()).toEqual(ORIGINAL);
    expect(changes).toEqual([]);
  });

  it("a drop on empty space with onEmptyDrop delete removes the connection as one entry that undo restores", async () => {
    const { model, view, ends, changes } = await setup({
      onEmptyDrop: "delete",
    });
    mouse(view).drag([380, 250], [520, 120]);
    await frames();
    expect(model.reader.connections()).toHaveLength(0);
    expect(changes).toEqual([1]);
    model.undo();
    await frames();
    expect(ends()).toEqual(ORIGINAL);
  });

  it("Escape during the drag keeps the original", async () => {
    const { view, ends, changes } = await setup();
    const m = mouse(view);
    m.down(380, 250);
    m.move(380, 300);
    m.move(380, 400);
    key(view.element, "Escape");
    m.up(380, 400);
    await frames();
    expect(ends()).toEqual(ORIGINAL);
    expect(changes).toEqual([]);
  });

  it("is off by default: no grips start a reconnect", async () => {
    const { view, ends } = await setup(false);
    mouse(view).drag([380, 250], [380, 400]);
    await frames();
    expect(ends()).toEqual(ORIGINAL);
  });

  it("Alt on the grip draws a new connection instead and leaves the selected one alone", async () => {
    const { model, view, ends } = await setup();
    // a.R carries the selected wire; from there Alt starts a fresh one toward e's input.
    mouse(view).drag([120, 100], [380, 400], { alt: true });
    await frames();
    expect(ends()).toEqual(ORIGINAL);
    expect(model.reader.connections()).toHaveLength(2);
  });

  it("a route-edit drag away from the ends still works", async () => {
    const { model, view } = await setup();
    // The wire runs (120,100) (250,100) (250,250) (380,250): drag its vertical segment.
    mouse(view).drag([250, 175], [290, 175]);
    await frames();
    expect(model.reader.getConnection(W)?.route).toEqual([
      { kind: "segment", orientation: "vertical", at: 290 },
    ]);
  });
});
