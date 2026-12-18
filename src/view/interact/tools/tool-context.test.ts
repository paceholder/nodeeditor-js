import { describe, expect, it } from "vitest";
import {
  createDefaultConnectionPolicy,
  createGeometryScene,
  createGraphModel,
  createNodeTypeRegistry,
  DEFAULT_SIZE_LIMITS,
  type NodeId,
  type Payload,
  type PortRecord,
} from "../../../core/index.js";
import { createSelectionModel } from "../selection/selection-model.js";
import { capabilityProbe, createToolContext } from "./tool-context.js";

const SIZE = { width: 40, height: 20 };

function setup() {
  const registry = createNodeTypeRegistry();
  registry.register({ type: "plain", label: "Plain", defaultSize: SIZE });
  registry.register({
    type: "tank",
    label: "Tank",
    defaultSize: SIZE,
    capabilities: { resize: true },
    sizeLimits: { max: { width: 40, height: 100 } },
  });
  registry.register({
    type: "fixed",
    label: "Fixed",
    defaultSize: SIZE,
    capabilities: { resize: true },
    sizeLimits: { min: SIZE, max: SIZE },
  });
  const model = createGraphModel({ registry });
  const add = (type: string): NodeId => {
    model.createNode(type, { x: 0, y: 0 });
    const id = model.reader.nodes().at(-1)?.id;
    if (!id) throw new Error("no node");
    return id;
  };
  return { model, add, probe: capabilityProbe(model) };
}

const codeOf = (a: { available: boolean; rejection?: { code: string } }) =>
  a.available ? "available" : a.rejection?.code;

describe("capability probe for resize, rotate and mirror", () => {
  it("a type that did not opt in cannot resize but can rotate and mirror", () => {
    const { add, probe } = setup();
    const id = add("plain");
    expect(codeOf(probe("resize", id))).toBe("capability-denied");
    expect(codeOf(probe("rotate", id))).toBe("available");
    expect(codeOf(probe("mirror", id))).toBe("available");
  });

  it("an instance override denies resizing an opted-in node", () => {
    const { model, add, probe } = setup();
    const id = add("tank");
    model.submit({
      ops: [
        {
          op: "update",
          entity: "node",
          id,
          fields: { capabilities: { new: { resize: false, rotate: false } } },
        },
      ],
    });
    expect(codeOf(probe("resize", id))).toBe("capability-denied");
    expect(codeOf(probe("rotate", id))).toBe("capability-denied");
  });

  it("a fixed-size node is unavailable with out-of-range", () => {
    const { add, probe } = setup();
    expect(codeOf(probe("resize", add("fixed")))).toBe("out-of-range");
  });

  it("an allowed node at its maximum width is still resizable", () => {
    const { add, probe } = setup();
    expect(codeOf(probe("resize", add("tank")))).toBe("available");
  });

  it("the tool context answers size limits, with the library default otherwise", () => {
    const { model, add } = setup();
    const id = add("tank");
    const scene = createGeometryScene(model);
    const selection = createSelectionModel();
    const base = {
      reader: model.reader,
      scene,
      selection,
      viewport: () => ({ zoom: 1, panX: 0, panY: 0 }),
      can: capabilityProbe(model),
    };
    const ctx = createToolContext({ ...base, sizeLimits: model.sizeLimits })();
    expect(ctx.sizeLimits(id).max).toEqual({ width: 40, height: 100 });
    expect(createToolContext(base)().sizeLimits(id)).toEqual(
      DEFAULT_SIZE_LIMITS,
    );
  });
});

describe("evaluating a reconnect", () => {
  const A = { width: 40, height: 20 };
  function wired(opts: Parameters<typeof createGraphModel>[0] = {}) {
    const registry = createNodeTypeRegistry();
    registry.register({
      type: "source",
      label: "Source",
      defaultSize: A,
      ports: () => [{ type: "signal" }],
    });
    registry.register({
      type: "sink",
      label: "Sink",
      defaultSize: A,
      ports: () => [{ type: "signal", limit: 1 }],
    });
    const model = createGraphModel({ registry, ...opts });
    const make = (type: string) => {
      model.createNode(type, { x: 0, y: 0 });
      const n = model.reader.nodes().at(-1);
      const port = n?.ports[0];
      if (!n || !port) throw new Error("node expected");
      return { node: n.id, port };
    };
    const scene = createGeometryScene(model);
    const selection = createSelectionModel();
    const context = createToolContext({
      reader: model.reader,
      scene,
      selection,
      viewport: () => ({ zoom: 1, panX: 0, panY: 0 }),
      can: capabilityProbe(model),
      plan: model.plan,
    });
    return { model, make, context };
  }

  it("a port occupied only by the connection being moved is compatible, not occupied (endpoint reconnection gesture)", () => {
    const { model, make, context } = wired();
    const src = make("source");
    const dst = make("sink");
    model.connect(src, dst);
    const id = model.reader.connections()[0]?.id;
    if (!id) throw new Error("connection expected");
    const ctx = context();
    // The sink's port takes one connection and it is taken by this very one: any other
    // source meets an occupied port.
    expect(ctx.evaluateConnection(make("source"), dst).state).toBe("occupied");
    expect(ctx.evaluateReconnect(id, "second", dst).state).toBe("compatible");
  });

  it("the same port pair is judged separately for connections that replace different ones", () => {
    const { model, make, context } = wired();
    const s1 = make("source");
    const s2 = make("source");
    const d1 = make("sink");
    const d2 = make("sink");
    model.connect(s1, d1);
    model.connect(s2, d2);
    const [c1, c2] = model.reader.connections();
    if (!c1 || !c2) throw new Error("two connections expected");
    const ctx = context();
    // d1 is taken by c1: moving c1's end onto it is fine, moving c2's end onto it is not.
    expect(ctx.evaluateReconnect(c1.id, "second", d1).state).toBe("compatible");
    expect(ctx.evaluateReconnect(c2.id, "second", d1).state).toBe("occupied");
    expect(ctx.evaluateReconnect(c1.id, "second", d1).state).toBe("compatible");
  });

  it("large signature while connecting: each candidate is judged well within a frame", () => {
    // A signature of a few thousand entries, as a generated symbol library might carry.
    const big = (end: string): Payload => ({
      end,
      table: Array.from({ length: 4000 }, (_, i) => ({ i, name: `v${i}` })),
    });
    const endOf = (p: PortRecord): unknown =>
      (p.signature as { end?: unknown } | undefined)?.end;
    const registry = createNodeTypeRegistry();
    for (const end of ["plus", "minus"]) {
      registry.register({
        type: end,
        label: end,
        defaultSize: SIZE,
        ports: () => [{ type: "electrical", signature: big(end) }],
      });
    }
    const model = createGraphModel({
      registry,
      connectionPolicy: createDefaultConnectionPolicy({
        compatible: (a, b) =>
          endOf(a) === endOf(b) ? "a plus joins a minus" : true,
      }),
    });
    const make = (type: string) => {
      model.createNode(type, { x: 0, y: 0 });
      const n = model.reader.nodes().at(-1);
      const port = n?.ports[0];
      if (!n || !port) throw new Error("node expected");
      return { node: n.id, port };
    };
    const from = make("plus");
    const targets = Array.from({ length: 40 }, (_, i) =>
      make(i % 2 === 0 ? "minus" : "plus"),
    );
    const context = createToolContext({
      reader: model.reader,
      scene: createGeometryScene(model),
      selection: createSelectionModel(),
      viewport: () => ({ zoom: 1, panX: 0, panY: 0 }),
      can: capabilityProbe(model),
      plan: model.plan,
    });
    let slowest = 0;
    const states: string[] = [];
    for (const target of targets) {
      context.invalidate();
      const start = performance.now();
      states.push(context().evaluateConnection(from, target).state);
      slowest = Math.max(slowest, performance.now() - start);
    }
    expect(states.slice(0, 2)).toEqual(["compatible", "incompatible"]);
    expect(slowest).toBeLessThan(16);
  });

  it("an evaluation is cached until the model changes or the verdict cache notifies", () => {
    const { model, make } = wired();
    const src = make("source");
    const dst = make("sink");
    const other = make("sink");
    model.connect(src, dst);
    const id = model.reader.connections()[0]?.id;
    if (!id) throw new Error("connection expected");
    let planned = 0;
    const context = createToolContext({
      reader: model.reader,
      scene: createGeometryScene(model),
      selection: createSelectionModel(),
      viewport: () => ({ zoom: 1, panX: 0, panY: 0 }),
      can: capabilityProbe(model),
      plan: (command) => {
        planned++;
        return model.plan(command);
      },
    });
    const read = () => context().evaluateReconnect(id, "second", other);
    read();
    read();
    expect(planned).toBe(1);
    // A verdict settles without a new revision: the app drops the cache by hand.
    context.invalidate();
    read();
    expect(planned).toBe(2);
    // A committed change moves the revision on, which also drops it.
    model.createNode("source", { x: 5, y: 5 });
    read();
    expect(planned).toBe(3);
  });
});
