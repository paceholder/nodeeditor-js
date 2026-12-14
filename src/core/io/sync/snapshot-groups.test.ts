import { describe, expect, it } from "vitest";
import { groupId, nodeId } from "../../base/ids/ids.js";
import { backendSnapshot, seededModel, watch } from "./test-kit.js";

const g1 = groupId("G1");

/** The backend's snapshot with A and B in one group. */
const withGroup = (title = "Shared") => ({
  ...backendSnapshot((s) => {
    s.nodes = s.nodes.map((n) => ({ ...n, group: "G1" }));
  }),
  groups: [{ id: "G1", title }],
});

describe("groups in the snapshot: a backend that pushes snapshots", () => {
  it("a synced graph in which two nodes name a new group adds the group, with no local undo entry", () => {
    const { model } = seededModel();
    const seen = watch(model);
    const pushed = model.syncGraph(withGroup());
    expect(pushed.status).toBe("applied");
    expect(model.reader.getGroup(g1)).toEqual({
      id: "G1",
      title: "Shared",
      locked: false,
      pinned: false,
    });
    expect(model.reader.groupMembers(g1).map((n) => n.id)).toEqual(["A", "B"]);
    expect(model.historyState().canUndo).toBe(false);
    expect(seen.changes.at(-1)?.origin).toBe("external");
    expect(seen.changes.at(-1)?.changed.groups).toEqual(["G1"]);
  });

  it("a later push renames the group, and a push without it removes it", () => {
    const { model } = seededModel();
    model.syncGraph(withGroup());
    model.syncGraph(withGroup("Renamed"));
    expect(model.reader.getGroup(g1)?.title).toBe("Renamed");
    model.syncGraph(backendSnapshot());
    expect(model.reader.groups()).toEqual([]);
    expect(model.reader.getNode(nodeId("A"))?.group).toBeUndefined();
  });

  it("a local group edit is shown at once and submitted to the backend as one patch", () => {
    const { model, backend } = seededModel();
    const result = model.groupNodes([nodeId("A"), nodeId("B")], {
      title: "Mine",
    });
    expect(result.status).toBe("pending");
    expect(model.reader.groups().map((g) => g.title)).toEqual(["Mine"]);
    expect(backend.calls).toHaveLength(1);
    expect(
      backend.calls[0]?.patch.ops.map((o) => `${o.op}:${o.entity}`),
    ).toEqual(["add:group", "update:node", "update:node"]);
  });

  it("refuses a synced graph whose node names a missing group and keeps the shown state", () => {
    const { model } = seededModel();
    const broken = { ...withGroup(), groups: [] };
    const pushed = model.syncGraph(broken);
    expect(pushed.status).toBe("refused");
    expect(model.reader.groups()).toEqual([]);
    expect(model.reader.nodes()).toHaveLength(2);
  });
});
