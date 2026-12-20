import { describe, expect, it } from "vitest";
import {
  connectionId,
  createNodeTypeRegistry,
  nodeId,
  portId,
} from "../../../core/index.js";
import {
  cornerNode,
  cornerOf,
  createToolHarness,
} from "../../test-support/tool-harness.js";
import { connectionKey, nodeKey } from "../selection/selection-model.js";

const fixture = () =>
  createToolHarness({
    nodes: [cornerNode("a", 0, 0), cornerNode("b", 200, 0)],
  });

describe("lost pointer release", () => {
  it("a move of the dragging mouse with no button held cancels the drag and submits nothing", () => {
    const h = fixture();
    h.down({ x: 20, y: 10 }, { pointerType: "mouse", buttons: 1 });
    h.move({ x: 60, y: 10 }, { pointerType: "mouse", buttons: 1 });
    expect(h.router.activeTool).toBe("select-move");
    // The mouse-up was lost (a native menu swallowed it): the button is no longer held.
    const result = h.move(
      { x: 90, y: 10 },
      { pointerType: "mouse", buttons: 0 },
    );
    expect(result.handled).toBe(true);
    expect(h.router.activeTool).toBeUndefined();
    expect(h.log.previews.at(-1)).toBeNull();
    // The next click does not commit the old drag.
    h.down({ x: 220, y: 10 }, { pointerType: "mouse", buttons: 1 });
    h.up({ x: 220, y: 10 }, { pointerType: "mouse", buttons: 0 });
    expect(h.log.commits).toEqual([]);
    expect(cornerOf(h, "a")).toEqual({ x: 0, y: 0 });
  });

  it("an undragged press is cancelled the same way", () => {
    const h = fixture();
    h.down({ x: 20, y: 10 }, { pointerType: "mouse", buttons: 1 });
    h.move({ x: 21, y: 10 }, { pointerType: "mouse", buttons: 0 });
    expect(h.router.activeTool).toBeUndefined();
    expect(h.log.commits).toEqual([]);
  });

  it("a middle-button pan ends when the middle button is no longer held", () => {
    const h = fixture();
    h.down({ x: 100, y: 100 }, { pointerType: "mouse", button: 1, buttons: 4 });
    expect(h.router.activeTool).toBeDefined();
    // Another button held is not the gesture's button.
    h.move({ x: 120, y: 100 }, { pointerType: "mouse", buttons: 1 });
    expect(h.router.activeTool).toBeUndefined();
  });

  it("moves that still hold the button, or carry no button state, keep the gesture", () => {
    const h = fixture();
    h.down({ x: 20, y: 10 }, { pointerType: "mouse", buttons: 1 });
    h.move({ x: 60, y: 10 }, { pointerType: "mouse", buttons: 3 });
    h.move({ x: 70, y: 10 });
    expect(h.router.activeTool).toBe("select-move");
    h.up({ x: 70, y: 10 }, { pointerType: "mouse", buttons: 0 });
    expect(h.log.commits).toHaveLength(1);
  });
});

describe("gestures yield to any change of their entities", () => {
  it("an undo that moves the dragged node cancels the drag and the undo's position stays", () => {
    const h = fixture();
    h.down({ x: 20, y: 10 });
    h.move({ x: 60, y: 10 });
    h.up({ x: 60, y: 10 });
    expect(cornerOf(h, "a")).toEqual({ x: 40, y: 0 });
    // A new drag of a, and an undo (a toolbar button, an app call) while it runs.
    h.down({ x: 60, y: 10 });
    h.move({ x: 120, y: 10 });
    h.model.undo();
    expect(h.router.activeTool).toBeUndefined();
    expect(h.cancellations).toEqual([{ reason: "entity-changed", ids: ["a"] }]);
    h.up({ x: 120, y: 10 });
    expect(h.log.commits).toHaveLength(1);
    expect(cornerOf(h, "a")).toEqual({ x: 0, y: 0 });
  });

  it("a local app edit of the resized node cancels the resize and keeps the app's size", () => {
    const registry = createNodeTypeRegistry();
    registry.register({
      type: "t",
      label: "T",
      defaultSize: { width: 40, height: 20 },
      capabilities: { resize: true },
    });
    const h = createToolHarness({
      nodes: [cornerNode("a", 0, 0)],
      modelOptions: { registry },
    });
    h.selection.replace([nodeKey(nodeId("a"))]);
    h.down({ x: 38, y: 18 });
    h.move({ x: 60, y: 30 });
    expect(h.router.activeTool).toBe("resize");
    const edit = h.model.execute({
      kind: "resizeNode",
      node: nodeId("a"),
      size: { width: 80, height: 50 },
    });
    expect(edit.status).toBe("accepted");
    expect(h.router.activeTool).toBeUndefined();
    expect(h.cancellations).toEqual([{ reason: "entity-changed", ids: ["a"] }]);
    h.up({ x: 60, y: 30 });
    expect(h.model.reader.getNode(nodeId("a"))?.size).toEqual({
      width: 80,
      height: 50,
    });
  });

  it("a change of another node leaves the drag running", () => {
    const h = fixture();
    h.down({ x: 20, y: 10 });
    h.move({ x: 60, y: 10 });
    h.change({ removed: [], changed: ["b"], origin: "undo" });
    expect(h.router.activeTool).toBe("select-move");
    h.up({ x: 60, y: 10 });
    expect(h.log.commits).toHaveLength(1);
  });
});

describe("a drag that holds ports together yields to changes of what it will connect", () => {
  const holding = (confirmed: boolean) => {
    const h = createToolHarness({
      nodes: [cornerNode("a", 0, 0), cornerNode("b", 200, 0)],
      options: { snapMode: "free", portSnapping: {}, holdToConnect: {} },
    });
    h.down({ x: 20, y: 10 }, { time: 0 });
    h.move({ x: 176, y: 10 }, { time: 10 });
    if (confirmed) h.send({ type: "tick", time: 600 });
    expect(h.router.needsTicks()).toBe(!confirmed);
    return h;
  };

  it("a local edit of the target node during the hold does not cancel the drag", () => {
    const h = holding(false);
    h.model.moveNodes([{ node: nodeId("b"), position: { x: 222, y: 12 } }]);
    expect(h.cancellations).toEqual([]);
    expect(h.router.activeTool).toBe("select-move");
  });

  it("removing the target node once confirmed cancels with entity-removed", () => {
    const h = holding(true);
    h.model.deleteEntities({ nodes: [nodeId("b")] });
    expect(h.cancellations.map((c) => c.reason)).toEqual(["entity-removed"]);
    h.up({ x: 176, y: 10 });
    expect(h.log.commits).toEqual([]);
  });

  it("moving the target node once confirmed cancels with entity-changed", () => {
    const h = holding(true);
    h.model.moveNodes([{ node: nodeId("b"), position: { x: 300, y: 10 } }]);
    expect(h.cancellations).toEqual([{ reason: "entity-changed", ids: ["b"] }]);
  });

  it("the gesture's own commit does not report a cancellation", () => {
    const h = holding(true);
    h.up({ x: 176, y: 10 });
    expect(h.log.commits.map((c) => c.kind)).toEqual(["moveAndConnect"]);
    expect(h.cancellations).toEqual([]);
  });
});

describe("a reconnect yields to changes of its entities (gestures yield to any change of their entities)", () => {
  const W = connectionId("w");
  const reconnecting = () => {
    const h = createToolHarness({
      nodes: [
        cornerNode("a", 0, 0),
        cornerNode("b", 200, 0),
        cornerNode("c", 200, 90),
        cornerNode("d", 400, 0),
      ],
      connections: [["w", "a", "aR", "b", "bL"]],
      options: { reconnect: {} },
    });
    h.selection.replace([connectionKey(W)]);
    h.down({ x: 160, y: 10 });
    h.move({ x: 205, y: 20 });
    h.move({ x: 200, y: 100 });
    expect(h.router.activeTool).toBe("reconnect");
    return h;
  };

  it("a local edit of the dragged connection cancels with entity-changed and commits nothing on release", () => {
    const h = reconnecting();
    h.model.reconnect(W, "second", { node: nodeId("d"), port: portId("dL") });
    expect(h.cancellations.map((c) => c.reason)).toEqual(["entity-changed"]);
    h.up({ x: 200, y: 100 });
    expect(h.log.commits).toEqual([]);
  });

  it("an undo that changes the dragged connection cancels with entity-changed", () => {
    const h = createToolHarness({
      nodes: [
        cornerNode("a", 0, 0),
        cornerNode("b", 200, 0),
        cornerNode("c", 200, 90),
        cornerNode("d", 400, 0),
      ],
      connections: [["w", "a", "aR", "b", "bL"]],
      options: { reconnect: {} },
    });
    h.model.reconnect(W, "second", { node: nodeId("d"), port: portId("dL") });
    h.selection.replace([connectionKey(W)]);
    h.down({ x: 360, y: 10 });
    h.move({ x: 405, y: 20 });
    h.move({ x: 300, y: 100 });
    h.model.undo();
    expect(h.cancellations.map((c) => c.reason)).toEqual(["entity-changed"]);
    h.up({ x: 300, y: 100 });
    expect(h.log.commits).toEqual([]);
  });

  it("an external change of the dragged connection cancels with external-change", () => {
    const h = reconnecting();
    h.change({ origin: "external", removed: [], changed: [W] });
    expect(h.cancellations.map((c) => c.reason)).toEqual(["external-change"]);
    expect(h.router.activeTool).toBeUndefined();
  });

  it("a change of an unrelated node or of the hovered target port does not cancel", () => {
    const h = reconnecting();
    h.model.moveNodes([{ node: nodeId("d"), position: { x: 450, y: 20 } }]);
    h.model.moveNodes([{ node: nodeId("c"), position: { x: 205, y: 95 } }]);
    expect(h.cancellations).toEqual([]);
    expect(h.router.activeTool).toBe("reconnect");
  });

  it("the gesture's own commit does not report a cancellation", () => {
    const h = reconnecting();
    h.up({ x: 200, y: 100 });
    expect(h.log.commits).toHaveLength(1);
    expect(h.cancellations).toEqual([]);
  });
});
