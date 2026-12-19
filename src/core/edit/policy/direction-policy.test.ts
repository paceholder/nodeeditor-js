import { describe, expect, it, vi } from "vitest";
import type { PortId } from "../../base/ids/ids.js";
import type { PortRecord } from "../../data/model/records.js";
import { createNodeTypeRegistry } from "../../data/node-types/registry.js";
import { createGraphModel } from "../../graph-model.js";
import {
  type ConnectionDirectionPolicy,
  createDirectionReader,
} from "./direction-policy.js";

/** Two nodes, each with one port whose signature names its role; no connection yet. */
function setup(policy?: ConnectionDirectionPolicy) {
  const registry = createNodeTypeRegistry();
  for (const role of ["source", "target"]) {
    registry.register({
      type: role,
      label: role,
      defaultSize: { width: 80, height: 40 },
      ports: () => [{ type: "x", signature: { role } }],
    });
  }
  const model = createGraphModel({
    registry,
    ...(policy ? { connectionDirection: policy } : {}),
  });
  const port = (type: string, x: number): PortRecord => {
    model.createNode(type, { x, y: 0 });
    const node = model.reader.nodes().at(-1);
    const p = node && model.reader.portsOf(node.id)[0];
    if (!p) throw new Error("fixture");
    return p;
  };
  return { model, pa: port("source", 0), pb: port("target", 200) };
}

/** The end whose port says "source" is the tail; read from the signatures, as an app would. */
const bySignature: ConnectionDirectionPolicy = ({ ports: [a, b] }) => {
  const role = (s: unknown) => (s as { role?: string } | undefined)?.role;
  if (role(a.signature) === "source")
    return { way: "one", tail: a.id, head: b.id };
  if (role(b.signature) === "source")
    return { way: "one", tail: b.id, head: a.id };
  return undefined;
};

function connected(policy?: ConnectionDirectionPolicy, reversed = false) {
  const s = setup(policy);
  const [first, second] = reversed ? [s.pb, s.pa] : [s.pa, s.pb];
  const r = s.model.connect(
    { node: first.node, port: first.id },
    { node: second.node, port: second.id },
  );
  const id = s.model.reader.connections()[0]?.id;
  if (r.status !== "accepted" || !id) throw new Error("connect failed");
  return { ...s, id };
}

describe("Connection direction policy", () => {
  it("without a policy every connection has no direction", () => {
    const { model, id } = connected();
    expect(model.directionOf(id)).toBeUndefined();
  });

  it("one way names tail and head by port, whichever end was drawn first", () => {
    for (const reversed of [false, true]) {
      const { model, id, pa, pb } = connected(bySignature, reversed);
      expect(model.directionOf(id)).toEqual({
        way: "one",
        tail: pa.id,
        head: pb.id,
      });
    }
  });

  it("both ways and none are answers too", () => {
    const both = connected(() => ({ way: "both" }));
    expect(both.model.directionOf(both.id)).toEqual({ way: "both" });
    const none = connected(() => undefined);
    expect(none.model.directionOf(none.id)).toBeUndefined();
  });

  it("is worked out again only when the connection, a port or a node changes", () => {
    const policy = vi.fn(bySignature);
    const { model, id, pa } = connected(policy);
    model.createNode("source", { x: 0, y: 500 });
    const other = model.reader.nodes().at(-1);
    model.directionOf(id);
    model.directionOf(id);
    expect(policy).toHaveBeenCalledTimes(1);
    if (other)
      model.moveNodes([{ node: other.id, position: { x: 10, y: 500 } }]);
    model.directionOf(id);
    expect(policy).toHaveBeenCalledTimes(1);
    model.moveNodes([{ node: pa.node, position: { x: 10, y: 0 } }]);
    model.directionOf(id);
    expect(policy).toHaveBeenCalledTimes(2);
  });

  it("follows a signature change, and undo brings the earlier direction back", () => {
    const { model, id, pa, pb } = connected(bySignature);
    model.setPorts(
      pa.node,
      [{ id: pa.id, type: "x", signature: { role: "target" } }],
      "reject",
    );
    model.setPorts(
      pb.node,
      [{ id: pb.id, type: "x", signature: { role: "source" } }],
      "reject",
    );
    expect(model.directionOf(id)).toEqual({
      way: "one",
      tail: pb.id,
      head: pa.id,
    });
    model.undo();
    model.undo();
    expect(model.directionOf(id)).toEqual({
      way: "one",
      tail: pa.id,
      head: pb.id,
    });
  });

  it("is never stored: a saved document holds no direction", async () => {
    const { model } = connected(bySignature);
    const { exportSnapshot } = await import("../../io/snapshot/export.js");
    expect(JSON.stringify(exportSnapshot(model))).not.toMatch(
      /tail|head|direction/,
    );
  });

  it("a connection that does not exist yet gets the direction it would have", () => {
    const { model, pa, pb } = setup(bySignature);
    const ends = [
      { node: pb.node, port: pb.id },
      { node: pa.node, port: pa.id },
    ] as const;
    expect(model.directionOfProposal(ends, "default")).toEqual({
      way: "one",
      tail: pa.id,
      head: pb.id,
    });
  });

  it("a policy naming a port that is not an end is a programming error", () => {
    const { model, id } = connected(() => ({
      way: "one",
      tail: "nope" as PortId,
      head: "nada" as PortId,
    }));
    expect(() => model.directionOf(id)).toThrow(/two ports/);
  });

  it("the reader alone works over any graph reader", () => {
    const { model, id, pa, pb } = connected();
    const reader = createDirectionReader(model.reader, bySignature);
    expect(reader.of(id)).toEqual({ way: "one", tail: pa.id, head: pb.id });
  });
});
