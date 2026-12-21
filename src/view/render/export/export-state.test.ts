import { describe, expect, it } from "vitest";
import {
  type ConnectionId,
  connectionId,
  createGeometryScene,
  type GroupId,
  type NodeId,
  nodeId,
} from "../../../core/index.js";
import {
  buildModel,
  twoPortNode,
} from "../../../core/space/scene/scene-fixtures.js";
import {
  drawnBounds,
  exportItemState,
  type SelectedIds,
  selectionShown,
} from "./export-state.js";

function setup() {
  const model = buildModel(
    [
      twoPortNode("a", 0, 0),
      twoPortNode("b", 200, 0),
      twoPortNode("c", 400, 300),
    ],
    [
      ["ab", "a", "aR", "b", "bL"],
      ["bc", "b", "bR", "c", "cL"],
    ],
  );
  return { model, scene: createGeometryScene(model) };
}

function selected(
  nodes: readonly string[],
  connections: readonly string[] = [],
  groups: readonly GroupId[] = [],
): SelectedIds {
  return {
    nodeIds: () => nodes.map((n) => nodeId(n)) as NodeId[],
    connectionIds: () =>
      connections.map((c) => connectionId(c)) as ConnectionId[],
    groupIds: () => groups,
  };
}

describe("PNG export of the graph", () => {
  it("draws no selection, hover or hidden entity whatever the view shows", () => {
    const state = exportItemState();
    expect(state.isSelected("a")).toBe(false);
    expect(state.isHovered("a")).toBe(false);
    expect(state.isHidden?.("a")).toBe(false);
    expect(state.isUnconfirmed).toBeUndefined();
    expect(state.isBlocked).toBeUndefined();
    expect(state.isEditing).toBeUndefined();
  });

  it("keeps hidden what the app hides", () => {
    const state = exportItemState(undefined, (id) => id === "b");
    expect(state.isHidden?.("a")).toBe(false);
    expect(state.isHidden?.("b")).toBe(true);
  });

  it("a selection shows the selected nodes and the connections between them, and nothing else", () => {
    const { model } = setup();
    const shown = selectionShown(selected(["a", "b"]), model.reader);
    expect([...shown].sort()).toEqual(["a", "ab", "b"]);
    const state = exportItemState(shown);
    expect(state.isHidden?.("c")).toBe(true);
    expect(state.isHidden?.("bc")).toBe(true);
    expect(state.isHidden?.("ab")).toBe(false);
    expect(state.isSelected("a")).toBe(false);
  });

  it("a selected connection is shown without its nodes", () => {
    const { model } = setup();
    const shown = selectionShown(selected([], ["bc"]), model.reader);
    expect([...shown]).toEqual(["bc"]);
  });

  it("the area of the content covers every node and connection, and of a selection only what it shows", () => {
    const { model, scene } = setup();
    const all = drawnBounds(model.reader, scene, () => false);
    const c = scene.node(nodeId("c"))?.paintedBounds;
    const a = scene.node(nodeId("a"))?.paintedBounds;
    expect(all && c && a).toBeTruthy();
    if (!all || !c || !a) return;
    expect(all.x).toBeLessThanOrEqual(a.x);
    expect(all.x + all.w).toBeGreaterThanOrEqual(c.x + c.w);
    expect(all.y + all.h).toBeGreaterThanOrEqual(c.y + c.h);
    const shown = selectionShown(selected(["a", "b"]), model.reader);
    const part = drawnBounds(model.reader, scene, (id) => !shown.has(id));
    expect(part).toBeDefined();
    if (!part) return;
    expect(part.y + part.h).toBeLessThan(c.y);
  });

  it("a group's frame and title are part of the area", () => {
    const { model, scene } = setup();
    const made = model.groupNodes([nodeId("a")], {});
    if (made.status !== "accepted") throw new Error("group failed");
    const id = made.changed.groups[0] as GroupId;
    const group = scene.group(id);
    const shown = selectionShown(selected([], [], [id]), model.reader);
    const area = drawnBounds(model.reader, scene, (x) => !shown.has(x));
    expect(group && area).toBeTruthy();
    if (!group || !area) return;
    expect(area.y).toBeLessThanOrEqual(
      Math.min(group.frame.y, group.titleStrip.y),
    );
    expect(area.w).toBeGreaterThanOrEqual(group.frame.w);
  });

  it("nothing selected gives no area", () => {
    const { model, scene } = setup();
    const shown = selectionShown(selected([]), model.reader);
    expect(drawnBounds(model.reader, scene, (id) => !shown.has(id))).toBe(
      undefined,
    );
  });
});
