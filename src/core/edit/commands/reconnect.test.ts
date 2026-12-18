import { describe, expect, it } from "vitest";
import { createDefaultConnectionPolicy } from "../policy/default-policy.js";
import { end, make, makeModel } from "./test-kit.js";

const parallelModel = () =>
  makeModel({
    connectionPolicy: createDefaultConnectionPolicy({ parallel: true }),
  });

describe("reconnecting parallel connections", () => {
  it("moves only the chosen connection and keeps both IDs (policy-controlled topology features)", () => {
    const model = parallelModel();
    const s1 = make(model, "shaft");
    const s2 = make(model, "shaft");
    const s3 = make(model, "shaft");
    model.connect(end(s1), end(s2));
    model.connect(end(s1), end(s2));
    const [first, second] = model.reader.connections();
    if (!first || !second) throw new Error("two connections expected");
    expect(model.reconnect(second.id, "second", end(s3)).status).toBe(
      "accepted",
    );
    const after = model.reader.connections();
    expect(after.map((c) => c.id)).toEqual([first.id, second.id]);
    expect(model.reader.getConnection(first.id)).toEqual(first);
    expect(model.reader.getConnection(second.id)?.ends[1]).toEqual(end(s3));
    expect(model.reader.getConnection(second.id)?.ends[0]).toEqual(end(s1));
  });
});

describe("a rejected reconnect", () => {
  it("leaves the connection exactly as it was and adds no history entry (an existing binding survives a failed reconnection)", () => {
    const model = makeModel();
    const a = make(model, "source");
    const b = make(model, "sink");
    const other = make(model, "pipe");
    model.connect(end(a), end(b));
    const before = model.reader.connections()[0];
    if (!before) throw new Error("connection expected");
    const undoBefore = model.historyState().undoLabel;
    // Moving the first end to a hydraulic port would join two different types.
    const bad = model.reconnect(before.id, "first", end(other));
    expect(bad.status).toBe("rejected");
    expect(model.reader.getConnection(before.id)).toEqual(before);
    expect(model.historyState().undoLabel).toBe(undoBefore);
  });
});

describe("a reconnect in history", () => {
  it("is one entry on the same ID, and one undo restores the old endpoint (connection identity is independent of presentation)", () => {
    const model = makeModel();
    const a = make(model, "source");
    const b = make(model, "sink");
    const c = make(model, "sink");
    model.connect(end(a), end(b));
    const original = model.reader.connections()[0];
    if (!original) throw new Error("connection expected");
    expect(model.reconnect(original.id, "second", end(c)).status).toBe(
      "accepted",
    );
    expect(model.reader.getConnection(original.id)?.ends[1]).toEqual(end(c));
    expect(model.undo().status).toBe("accepted");
    expect(model.reader.getConnection(original.id)).toEqual(original);
    // The undo undid the reconnect, not the connect before it.
    expect(model.reader.connections()).toHaveLength(1);
  });
});
