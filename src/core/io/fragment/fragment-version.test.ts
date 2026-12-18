/**
 * The clipboard envelope version 2: it carries ports with signatures and connections with
 * two ends, and refuses envelope version 1, old keys and oversized signatures.
 */
import { describe, expect, it } from "vitest";
import { createGraphModel, createNodeTypeRegistry } from "../../index.js";
import { extractFragment } from "./extract.js";
import {
  fragmentToText,
  parseFragmentText,
  parseFragmentValue,
} from "./fragment-text.js";
import { FRAGMENT_VERSION } from "./fragment-types.js";

type Entry = Record<string, unknown>;

const node = (id: string, ports: Entry[]): Entry => ({
  id,
  type: "pipe",
  position: { x: 0, y: 0 },
  size: { width: 40, height: 20 },
  ports,
  payload: null,
});

function envelope(
  ports: Entry[] = [{ id: "p1", type: "k" }],
  connection: Entry = {
    id: "c1",
    ends: [
      { node: "n1", port: "p1" },
      { node: "n2", port: "p2" },
    ],
  },
): Entry {
  return {
    format: "@paceholder/nodeeditor-js/fragment",
    version: 2,
    fragment: {
      format: "@paceholder/nodeeditor-js/graph",
      version: 2,
      nodes: [node("n1", ports), node("n2", [{ id: "p2", type: "k" }])],
      connections: [connection],
    },
    external: [],
  };
}

function errorsOf(value: unknown) {
  const r = parseFragmentValue(value);
  return r.ok ? [] : r.rejection;
}

function nested(depth: number): unknown {
  let value: unknown = "end";
  for (let i = 0; i < depth; i += 1) value = { inner: value };
  return value;
}

describe("the clipboard envelope version 2", () => {
  it("the clipboard envelope has its own version 2", () => {
    expect(FRAGMENT_VERSION).toBe(2);
  });

  it("a fragment with a signed, named and placed port and a connection with two ends reads back unchanged", () => {
    const port = {
      id: "p1",
      type: "k",
      name: "plus",
      signature: { end: "plus" },
      placement: { x: 1, y: 0.5, orientation: 0 },
    };
    const parsed = parseFragmentValue(envelope([port]));
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.rejection));
    expect(parsed.value.fragment.nodes[0]?.ports[0]).toEqual(port);
    expect(parsed.value.fragment.connections[0]?.ends).toEqual([
      { node: "n1", port: "p1" },
      { node: "n2", port: "p2" },
    ]);
    const again = parseFragmentText(fragmentToText(parsed.value));
    expect(again.ok && again.value).toEqual(parsed.value);
  });

  it("an envelope of version 1 is refused as an unsupported version", () => {
    const errors = errorsOf({ ...envelope(), version: 1 });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({
      code: "unsupported-version",
      path: "version",
    });
  });

  it("old port and connection keys in a fragment fail at their paths as unknown fields", () => {
    const errors = errorsOf(
      envelope([{ id: "p1", type: "k", direction: "output" }], {
        id: "c1",
        from: { node: "n1", port: "p1" },
        to: { node: "n2", port: "p2" },
      }),
    );
    const paths = errors.map((e) => e.path);
    expect(paths).toContain("fragment.nodes[0].ports[0].direction");
    expect(paths).toContain("fragment.connections[0].from");
    expect(paths).toContain("fragment.connections[0].to");
    const direction = errors.find((e) => e.path.endsWith(".direction"));
    expect(direction?.message).toMatch(/Unknown field "direction"/);
  });

  it("a signature nested deeper than the limit fails at that signature's path", () => {
    const errors = errorsOf(
      envelope([{ id: "p1", type: "k", signature: nested(80) }]),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]?.code).toBe("limit-exceeded");
    expect(
      errors[0]?.path.startsWith("fragment.nodes[0].ports[0].signature"),
    ).toBe(true);
  });

  it("clipboard text that a signature makes longer than the size limit is refused before parsing", () => {
    const big = envelope([{ id: "p1", type: "k", signature: "x".repeat(500) }]);
    const r = parseFragmentText(JSON.stringify(big), {
      limits: { maxDocumentChars: 400 },
    });
    expect(!r.ok && r.rejection[0]?.code).toBe("limit-exceeded");
  });

  it("a __proto__ key in a signature is plain data and never changes the signature's prototype", () => {
    const text = JSON.stringify(
      envelope([{ id: "p1", type: "k", signature: { x: 1 } }]),
    ).replace('{"x":1}', '{"__proto__":{"polluted":true}}');
    const r = parseFragmentText(text);
    if (!r.ok) throw new Error(JSON.stringify(r.rejection));
    const signature = r.value.fragment.nodes[0]?.ports[0]?.signature;
    expect(Object.getPrototypeOf(signature)).toBe(Object.prototype);
    expect(Object.keys(signature as object)).toEqual(["__proto__"]);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });
});

describe("A signature that is too deep is refused when copying too", () => {
  it("copying a node whose signature is nested deeper than the limit is refused", () => {
    let deep: unknown = "end";
    for (let i = 0; i < 80; i += 1) deep = { inner: deep };
    const registry = createNodeTypeRegistry();
    registry.register({
      type: "pipe",
      label: "Pipe",
      defaultSize: { width: 40, height: 20 },
      ports: () => [{ type: "k", signature: deep as never }],
    });
    const model = createGraphModel({ registry });
    const made = model.createNode("pipe", { x: 0, y: 0 });
    const id = made.status === "accepted" ? made.changed.nodes[0] : undefined;
    const copied = extractFragment(model.reader, { nodes: id ? [id] : [] });
    expect(!copied.ok && copied.rejection.code).toBe("limit-exceeded");
  });
});
