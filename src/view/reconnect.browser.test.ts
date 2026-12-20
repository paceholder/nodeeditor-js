/// <reference types="@vitest/browser-playwright" />
import { describe, expect, it } from "vitest";
import {
  connectionId,
  createOrthogonalRouter,
  createRouterRegistry,
} from "../core/index.js";
import { buildModel, twoPortNode } from "../core/space/scene/scene-fixtures.js";
import {
  cleanupScope,
  frames,
  makeHost,
  pixelAt,
  selConn,
} from "./browser-support.js";
import { key, mouse } from "./interact/input/input-test-support.js";
import { createOrthogonalSegmentEditor } from "./interact/route-edit/orthogonal-segment-editor.js";
import type { InteractionOptionsInput } from "./interact/tools/interaction-options.js";
import { mountView } from "./mount-view.js";
import { createRouteEditorRegistry } from "./render/registries/route-editor-registry.js";

const cleanup = cleanupScope();
const W = connectionId("w");

/**
 * a(100,100) feeds b(400,250) along wire `w`; e(400,400) has a free input. Ports sit on
 * the node's left and right edges: a.R = (120,100), b.L = (380,250), e.L = (380,400),
 * a.L = (80,100).
 */
async function setup(reconnect: InteractionOptionsInput["reconnect"] = {}) {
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
    routers: createRouterRegistry({ default: createOrthogonalRouter() }),
    routeEditors,
    interaction: { reconnect },
    initialViewport: { zoom: 1, panX: 0, panY: 0 },
  });
  cleanup(() => view.dispose());
  await frames();
  const ends = () => {
    const c = model.reader.getConnection(W);
    return c && { ends: [c.ends[0].port, c.ends[1].port] };
  };
  const changes: number[] = [];
  model.on("change", (e) => changes.push(e.patch.ops.length));
  return { model, view, ends, changes };
}

const ORIGINAL = { ends: ["aR", "bL"] };

describe("endpoint reconnection in a mounted view", () => {
  it("dragging the wire near its target end to a free compatible port moves the end: same ID, one history entry, undo restores", async () => {
    const { model, view, ends, changes } = await setup();
    const m = mouse(view);
    m.drag([340, 250], [380, 400]);
    await frames();
    expect(ends()).toEqual({ ends: ["aR", "eL"] });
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
    m.down(340, 250);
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
    mouse(view).drag([340, 250], [80, 100]);
    await frames();
    expect(ends()).toEqual(ORIGINAL);
    expect(changes).toEqual([]);
    expect(rejected).toHaveLength(1);
  });

  it("a drop on empty space keeps the connection with the default option", async () => {
    const { view, ends, changes } = await setup();
    mouse(view).drag([340, 250], [520, 120]);
    await frames();
    expect(ends()).toEqual(ORIGINAL);
    expect(changes).toEqual([]);
  });

  it("a drop on empty space with onEmptyDrop delete removes the connection as one entry that undo restores", async () => {
    const { model, view, ends, changes } = await setup({
      onEmptyDrop: "delete",
    });
    mouse(view).drag([340, 250], [520, 120]);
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
    m.down(340, 250);
    m.move(380, 300);
    m.move(380, 400);
    key(view.element, "Escape");
    m.up(380, 400);
    await frames();
    expect(ends()).toEqual(ORIGINAL);
    expect(changes).toEqual([]);
  });

  it("is off by default: dragging a wire does not start a reconnect", async () => {
    const { view, ends } = await setup(false);
    mouse(view).drag([340, 250], [380, 400]);
    await frames();
    expect(ends()).toEqual(ORIGINAL);
  });

  it("a locked view shows no grab cue over the wire and a drag near its end starts no reconnect", async () => {
    const { view, ends, changes } = await setup();
    view.setLocked(true);
    const m = mouse(view);
    m.move(340, 250);
    await frames();
    expect(pixelAt(view.canvases.interaction, 340, 250)[3]).toBe(0);
    m.drag([340, 250], [380, 400]);
    await frames();
    expect(ends()).toEqual(ORIGINAL);
    expect(changes).toEqual([]);
  });

  it("a press on a port draws a new connection and leaves the existing one alone", async () => {
    const { model, view, ends } = await setup();
    // a.R carries the wire; a press on the port itself starts a fresh one toward e's input.
    mouse(view).drag([120, 100], [380, 400]);
    await frames();
    expect(ends()).toEqual(ORIGINAL);
    expect(model.reader.connections()).toHaveLength(2);
  });

  it("the hover cue is drawn over the wire and is gone after a drop back on the same port", async () => {
    const { view, ends, changes } = await setup();
    const m = mouse(view);
    const cueAt = () => pixelAt(view.canvases.interaction, 340, 250)[3];
    m.move(340, 250);
    await frames();
    expect(cueAt()).toBeGreaterThan(0);
    // Pull the end off and drop it back on the port it came from: nothing is committed.
    m.down(340, 250);
    m.move(340, 300);
    m.move(380, 250);
    m.up(380, 250);
    await frames();
    expect(ends()).toEqual(ORIGINAL);
    expect(changes).toEqual([]);
    expect(cueAt()).toBe(0);
  });

  it("the grab cue follows the wire when the view pans under a resting pointer", async () => {
    const { view } = await setup();
    const m = mouse(view);
    const cueAt = (x: number) => pixelAt(view.canvases.interaction, x, 250)[3];
    m.move(340, 250);
    await frames();
    // The wire's end b.L is at x = 380: past the port's outline nothing is faded.
    expect(cueAt(400)).toBe(0);
    // The wire moves 40 px right; the resting pointer is now 80 px from the port, so the
    // faded part reaches from the grab point under the pointer to the port at x = 420.
    view.viewport.panBy(40, 0);
    await frames();
    expect(cueAt(340)).toBeGreaterThan(0);
    expect(cueAt(400)).toBeGreaterThan(0);
  });

  it("the grab cue goes when the view zooms and the resting pointer is no longer near the wire", async () => {
    const { view } = await setup();
    const m = mouse(view);
    const cueAt = () => pixelAt(view.canvases.interaction, 340, 250)[3];
    m.move(340, 250);
    await frames();
    expect(cueAt()).toBeGreaterThan(0);
    // Zoomed about the corner, the pointer rests over world (170, 125), far from the wire.
    view.viewport.zoomAt({ x: 0, y: 0 }, 2);
    await frames();
    expect(cueAt()).toBe(0);
  });

  it("a route-edit drag of a selected wire's handle still works", async () => {
    const { model, view } = await setup();
    view.selection.replace([selConn(W)]);
    await frames();
    // The wire runs (120,100) (250,100) (250,250) (380,250): drag its vertical segment.
    mouse(view).drag([250, 175], [290, 175]);
    await frames();
    expect(model.reader.getConnection(W)?.route).toEqual([
      { kind: "segment", orientation: "vertical", at: 290 },
    ]);
  });
});
