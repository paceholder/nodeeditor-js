import { describe, expect, it } from "vitest";
import { type NodeId, nodeId } from "../../../core/index.js";
import { twoPortNode } from "../../../core/space/scene/scene-fixtures.js";
import {
  createSnapshotToolHarness,
  recordOf,
} from "../../test-support/snapshot-tool-harness.js";
import {
  cornerNode,
  cornerOf,
  createToolHarness,
} from "../../test-support/tool-harness.js";
import { connectionKey, nodeKey } from "../selection/selection-model.js";
import { selectMoveTool } from "./select-move-tool.js";

const N = (id: string): NodeId => nodeId(id);

const three = () =>
  createToolHarness({
    nodes: [
      cornerNode("a", 0, 0),
      cornerNode("b", 3, 100),
      cornerNode("c", 200, 0),
    ],
  });

function pos(h: Parameters<typeof cornerOf>[0], id: string) {
  return cornerOf(h, id);
}

describe("select/move tool: selection", () => {
  it("a click below the threshold selects without committing a move", () => {
    const h = three();
    h.down({ x: 20, y: 10 });
    h.move({ x: 21, y: 11 });
    h.up({ x: 21, y: 11 });
    expect(h.selection.keys()).toEqual([nodeKey(N("a"))]);
    expect(h.log.commits).toEqual([]);
    expect(h.log.previews).toEqual([]);
    expect(pos(h, "a")).toEqual({ x: 0, y: 0 });
  });

  it("a node and a connection can be selected together with Shift", () => {
    const h = createToolHarness({
      nodes: [cornerNode("a", 0, 0), cornerNode("b", 200, 0)],
      connections: [["c1", "a", "aR", "b", "bL"]],
    });
    h.down({ x: 20, y: 10 });
    h.up({ x: 20, y: 10 });
    // Midpoint of the straight-looking connection between aR (40,10) and bL (200,10).
    h.down({ x: 120, y: 10 }, { modifiers: { shift: true } });
    h.up({ x: 120, y: 10 }, { modifiers: { shift: true } });
    expect(h.selection.keys()).toEqual([
      nodeKey(N("a")),
      connectionKey(h.model.reader.connections()[0]?.id as never),
    ]);
  });

  it("Mod toggles and clicking inside a multi-selection narrows it on release", () => {
    const h = three();
    h.selection.replace([nodeKey(N("a")), nodeKey(N("c"))]);
    // Plain click on an already-selected item keeps the group for a drag...
    h.down({ x: 20, y: 10 });
    expect(h.selection.size).toBe(2);
    // ...and narrows to it when released without a drag.
    h.up({ x: 20, y: 10 });
    expect(h.selection.keys()).toEqual([nodeKey(N("a"))]);
    h.down({ x: 20, y: 10 }, { modifiers: { mod: true } });
    h.up({ x: 20, y: 10 }, { modifiers: { mod: true } });
    expect(h.selection.size).toBe(0);
    h.down({ x: 20, y: 10 }, { modifiers: { mod: true } });
    h.up({ x: 20, y: 10 }, { modifiers: { mod: true } });
    expect(h.selection.keys()).toEqual([nodeKey(N("a"))]);
  });

  it("pressing an unselected node while others are selected replaces the selection", () => {
    const h = three();
    h.selection.replace([nodeKey(N("a")), nodeKey(N("b"))]);
    h.down({ x: 220, y: 10 });
    h.up({ x: 220, y: 10 });
    expect(h.selection.keys()).toEqual([nodeKey(N("c"))]);
  });
});

describe("select/move tool: move", () => {
  it("three nodes dragged 40 units move together in one committed command", () => {
    const h = three();
    h.selection.replace([nodeKey(N("a")), nodeKey(N("b")), nodeKey(N("c"))]);
    const before = h.model.reader.revision();
    h.down({ x: 20, y: 10 });
    for (let i = 1; i <= 200; i++) h.move({ x: 20 + (40 * i) / 200, y: 10 });
    // Moves inside the drag threshold produce no preview; the rest each produce one.
    expect(h.log.previews.length).toBeGreaterThan(150);
    // Previews never reach the model (D6).
    expect(h.model.reader.revision()).toBe(before);
    h.up({ x: 60, y: 10 });
    expect(h.log.commits).toHaveLength(1);
    expect(h.model.reader.revision()).toBe(before + 1);
    expect(pos(h, "a")).toEqual({ x: 40, y: 0 });
    expect(pos(h, "b")).toEqual({ x: 43, y: 100 });
    expect(pos(h, "c")).toEqual({ x: 240, y: 0 });
    // One history entry (the move) restores all three.
    h.model.undo();
    expect(pos(h, "a")).toEqual({ x: 0, y: 0 });
    expect(pos(h, "c")).toEqual({ x: 200, y: 0 });
  });

  it("dragging an unselected node selects and moves just that node", () => {
    const h = three();
    h.selection.replace([nodeKey(N("c"))]);
    h.down({ x: 20, y: 10 });
    h.move({ x: 50, y: 10 });
    h.up({ x: 50, y: 10 });
    expect(h.selection.keys()).toEqual([nodeKey(N("a"))]);
    expect(pos(h, "a")).toEqual({ x: 30, y: 0 });
    expect(pos(h, "c")).toEqual({ x: 200, y: 0 });
  });

  it("grid snapping moves the pressed node onto the grid; Alt suppresses it", () => {
    const h = createToolHarness({
      nodes: [cornerNode("a", 0, 0), cornerNode("b", 3, 100)],
      options: { gridStep: 10 },
    });
    h.selection.replace([nodeKey(N("a")), nodeKey(N("b"))]);
    h.down({ x: 20, y: 10 });
    h.move({ x: 63, y: 10 });
    h.up({ x: 63, y: 10 });
    expect(pos(h, "a")).toEqual({ x: 40, y: 0 });
    // Relative positions preserved: b follows by the same offset.
    expect(pos(h, "b")).toEqual({ x: 43, y: 100 });

    h.down({ x: 60, y: 10 });
    h.move({ x: 66, y: 10 }, { modifiers: { alt: true } });
    h.up({ x: 66, y: 10 }, { modifiers: { alt: true } });
    expect(pos(h, "a")).toEqual({ x: 46, y: 0 });
  });

  it("in off mode a drag follows the pointer exactly even with a grid step (snapping mode)", () => {
    const h = createToolHarness({
      nodes: [cornerNode("a", 0, 0)],
      options: { gridStep: 10, snapMode: "free" },
    });
    h.down({ x: 20, y: 10 });
    h.move({ x: 63, y: 10 });
    h.up({ x: 63, y: 10 });
    expect(pos(h, "a")).toEqual({ x: 43, y: 0 });
  });

  it("snapping the node's corner puts the displayed top-left on the grid", () => {
    // 60 by 40 node whose top-left is (3, 7): its centre is (33, 27).
    const h = createToolHarness({
      nodes: [twoPortNode("a", 33, 27, { w: 60, h: 40 })],
      options: { gridStep: 20 },
    });
    h.down({ x: 33, y: 27 });
    h.move({ x: 133, y: 78 });
    h.up({ x: 133, y: 78 });
    expect(h.model.reader.getNode(N("a"))?.position).toEqual({ x: 130, y: 80 });
  });

  it("snapping the corner of a quarter-turned node uses its displayed box", () => {
    // 60 by 20 node turned once shows 20 wide and 60 high: top-left (40, 20).
    const h = createToolHarness({
      nodes: [twoPortNode("a", 50, 50, { w: 60, h: 20, rotation: 1 })],
      options: { gridStep: 20 },
    });
    h.down({ x: 50, y: 50 });
    h.move({ x: 63, y: 59 });
    h.up({ x: 63, y: 59 });
    expect(h.model.reader.getNode(N("a"))?.position).toEqual({ x: 70, y: 50 });
  });

  it("other selected nodes follow the snapped corner by the same offset", () => {
    const h = createToolHarness({
      nodes: [
        twoPortNode("a", 33, 27, { w: 60, h: 40 }),
        twoPortNode("b", 233, 27, { w: 60, h: 40 }),
      ],
      options: { gridStep: 20 },
    });
    h.selection.replace([nodeKey(N("a")), nodeKey(N("b"))]);
    h.down({ x: 33, y: 27 });
    h.move({ x: 133, y: 78 });
    h.up({ x: 133, y: 78 });
    expect(h.model.reader.getNode(N("a"))?.position).toEqual({ x: 130, y: 80 });
    expect(h.model.reader.getNode(N("b"))?.position).toEqual({ x: 330, y: 80 });
    expect(h.log.commits).toHaveLength(1);
  });

  it("a zero offset after snapping commits nothing", () => {
    const h = createToolHarness({
      nodes: [cornerNode("a", 0, 0)],
      options: { gridStep: 10 },
    });
    h.down({ x: 20, y: 10 });
    h.move({ x: 24, y: 10 });
    h.up({ x: 24, y: 10 });
    expect(h.log.commits).toEqual([]);
    expect(h.log.previews.at(-1)).toBeNull();
  });

  it("cancel or a removed node mid-drag commits nothing", () => {
    const h = three();
    h.down({ x: 20, y: 10 });
    h.move({ x: 80, y: 10 });
    h.model.execute({ kind: "deleteEntities", nodes: [N("c")] });
    expect(h.router.activeTool).toBe("select-move");
    h.model.execute({ kind: "deleteEntities", nodes: [N("a")] });
    expect(h.router.activeTool).toBeUndefined();
    expect(h.cancellations).toEqual([{ reason: "entity-removed", ids: ["a"] }]);
    expect(h.log.previews.at(-1)).toBeNull();
    expect(h.log.commits).toEqual([]);
  });

  it("every node of a multi-node drag is involved; a connection press involves the connection", () => {
    const h = three();
    h.selection.replace([nodeKey(N("a")), nodeKey(N("c"))]);
    h.down({ x: 20, y: 10 });
    h.move({ x: 80, y: 10 });
    h.model.execute({ kind: "deleteEntities", nodes: [N("c")] });
    expect(h.router.activeTool).toBeUndefined();
    expect(h.cancellations).toEqual([{ reason: "entity-removed", ids: ["c"] }]);
    expect(selectMoveTool.involved?.({ kind: "idle" })).toEqual([]);
  });

  it("a mixed selection previews the locked node as not moving and commits only the rest", () => {
    const h = createToolHarness({
      nodes: [
        cornerNode("a", 0, 0),
        cornerNode("b", 100, 0),
        cornerNode("c", 200, 0),
      ],
      modelOptions: {
        capabilityPolicy: {
          decide: (action, node) =>
            action === "move" && node.id === "c" ? false : undefined,
        },
      },
    });
    h.selection.replace([nodeKey(N("a")), nodeKey(N("b")), nodeKey(N("c"))]);
    h.down({ x: 20, y: 10 });
    h.move({ x: 60, y: 10 });
    const preview = h.log.previews.at(-1);
    expect(preview).toMatchObject({
      kind: "move",
      offset: { x: 40, y: 0 },
      moving: ["a", "b"],
      locked: ["c"],
    });
    h.up({ x: 60, y: 10 });
    expect(h.log.commits).toHaveLength(1);
    expect(h.log.commits[0]).toMatchObject({
      kind: "moveNodes",
      moves: [{ node: "a" }, { node: "b" }],
    });
    expect(pos(h, "a")).toEqual({ x: 40, y: 0 });
    expect(pos(h, "c")).toEqual({ x: 200, y: 0 });
  });

  it("a locked-only selection previews no movement and commits nothing", () => {
    const h = createToolHarness({
      nodes: [cornerNode("a", 0, 0)],
      modelOptions: {
        capabilityPolicy: {
          decide: (action) => (action === "move" ? false : undefined),
        },
      },
    });
    h.down({ x: 20, y: 10 });
    h.move({ x: 60, y: 10 });
    expect(h.log.previews.at(-1)).toMatchObject({ moving: [], locked: ["a"] });
    h.up({ x: 60, y: 10 });
    expect(h.log.commits).toEqual([]);
  });

  it("pressing a connection never starts a move", () => {
    const h = createToolHarness({
      nodes: [cornerNode("a", 0, 0), cornerNode("b", 200, 0)],
      connections: [["c1", "a", "aR", "b", "bL"]],
    });
    h.down({ x: 120, y: 10 });
    h.move({ x: 160, y: 60 });
    h.up({ x: 160, y: 60 });
    expect(h.log.commits).toEqual([]);
    expect(h.selection.size).toBe(1);
  });
});

describe("select/move tool: changes to involved entities from a backend-owned document", () => {
  const synced = () =>
    createSnapshotToolHarness({
      nodes: [cornerNode("a", 0, 0), cornerNode("b", 200, 0)],
    });

  it("a push removing the dragged node cancels with entity-removed and submits nothing", () => {
    const h = synced();
    h.down({ x: 20, y: 10 });
    h.move({ x: 80, y: 10 });
    h.push((s) => {
      s.nodes = s.nodes.filter((n) => n.id !== "a");
    });
    expect(h.cancellations).toEqual([{ reason: "entity-removed", ids: ["a"] }]);
    h.up({ x: 80, y: 10 });
    expect(h.backend.calls).toEqual([]);
  });

  it("a push changing the dragged node cancels with external-change", () => {
    const h = synced();
    h.down({ x: 20, y: 10 });
    h.move({ x: 80, y: 10 });
    h.push((s) => {
      recordOf(s.nodes, "a").title = "Renamed";
    });
    expect(h.cancellations).toEqual([
      { reason: "external-change", ids: ["a"] },
    ]);
    h.up({ x: 80, y: 10 });
    expect(h.backend.calls).toEqual([]);
  });

  it("a rollback after the backend rejects an edit of the dragged node cancels with external-change", async () => {
    const h = synced();
    h.down({ x: 20, y: 10 });
    h.move({ x: 20, y: 50 });
    h.up({ x: 20, y: 50 });
    expect(pos(h, "a")).toEqual({ x: 0, y: 40 });
    h.down({ x: 20, y: 50 });
    h.move({ x: 80, y: 50 });
    await h.answer(0, "rejected");
    expect(pos(h, "a")).toEqual({ x: 0, y: 0 });
    expect(h.cancellations).toEqual([
      { reason: "external-change", ids: ["a"] },
    ]);
    h.up({ x: 80, y: 50 });
    expect(h.backend.calls).toHaveLength(1);
  });

  it("an unrelated push does not cancel; the release submits one move", () => {
    const h = synced();
    h.down({ x: 20, y: 10 });
    h.move({ x: 80, y: 10 });
    h.push((s) => {
      recordOf(s.nodes, "b").title = "Renamed";
    });
    expect(h.router.activeTool).toBe("select-move");
    h.up({ x: 80, y: 10 });
    expect(h.cancellations).toEqual([]);
    expect(h.backend.calls).toHaveLength(1);
    expect(pos(h, "a")).toEqual({ x: 60, y: 0 });
  });
});

describe("select/move tool: alignment and port snapping", () => {
  // "a" has its ports at y = 10 and "b" at y = 110 (corner y = 100), 40 by 20 each.
  const levelled = (options: object) =>
    createToolHarness({
      nodes: [
        cornerNode("a", 0, 0),
        cornerNode("b", 3, 100),
        cornerNode("c", 200, 0),
      ],
      options: { alignmentReach: 2, ...options },
    });

  it("a drag in alignment mode levels the dragged port with another node's port", () => {
    const h = levelled({ snapMode: "alignment" });
    h.down({ x: 20, y: 10 });
    h.move({ x: 80, y: 107 });
    const preview = h.log.previews.at(-1);
    expect(preview).toMatchObject({ kind: "move" });
    expect(preview && "guides" in preview ? preview.guides : []).toHaveLength(
      1,
    );
    h.up({ x: 80, y: 107 });
    expect(pos(h, "a")).toEqual({ x: 60, y: 100 });
  });

  it("a group moves by one levelled offset (alignment in group moves)", () => {
    const h = levelled({ snapMode: "alignment" });
    h.selection.replace([nodeKey(N("a")), nodeKey(N("c"))]);
    h.down({ x: 20, y: 10 });
    h.move({ x: 80, y: 107 });
    h.up({ x: 80, y: 107 });
    expect(pos(h, "a")).toEqual({ x: 60, y: 100 });
    expect(pos(h, "c")).toEqual({ x: 260, y: 100 });
    expect(pos(h, "b")).toEqual({ x: 3, y: 100 });
  });

  it("a locked node in the selection does not move and does not take part in the levelling", () => {
    const h = createToolHarness({
      nodes: [
        cornerNode("a", 0, 0),
        cornerNode("b", 3, 100),
        cornerNode("c", 200, -4),
      ],
      options: { alignmentReach: 2, snapMode: "alignment" },
      modelOptions: {
        capabilityPolicy: {
          decide: (action, node) =>
            action === "move" && node.id === "c" ? false : undefined,
        },
      },
    });
    h.selection.replace([nodeKey(N("a")), nodeKey(N("c"))]);
    h.down({ x: 20, y: 10 });
    h.move({ x: 80, y: 107 });
    h.up({ x: 80, y: 107 });
    expect(pos(h, "a")).toEqual({ x: 60, y: 100 });
    expect(pos(h, "c")).toEqual({ x: 200, y: -4 });
    expect(h.log.commits[0]).toMatchObject({ moves: [{ node: "a" }] });
  });

  it("alignment never snaps to the grid and the grid never levels", () => {
    const aligned = levelled({ snapMode: "alignment", gridStep: 20 });
    aligned.down({ x: 20, y: 10 });
    aligned.move({ x: 83, y: 107 });
    aligned.up({ x: 83, y: 107 });
    expect(pos(aligned, "a")).toEqual({ x: 63, y: 100 });
    const grid = levelled({ snapMode: "grid", gridStep: 20 });
    grid.down({ x: 20, y: 10 });
    grid.move({ x: 83, y: 107 });
    grid.up({ x: 83, y: 107 });
    expect(pos(grid, "a")).toEqual({ x: 60, y: 100 });
  });

  it("port snapping alone, with the mode off, puts a moved port on another node's port", () => {
    const h = levelled({ snapMode: "free", portSnapping: {} });
    h.down({ x: 20, y: 10 });
    // aR is at (40, 10); dragging by (-37, 101) puts it 4 units from bL at (3, 110).
    h.move({ x: -17, y: 111 });
    const preview = h.log.previews.at(-1);
    expect(preview && "snaps" in preview ? preview.snaps : []).toEqual([
      { x: 3, y: 110, moving: "aR", target: "bL" },
    ]);
    h.up({ x: -17, y: 111 });
    // aR lands on bL (3, 110): the node's corner is at (-37, 100).
    expect(pos(h, "a")).toEqual({ x: -37, y: 100 });
  });

  it("Alt suppresses alignment and port snapping", () => {
    const h = levelled({ snapMode: "alignment", portSnapping: {} });
    h.down({ x: 20, y: 10 });
    h.move({ x: 80, y: 107 }, { modifiers: { alt: true } });
    h.up({ x: 80, y: 107 }, { modifiers: { alt: true } });
    expect(pos(h, "a")).toEqual({ x: 60, y: 97 });
  });

  it("Escape commits nothing and clears the marks", () => {
    const h = levelled({ snapMode: "alignment" });
    h.down({ x: 20, y: 10 });
    h.move({ x: 80, y: 107 });
    h.key("Escape");
    expect(h.log.commits).toEqual([]);
    expect(h.log.previews.at(-1)).toBeNull();
    expect(pos(h, "a")).toEqual({ x: 0, y: 0 });
  });

  it("200 moves with levelling give one command", () => {
    const h = levelled({ snapMode: "alignment", portSnapping: {} });
    h.down({ x: 20, y: 10 });
    for (let i = 1; i <= 200; i++) h.move({ x: 20 + i * 0.3, y: 10 + i * 0.5 });
    h.up({ x: 80, y: 110 });
    expect(h.log.commits).toHaveLength(1);
  });
});
