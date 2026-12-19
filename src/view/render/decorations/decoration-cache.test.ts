import { describe, expect, it, vi } from "vitest";
import { connectionId, nodeId, portId } from "../../../core/index.js";
import {
  buildModel,
  twoPortNode,
} from "../../../core/space/scene/scene-fixtures.js";
import { createDecorationCache } from "./decoration-cache.js";
import type { DecorationPolicy } from "./decoration-types.js";

function setup() {
  const model = buildModel(
    [
      twoPortNode("a", 0, 0),
      twoPortNode("b", 200, 0),
      twoPortNode("x", 0, 300),
    ],
    [["c", "a", "aR", "b", "bL"]],
  );
  const node = vi.fn(() => [{ key: "n", anchor: "top-right" as const }]);
  const connection = vi.fn(() => [{ key: "w", anchor: "path" as const }]);
  const policy: DecorationPolicy = { node, connection };
  const cache = createDecorationCache({ reader: model.reader, policy });
  const get = () => {
    const c = model.reader.getConnection(connectionId("c"));
    const a = model.reader.getNode(nodeId("a"));
    if (!c || !a) throw new Error("fixture");
    cache.connection(c);
    cache.node(a);
  };
  return { model, cache, get, node, connection };
}

describe("A decoration policy reads only the first neighbours", () => {
  it("the policy is asked once while nothing changes", () => {
    const s = setup();
    s.get();
    s.get();
    expect(s.node).toHaveBeenCalledTimes(1);
    expect(s.connection).toHaveBeenCalledTimes(1);
  });

  it("moving a node that shares no connection does not ask again", () => {
    const s = setup();
    s.get();
    s.model.moveNodes([{ node: nodeId("x"), position: { x: 50, y: 300 } }]);
    s.get();
    expect(s.node).toHaveBeenCalledTimes(1);
    expect(s.connection).toHaveBeenCalledTimes(1);
  });

  it("changing a port's signature asks again about its node and its connections", () => {
    const s = setup();
    s.get();
    const ports = s.model.reader.portsOf(nodeId("a"));
    s.model.setPorts(
      nodeId("a"),
      ports.map((p) => ({
        id: p.id,
        type: p.type,
        signature: { changed: true },
      })),
      "reject",
    );
    s.get();
    expect(s.node).toHaveBeenCalledTimes(2);
    expect(s.connection).toHaveBeenCalledTimes(2);
  });

  it("each answer is given the entity and its neighbours", () => {
    const s = setup();
    s.get();
    const calls = s.connection.mock.calls as unknown as unknown[][];
    const input = calls[0]?.[0] as {
      ports: { id: string }[];
      nodes: { id: string }[];
      direction: unknown;
    };
    expect(input.ports.map((p) => p.id)).toEqual(["aR", "bL"]);
    expect(input.nodes.map((n) => n.id)).toEqual(["a", "b"]);
    expect(input.direction).toBeUndefined();
  });
});

describe("Decorations from data outside the model", () => {
  it("invalidating a node asks the policy again without any change to the model", () => {
    const s = setup();
    s.get();
    const revision = s.model.revision();
    s.cache.invalidate([nodeId("a")]);
    s.get();
    expect(s.node).toHaveBeenCalledTimes(2);
    expect(s.connection).toHaveBeenCalledTimes(1);
    expect(s.model.revision()).toBe(revision);
  });
});

describe("The connection being drawn takes its direction on an accepting port", () => {
  it("a proposed connection is given the direction the model would give it, and asked once while the pointer stays on one port", () => {
    const model = buildModel([
      twoPortNode("a", 0, 0),
      twoPortNode("b", 200, 0),
    ]);
    const connection = vi.fn(() => [{ key: "w", anchor: "path" as const }]);
    const cache = createDecorationCache({
      reader: model.reader,
      policy: { connection },
      directionOfProposal: (ends) => ({
        way: "one",
        tail: ends[0].port,
        head: ends[1].port,
      }),
    });
    const ends = [
      { node: nodeId("a"), port: portId("aR") },
      { node: nodeId("b"), port: portId("bL") },
    ] as const;
    cache.proposed({ kind: "default", ends });
    cache.proposed({ kind: "default", ends });
    expect(connection).toHaveBeenCalledTimes(1);
    const calls = connection.mock.calls as unknown as unknown[][];
    const input = calls[0]?.[0] as { direction: unknown } | undefined;
    expect(input?.direction).toEqual({
      way: "one",
      tail: portId("aR"),
      head: portId("bL"),
    });
  });
});

describe("A failing decoration policy is contained", () => {
  it("a policy that throws for one node is thrown once, then the node keeps no decorations until it changes", () => {
    const { model } = setup();
    const node = vi.fn((input: { node: { id: string } }) => {
      if (input.node.id === "a") throw new Error("policy bug");
      return [{ key: "n", anchor: "top-right" as const }];
    });
    const cache = createDecorationCache({
      reader: model.reader,
      policy: { node } as DecorationPolicy,
    });
    const a = () => model.reader.getNode(nodeId("a"));
    const b = model.reader.getNode(nodeId("b"));
    if (!a() || !b) throw new Error("fixture");
    expect(() => cache.node(a() as never)).toThrow("policy bug");
    expect(cache.node(a() as never)).toEqual([]);
    expect(cache.node(b)).toHaveLength(1);
    expect(node).toHaveBeenCalledTimes(2);
    model.moveNodes([{ node: nodeId("a"), position: { x: 10, y: 0 } }]);
    expect(() => cache.node(a() as never)).toThrow("policy bug");
    expect(node).toHaveBeenCalledTimes(3);
  });

  it("a direction policy that throws leaves the connection without decorations and is reported once", () => {
    const { model } = setup();
    const connection = vi.fn(() => [{ key: "w", anchor: "path" as const }]);
    const directionOf = vi.fn(() => {
      throw new Error("direction bug");
    });
    const cache = createDecorationCache({
      reader: model.reader,
      policy: { connection },
      directionOf,
    });
    const c = model.reader.getConnection(connectionId("c"));
    if (!c) throw new Error("fixture");
    expect(() => cache.connection(c)).toThrow("direction bug");
    expect(cache.connection(c)).toEqual([]);
    expect(connection).not.toHaveBeenCalled();
  });
});
