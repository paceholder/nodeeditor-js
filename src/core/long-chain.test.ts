/**
 * Very long chains: a graph of 20,000 nodes joined in one line, each node linked to the
 * next. Nothing here may walk the chain recursively or spread a patch-sized array into a
 * call's arguments, either of which overflows the call stack at this size.
 */
import { describe, expect, it } from "vitest";
import { portId } from "./base/ids/ids.js";
import { mkConn, mkNode, mkPort } from "./data/model/test-helpers.js";
import type { PatchOp } from "./data/patch/types.js";
import {
  type ChangeEvent,
  createGeometryScene,
  createGraphModel,
  diffSnapshot,
  exportSnapshot,
  type GraphModel,
  type GroupId,
  loadDocument,
  type NodeId,
  pathBounds,
  saveDocument,
} from "./index.js";

const N = 20_000;
/** Generous: these run in well under a second each; a budget catches quadratic work. */
const BUDGET_MS = 15_000;

/** `n` nodes with two ports each, 100 apart on a line, joined by `n - 1` connections. */
function chainOps(n: number): PatchOp[] {
  const ops: PatchOp[] = [];
  for (let i = 0; i < n; i++) {
    ops.push({
      op: "add",
      entity: "node",
      record: mkNode(`n${i}`, {
        position: { x: i * 100, y: 0 },
        ports: [portId(`a${i}`), portId(`b${i}`)],
      }),
    });
    ops.push({ op: "add", entity: "port", record: mkPort(`a${i}`, `n${i}`) });
    ops.push({ op: "add", entity: "port", record: mkPort(`b${i}`, `n${i}`) });
  }
  for (let i = 0; i + 1 < n; i++)
    ops.push({
      op: "add",
      entity: "connection",
      record: mkConn(`c${i}`, `n${i}`, `b${i}`, `n${i + 1}`, `a${i + 1}`),
    });
  return ops;
}

function chain(): { model: GraphModel; nodes: NodeId[] } {
  const model = createGraphModel();
  const result = model.submit({ ops: chainOps(N) });
  if (result.status !== "accepted") throw new Error("chain refused");
  return { model, nodes: model.reader.nodes().map((n) => n.id) };
}

describe("a 20,000-node chain never overflows the stack", () => {
  it(
    "is added in one patch, and one undo and one redo take it away and back",
    () => {
      const { model } = chain();
      expect(model.reader.nodes()).toHaveLength(N);
      expect(model.reader.connections()).toHaveLength(N - 1);
      expect(model.undo().status).toBe("accepted");
      expect(model.reader.nodes()).toHaveLength(0);
      expect(model.redo().status).toBe("accepted");
      expect(model.reader.connections()).toHaveLength(N - 1);
    },
    BUDGET_MS,
  );

  it(
    "a change event for the whole chain reaches a listener once and names every node",
    () => {
      const model = createGraphModel();
      const events: ChangeEvent[] = [];
      model.on("change", (e) => events.push(e));
      model.submit({ ops: chainOps(N) });
      expect(events).toHaveLength(1);
      expect(events[0]?.changed.nodes).toHaveLength(N);
    },
    BUDGET_MS,
  );

  it(
    "deleting every node removes the connections in the same history entry, and one undo restores all",
    () => {
      const { model, nodes } = chain();
      const deleted = model.deleteEntities({ nodes });
      expect(deleted.status).toBe("accepted");
      expect(model.reader.connections()).toHaveLength(0);
      model.undo();
      expect(model.reader.nodes()).toHaveLength(N);
      expect(model.reader.connections()).toHaveLength(N - 1);
    },
    BUDGET_MS,
  );

  it(
    "moving every node is one command, and the scene's wires follow",
    () => {
      const { model, nodes } = chain();
      const scene = createGeometryScene(model);
      const last = model.reader.connections().at(-1)?.id;
      if (!last) throw new Error("no connection");
      const topOf = () => {
        const path = scene.connection(last)?.path;
        return path ? pathBounds(path).y : Number.NaN;
      };
      const before = topOf();
      const moved = model.moveNodes(
        nodes.map((node, i) => ({ node, position: { x: i * 100, y: 500 } })),
      );
      expect(moved.status).toBe("accepted");
      expect(topOf()).toBeCloseTo(before + 500);
      scene.dispose();
    },
    BUDGET_MS,
  );

  it(
    "one group can hold the whole chain, move as one and be ungrouped",
    () => {
      const { model, nodes } = chain();
      const made = model.groupNodes(nodes);
      expect(made.status).toBe("accepted");
      const group = (made.status === "accepted" &&
        made.changed.groups[0]) as GroupId;
      expect(model.reader.groupMembers(group)).toHaveLength(N);
      const moved = model.moveNodes(
        nodes.map((node, i) => ({ node, position: { x: i * 100, y: 50 } })),
      );
      expect(moved.status).toBe("accepted");
      expect(model.ungroup([group]).status).toBe("accepted");
    },
    BUDGET_MS,
  );

  it(
    "is saved, loaded into a new model and diffed against a shifted copy",
    () => {
      const { model } = chain();
      const saved = saveDocument(model);
      if (!saved.ok) throw new Error("save failed");
      const copy = createGraphModel();
      expect(loadDocument(copy, saved.value).ok).toBe(true);
      expect(copy.reader.connections()).toHaveLength(N - 1);

      const snapshot = exportSnapshot(model);
      const shifted = {
        ...snapshot,
        nodes: snapshot.nodes.map((n) => ({
          ...n,
          position: { x: n.position.x, y: n.position.y + 10 },
        })),
      };
      const diff = diffSnapshot(copy.reader, shifted);
      if (!diff.ok) throw new Error("diff failed");
      expect(diff.value.ops).toHaveLength(N);
      expect(copy.submit(diff.value).status).toBe("accepted");
    },
    BUDGET_MS,
  );
});

