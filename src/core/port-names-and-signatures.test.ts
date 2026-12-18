import { describe, expect, it } from "vitest";
import { delegatingModel } from "./edit/commands/test-kit.js";
import {
  type ConnectionPolicy,
  createDefaultConnectionPolicy,
  createGraphModel,
  createNodeTypeRegistry,
  exportSnapshot,
  extractFragment,
  findPort,
  type GraphModel,
  loadDocument,
  loadSnapshot,
  type NodeId,
  type PortRecord,
  type PortSpec,
  saveDocument,
} from "./index.js";
import { fragmentOf } from "./io/fragment/test-kit.js";

const plus: PortSpec = {
  direction: "undirected",
  type: "electrical",
  name: "plus",
  signature: { end: "plus", domain: "electrical" },
};
const minus: PortSpec = {
  direction: "undirected",
  type: "electrical",
  name: "minus",
  signature: { end: "minus", domain: "electrical" },
};

/** A policy that refuses any port whose signature is the word `blocked`. */
function blockingPolicy(): ConnectionPolicy {
  const base = createDefaultConnectionPolicy();
  return {
    evaluate(proposal, graph) {
      for (const end of proposal.ends) {
        if (graph.getPort(end.port)?.signature === "blocked") {
          return {
            kind: "reject",
            rejection: {
              code: "type-mismatch",
              message: "blocked",
              entities: [end.port],
            },
          };
        }
      }
      return base.evaluate(proposal, graph);
    },
  };
}

function setup(
  ports: readonly PortSpec[] = [plus, minus],
  policy?: ConnectionPolicy,
) {
  const registry = createNodeTypeRegistry();
  registry.register({
    type: "resistor",
    label: "Resistor",
    defaultSize: { width: 40, height: 20 },
    ports: () => ports,
  });
  const model = createGraphModel({
    registry,
    ...(policy ? { connectionPolicy: policy } : {}),
  });
  return { model, registry };
}

function create(model: GraphModel, x = 0): NodeId {
  const result = model.createNode("resistor", { x, y: 0 });
  if (result.status !== "accepted" || !result.nodeId)
    throw new Error("create failed");
  return result.nodeId;
}

const edit = (p: PortRecord): PortSpec & { id: PortRecord["id"] } => ({
  id: p.id,
  direction: p.direction,
  type: p.type,
  ...(p.name === undefined ? {} : { name: p.name }),
  ...(p.signature === undefined ? {} : { signature: p.signature }),
});

describe("a port can be found by its name", () => {
  it("find a pin by name: the lookup returns the port with that name", () => {
    const { model } = setup();
    const node = create(model);
    const found = findPort(model.reader, node, "minus");
    expect(found?.name).toBe("minus");
    expect(found?.id).toBe(model.reader.getNode(node)?.ports[1]);
  });

  it("no such name: the lookup returns nothing", () => {
    const { model } = setup();
    const node = create(model);
    expect(findPort(model.reader, node, "ground")).toBeUndefined();
    expect(findPort(model.reader, "nope" as NodeId, "plus")).toBeUndefined();
  });

  it("a name change keeps the port's ID", () => {
    const { model } = setup();
    const node = create(model);
    const [a, b] = model.reader.portsOf(node);
    if (!a || !b) throw new Error("setup");
    const result = model.setPorts(
      node,
      [{ ...edit(a), name: "positive" }, edit(b)],
      "reject",
    );
    expect(result.status).toBe("accepted");
    expect(findPort(model.reader, node, "positive")?.id).toBe(a.id);
  });
});

describe("setPorts takes the whole port", () => {
  it("an omitted limit, name or signature is reset, not kept", () => {
    const { model } = setup([{ ...plus, limit: 3 }, minus]);
    const node = create(model);
    const [a, b] = model.reader.portsOf(node);
    if (!a || !b) throw new Error("setup");
    const result = model.setPorts(
      node,
      [{ id: a.id, direction: "undirected", type: "electrical" }, edit(b)],
      "reject",
    );
    expect(result.status).toBe("accepted");
    const port = model.reader.getPort(a.id);
    expect(port?.limit).toBe("unlimited");
    expect(port).not.toHaveProperty("name");
    expect(port).not.toHaveProperty("signature");
  });
});

describe("two ports of one node cannot share a name", () => {
  it("a node type that creates two ports with one name is rejected and nothing is created", () => {
    const { model } = setup([plus, { ...minus, name: "plus" }]);
    const result = model.createNode("resistor", { x: 0, y: 0 });
    expect(result.status).toBe("rejected");
    if (result.status !== "rejected") return;
    expect(result.rejection.code).toBe("duplicate-id");
    expect(result.rejection.message).toContain('"plus"');
    expect(model.reader.nodes()).toEqual([]);
  });

  it("an edit that gives two ports the same name is rejected and the node is unchanged", () => {
    const { model } = setup();
    const node = create(model);
    const before = model.reader.portsOf(node);
    const [a, b] = before;
    if (!a || !b) throw new Error("setup");
    const result = model.setPorts(
      node,
      [edit(a), { ...edit(b), name: "plus" }],
      "remove",
    );
    expect(result.status).toBe("rejected");
    if (result.status !== "rejected") return;
    expect(result.rejection.code).toBe("duplicate-id");
    expect(result.rejection.message).toContain(a.id);
    expect(result.rejection.message).toContain(b.id);
    expect(model.reader.portsOf(node)).toEqual(before);
  });

  it("a second port added with a taken name is rejected", () => {
    const { model } = setup();
    const node = create(model);
    const ports = model.reader.portsOf(node).map(edit);
    const result = model.setPorts(node, [...ports, plus], "remove");
    expect(result.status).toBe("rejected");
    expect(model.reader.portsOf(node)).toHaveLength(2);
  });

  it("a raw patch that renames a port to a taken name is rejected", () => {
    const { model } = setup();
    const node = create(model);
    const b = model.reader.portsOf(node)[1];
    if (!b) throw new Error("setup");
    const result = model.submit({
      ops: [
        {
          op: "update",
          entity: "port",
          id: b.id,
          fields: { name: { old: "minus", new: "plus" } },
        },
      ],
    });
    expect(result.status).toBe("rejected");
    if (result.status !== "rejected") return;
    expect(result.rejection.code).toBe("duplicate-id");
  });

  it("an empty name is rejected", () => {
    const { model } = setup([{ ...plus, name: "" }]);
    expect(model.createNode("resistor", { x: 0, y: 0 }).status).toBe(
      "rejected",
    );
  });

  it("a loaded node with two ports of one name fails at that node's ports", () => {
    const { model } = setup();
    create(model);
    const snapshot = exportSnapshot(model);
    const node = snapshot.nodes[0];
    if (!node) throw new Error("setup");
    const broken = {
      ...snapshot,
      nodes: [
        {
          ...node,
          ports: node.ports.map((p) => ({ ...p, name: "plus" })),
        },
      ],
    };
    const target = setup().model;
    const result = loadSnapshot(target, broken);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.rejection[0]).toMatchObject({
      code: "duplicate-id",
      path: "nodes[0].ports",
    });
    expect(target.reader.nodes()).toEqual([]);
  });
});

describe("a port's signature is kept as given", () => {
  it("signature kept through save and load: the loaded port has an equal signature", () => {
    const { model } = setup();
    const node = create(model);
    const saved = saveDocument(model);
    if (!saved.ok) throw new Error("save failed");
    const target = setup().model;
    expect(loadDocument(target, saved.value).ok).toBe(true);
    expect(findPort(target.reader, node, "plus")?.signature).toEqual({
      end: "plus",
      domain: "electrical",
    });
    expect(target.reader.ports()).toEqual(model.reader.ports());
  });

  it("port without a signature: the port reports no signature", () => {
    const { model } = setup([{ direction: "undirected", type: "mechanical" }]);
    const node = create(model);
    const [port] = model.reader.portsOf(node);
    expect(port && "signature" in port).toBe(false);
    expect(exportSnapshot(model).nodes[0]?.ports[0]).not.toHaveProperty(
      "signature",
    );
  });

  it("copy and paste keep the signature and the name", () => {
    const { model } = setup();
    const node = create(model);
    const copied = extractFragment(model.reader, { nodes: [node] });
    if (!copied.ok) throw new Error("copy failed");
    const result = model.execute({
      kind: "paste",
      fragment: copied.value.fragment,
      placement: { kind: "offset", by: { x: 50, y: 0 } },
    });
    expect(result.status).toBe("accepted");
    const pasted = model.reader.nodes()[1];
    if (!pasted) throw new Error("no paste");
    expect(findPort(model.reader, pasted.id, "minus")?.signature).toEqual(
      minus.signature,
    );
  });

  it("undo restores the old signature", () => {
    const { model } = setup();
    const node = create(model);
    const [a, b] = model.reader.portsOf(node);
    if (!a || !b) throw new Error("setup");
    model.setPorts(
      node,
      [{ ...edit(a), signature: ["any", 1, true] }, edit(b)],
      "reject",
    );
    expect(model.reader.getPort(a.id)?.signature).toEqual(["any", 1, true]);
    model.undo();
    expect(model.reader.getPort(a.id)?.signature).toEqual(plus.signature);
  });

  it("two signatures are equal when their JSON is equal, whatever the key order", () => {
    const { model } = setup();
    const node = create(model);
    const [a, b] = model.reader.portsOf(node);
    if (!a || !b) throw new Error("setup");
    const plan = model.plan({
      kind: "setPorts",
      node,
      ports: [
        { ...edit(a), signature: { domain: "electrical", end: "plus" } },
        edit(b),
      ],
      affected: "reject",
    });
    expect(plan.kind).toBe("ready");
    if (plan.kind !== "ready") return;
    expect(plan.effects.updated.ports).toEqual([]);
  });

  it("a delegated paste hands the port's name, signature and limit to the backend", () => {
    const { model, intents, pair, seed } = delegatingModel();
    const [p0, p1] = pair.a.ports;
    if (!p0 || !p1) throw new Error("setup");
    seed.setPorts(
      pair.a.node,
      [
        {
          id: p0,
          direction: "undirected",
          type: "hydraulic",
          name: "a",
          signature: { end: "plus" },
          limit: 2,
        },
        { id: p1, direction: "undirected", type: "hydraulic" },
      ],
      "remove",
    );
    model.execute({
      kind: "paste",
      fragment: fragmentOf(seed, [pair.a.node]),
      placement: { kind: "offset", by: { x: 10, y: 0 } },
    });
    const intent = intents[0];
    if (intent?.kind !== "create-fragment") throw new Error("no fragment");
    expect(intent.nodes[0]?.ports[0]).toMatchObject({
      name: "a",
      signature: { end: "plus" },
      limit: 2,
    });
    expect(intent.nodes[0]?.ports[1]).not.toHaveProperty("limit");
  });
});

describe("signatures are checked on load", () => {
  const withSignature = (signature: unknown) => {
    const { model } = setup();
    create(model);
    const snapshot = exportSnapshot(model);
    const node = snapshot.nodes[0];
    if (!node) throw new Error("setup");
    return {
      ...snapshot,
      nodes: [
        { ...node, ports: [{ ...node.ports[0], signature }, node.ports[1]] },
      ],
    };
  };

  it("oversized signature: validation fails at that signature's path", () => {
    let deep: unknown = "leaf";
    for (let i = 0; i < 80; i += 1) deep = { inner: deep };
    const result = loadSnapshot(setup().model, withSignature(deep));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.rejection[0]?.code).toBe("limit-exceeded");
    expect(result.rejection[0]?.path).toMatch(
      /^nodes\[0\]\.ports\[0\]\.signature/,
    );
  });

  it("a signature that is not JSON data is rejected", () => {
    const result = loadSnapshot(
      setup().model,
      withSignature({ at: Number.POSITIVE_INFINITY }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.rejection[0]?.code).toBe("non-json-payload");
  });
});

describe("a signature change rechecks connections", () => {
  function connected() {
    const { model } = setup([plus, minus], blockingPolicy());
    const a = create(model, 0);
    const b = create(model, 100);
    const pa = findPort(model.reader, a, "minus");
    const pb = findPort(model.reader, b, "plus");
    if (!pa || !pb) throw new Error("setup");
    const result = model.connect(
      { node: a, port: pa.id },
      { node: b, port: pb.id },
    );
    expect(result.status).toBe("accepted");
    const ports = model.reader.portsOf(a).map(edit);
    const blocked = ports.map((p) =>
      p.id === pa.id ? { ...p, signature: "blocked" } : p,
    );
    return { model, node: a, blocked };
  }

  it("the preview lists the connection the new signature invalidates", () => {
    const { model, node, blocked } = connected();
    const plan = model.plan({
      kind: "setPorts",
      node,
      ports: blocked,
      affected: "remove",
    });
    expect(plan.kind).toBe("ready");
    if (plan.kind !== "ready") return;
    expect(plan.effects.removed.connections).toHaveLength(1);
    expect(model.reader.connections()).toHaveLength(1);
  });

  it("with reject the change is rejected and the connection stays", () => {
    const { model, node, blocked } = connected();
    const result = model.setPorts(node, blocked, "reject");
    expect(result.status).toBe("rejected");
    expect(model.reader.connections()).toHaveLength(1);
  });

  it("with remove the connection goes in the same entry and undo brings it back", () => {
    const { model, node, blocked } = connected();
    expect(model.setPorts(node, blocked, "remove").status).toBe("accepted");
    expect(model.reader.connections()).toEqual([]);
    model.undo();
    expect(model.reader.connections()).toHaveLength(1);
  });

  it("a raw patch that changes the signature is checked by the policy at commit", () => {
    const { model, node, blocked } = connected();
    const changed = blocked.find((p) => p.signature === "blocked");
    if (!changed) throw new Error("setup");
    const result = model.submit({
      ops: [
        {
          op: "update",
          entity: "port",
          id: changed.id,
          fields: {
            signature: {
              old: { end: "minus", domain: "electrical" },
              new: "blocked",
            },
          },
        },
      ],
    });
    expect(result.status).toBe("rejected");
    expect(model.reader.portsOf(node)[1]?.signature).toEqual(minus.signature);
  });
});
