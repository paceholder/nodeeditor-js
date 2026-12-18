import { describe, expect, it } from "vitest";
import { loadDocument } from "./document.js";
import { loadSnapshot } from "./load.js";
import { makeTestModel } from "./test-kit.js";

const node = (id: string) => ({
  id,
  type: "pipe",
  position: { x: 0, y: 0 },
  size: { width: 4, height: 4 },
  ports: [],
  payload: null,
});
const graph = (nodes: unknown[], idCounters?: unknown) => ({
  format: "@paceholder/nodeeditor-js/graph",
  version: 1,
  ...(idCounters === undefined ? {} : { idCounters }),
  nodes,
  connections: [],
});

const created = (model: ReturnType<typeof makeTestModel>): string => {
  const r = model.execute({
    kind: "createNode",
    type: "pipe",
    position: { x: 0, y: 0 },
  });
  if (r.status !== "accepted") throw new Error(`create ${r.status}`);
  return r.changed.nodes[0] ?? "";
};

describe("ID counters never wrap or reset", () => {
  it("after loading an ID at the largest safe integer, creates get fresh IDs", () => {
    const model = makeTestModel();
    const big = `n${Number.MAX_SAFE_INTEGER}`;
    expect(loadSnapshot(model, graph([node(big)])).ok).toBe(true);
    const first = created(model);
    const second = created(model);
    expect(new Set([big, first, second]).size).toBe(3);
  });

  it("an ID counter value that is not a safe integer fails to load", () => {
    const model = makeTestModel();
    const r = loadSnapshot(model, graph([node("n5")], { n: 1e300 }));
    expect(!r.ok && r.rejection.map((e) => e.path)).toEqual(["idCounters.n"]);
  });
});

describe("Keys of the ID counters are checked, not dropped", () => {
  it("a __proto__ key in the snapshot's ID counters is an error at its path", () => {
    const model = makeTestModel();
    const text = `{"format":"@paceholder/nodeeditor-js/document","version":1,"graph":{"format":"@paceholder/nodeeditor-js/graph","version":1,"idCounters":{"__proto__":5},"nodes":[],"connections":[]}}`;
    const r = loadDocument(model, text);
    expect(!r.ok && r.rejection.map((e) => e.path)).toEqual([
      "graph.idCounters.__proto__",
    ]);
  });
});

describe("A snapshot that still has the old idCursor field fails to load", () => {
  it("reports one error at idCursor naming the old field and the new one, and changes nothing", () => {
    const model = makeTestModel();
    const before = model.idCounters();
    const r = loadSnapshot(model, {
      ...graph([node("n5")]),
      idCursor: { n: 5 },
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.rejection).toHaveLength(1);
    expect(r.rejection[0]).toMatchObject({
      code: "invalid-shape",
      path: "idCursor",
    });
    expect(r.rejection[0]?.message).toContain('"idCursor"');
    expect(r.rejection[0]?.message).toContain('"idCounters"');
    expect(model.idCounters()).toEqual(before);
  });
});
