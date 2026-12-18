/**
 * Format version 2: port entries with a type, a name, a signature, a limit and a
 * placement; connection entries with two ends; errors that name what replaced an old key;
 * version 1 refused unless app code registers a migration.
 */
import { describe, expect, it } from "vitest";
import { createGraphModel, createNodeTypeRegistry } from "../../index.js";
import { loadDocument, saveDocument } from "./document.js";
import { exportSnapshot } from "./export.js";
import { loadSnapshot } from "./load.js";
import { loadedModel, makeTestModel, sampleSnapshot } from "./test-kit.js";

type Entry = Record<string, unknown>;

/** The sample snapshot with its first port replaced by `port`. */
function withPort(port: Entry): Entry {
  const s = sampleSnapshot();
  const nodes = s.nodes as { ports: Entry[] }[];
  const first = nodes[0];
  if (first) first.ports[0] = port;
  return s;
}

/** The sample snapshot with its connection replaced by `connection`. */
function withConnection(connection: Entry): Entry {
  return { ...sampleSnapshot(), connections: [connection] };
}

function errorsOf(input: Entry) {
  const model = loadedModel();
  const before = JSON.stringify(exportSnapshot(model));
  const r = loadSnapshot(model, input);
  expect(JSON.stringify(exportSnapshot(model))).toBe(before);
  return r.ok ? [] : r.rejection;
}

/** A value nested `depth` objects deep. */
function nested(depth: number): unknown {
  let value: unknown = "end";
  for (let i = 0; i < depth; i += 1) value = { inner: value };
  return value;
}

const documentText = (graph: Entry) =>
  JSON.stringify({
    format: "@paceholder/nodeeditor-js/document",
    version: 2,
    graph,
  });

describe("Ports and connection ends in format version 2", () => {
  it("a port with a signature, a name, a limit and a placement loads and saves back unchanged", () => {
    const port = {
      id: "p1",
      type: "hydraulic",
      limit: 1,
      label: "Plus",
      name: "plus",
      signature: { end: "plus" },
      placement: { x: 1, y: 0.5, orientation: 0 },
    };
    const model = loadedModel(withPort(port));
    const saved = exportSnapshot(model);
    expect(saved.version).toBe(2);
    expect(saved.nodes[0]?.ports[0]).toEqual(port);
    const again = loadedModel(JSON.parse(JSON.stringify(saved)));
    expect(exportSnapshot(again)).toEqual(saved);
  });

  it("a connection entry holds its two ends in the order drawn and nothing else", () => {
    const saved = exportSnapshot(loadedModel());
    expect(saved.connections[0]).toEqual({
      id: "c1",
      ends: [
        { node: "n1", port: "p2" },
        { node: "n2", port: "p3" },
      ],
    });
  });

  it("an old direction key fails at that port's direction path, says what replaced it, and leaves the model unchanged", () => {
    const errors = errorsOf(
      withPort({ id: "p1", type: "hydraulic", direction: "input" }),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({
      code: "invalid-shape",
      path: "nodes[0].ports[0].direction",
    });
    expect(errors[0]?.message).toMatch(/signature/);
  });

  it("an old typeKey key fails at its path and says it is now type", () => {
    const errors = errorsOf(withPort({ id: "p1", typeKey: "hydraulic" }));
    const old = errors.find((e) => e.path === "nodes[0].ports[0].typeKey");
    expect(old?.message).toMatch(/"typeKey" is now "type"/);
  });

  it("old from and to keys on a connection fail at their paths and say they are now ends", () => {
    const errors = errorsOf(
      withConnection({
        id: "c1",
        from: { node: "n1", port: "p2" },
        to: { node: "n2", port: "p3" },
      }),
    );
    const old = errors.filter((e) => /\.(from|to)$/.test(e.path));
    expect(old.map((e) => e.path)).toEqual([
      "connections[0].from",
      "connections[0].to",
    ]);
    for (const e of old) expect(e.message).toMatch(/now "ends"/);
  });

  it("any other unknown key on a port still fails as an unknown field", () => {
    const errors = errorsOf(withPort({ id: "p1", type: "k", colour: "red" }));
    expect(errors[0]).toMatchObject({
      path: "nodes[0].ports[0].colour",
      message: 'Unknown field "colour"',
    });
  });
});

describe("Signatures and old documents are checked on load", () => {
  const deep = () => withPort({ id: "p1", type: "k", signature: nested(80) });

  it("a signature nested deeper than the limit fails at that signature's path in a snapshot", () => {
    const errors = errorsOf(deep());
    expect(errors).toHaveLength(1);
    expect(errors[0]?.code).toBe("limit-exceeded");
    expect(errors[0]?.path.startsWith("nodes[0].ports[0].signature")).toBe(
      true,
    );
  });

  it("a signature nested deeper than the limit fails at its path in a document", () => {
    const r = loadDocument(makeTestModel(), documentText(deep()));
    expect(!r.ok && r.rejection[0]?.code).toBe("limit-exceeded");
    expect(
      !r.ok &&
        r.rejection[0]?.path.startsWith("graph.nodes[0].ports[0].signature"),
    ).toBe(true);
  });

  it("a document whose signature makes it longer than the size limit is refused before parsing", () => {
    const big = withPort({ id: "p1", type: "k", signature: "x".repeat(500) });
    const r = loadDocument(makeTestModel(), documentText(big), {
      limits: { maxDocumentChars: 400 },
    });
    expect(!r.ok && r.rejection[0]?.code).toBe("limit-exceeded");
  });

  it("a __proto__ key in a signature is plain data and never changes the loaded signature's prototype", () => {
    const text = documentText(
      withPort({
        id: "p1",
        type: "k",
        signature: JSON.parse('{"__proto__":{"polluted":true}}'),
      }),
    );
    const model = makeTestModel();
    expect(loadDocument(model, text).ok).toBe(true);
    const signature = exportSnapshot(model).nodes[0]?.ports[0]?.signature;
    expect(Object.getPrototypeOf(signature)).toBe(Object.prototype);
    expect(Object.keys(signature as object)).toEqual(["__proto__"]);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });

  it("a version 1 snapshot is refused by loadSnapshot as an unsupported version that points to a migration", () => {
    const errors = errorsOf({ ...sampleSnapshot(), version: 1 });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({
      code: "unsupported-version",
      path: "version",
    });
    expect(errors[0]?.message).toMatch(/reads version 2.*migration/);
  });
});

describe("A signature that is too deep is refused when saving too", () => {
  it("saving a model whose signature is nested deeper than the limit fails at that signature's path", () => {
    const registry = createNodeTypeRegistry();
    registry.register({
      type: "pipe",
      label: "Pipe",
      defaultSize: { width: 40, height: 20 },
      ports: () => [{ type: "k", signature: nested(80) as never }],
    });
    const model = createGraphModel({ registry });
    model.createNode("pipe", { x: 0, y: 0 });
    const saved = saveDocument(model);
    expect(!saved.ok && saved.rejection[0]?.code).toBe("limit-exceeded");
    expect(
      !saved.ok &&
        saved.rejection[0]?.path.startsWith(
          "graph.nodes[0].ports[0].signature",
        ),
    ).toBe(true);
  });
});
