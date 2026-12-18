import { describe, expect, it } from "vitest";
import {
  createGraphModel,
  createNodeTypeRegistry,
  exportSnapshot,
  loadSnapshot,
  type NodeId,
  type PortPlacement,
  type PortSpec,
  parseFragmentValue,
  validatePortRecord,
} from "./index.js";
import { fragmentOf } from "./io/fragment/test-kit.js";
import { sampleSnapshot } from "./io/snapshot/test-kit.js";

function withPlacement(placement: unknown): Record<string, unknown> {
  const s = sampleSnapshot();
  const nodes = s.nodes as { ports: Record<string, unknown>[] }[];
  const port = nodes[0]?.ports[0];
  if (!port) throw new Error("fixture");
  port.placement = placement;
  return s;
}

function setup(ports: readonly PortSpec[]) {
  const registry = createNodeTypeRegistry();
  registry.register({
    type: "pipe",
    label: "Pipe",
    defaultSize: { width: 40, height: 20 },
    ports: () => ports,
  });
  return createGraphModel({ registry });
}

const port = (placement: unknown) => ({
  id: "p1",
  node: "n1",
  type: "t",
  limit: "unlimited",
  placement,
});

describe("placement values are checked", () => {
  it("A pixel value in a placement: x equal to 40 fails at that port's placement path and the model is unchanged", () => {
    const model = setup([]);
    const result = loadSnapshot(model, withPlacement({ x: 40, y: 0.5 }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.rejection).toEqual([
      expect.objectContaining({
        code: "out-of-range",
        path: "nodes[0].ports[0].placement.x",
      }),
    ]);
    expect(model.reader.nodes()).toHaveLength(0);
  });

  it("a placement fraction below 0 and a non-finite orientation are rejected on load", () => {
    const below = loadSnapshot(setup([]), withPlacement({ x: 0, y: -0.1 }));
    expect(!below.ok && below.rejection.map((e) => e.path)).toEqual([
      "nodes[0].ports[0].placement.y",
    ]);
    const huge = loadSnapshot(
      setup([]),
      withPlacement({ x: 0, y: 0, orientation: "up" }),
    );
    expect(!huge.ok && huge.rejection.map((e) => e.path)).toEqual([
      "nodes[0].ports[0].placement.orientation",
    ]);
  });

  it("a placement carrying the old normal vector fails at its path and says it is now orientation", () => {
    const result = loadSnapshot(
      setup([]),
      withPlacement({ x: 1, y: 0.5, normal: { x: 1, y: 0 } }),
    );
    expect(!result.ok && result.rejection.map((e) => e.path)).toEqual([
      "nodes[0].ports[0].placement.normal",
    ]);
    expect(!result.ok && result.rejection[0]?.message).toMatch(
      /"normal" is now "orientation"/,
    );
  });

  it("a placement with an orientation loads and saves back unchanged", () => {
    const placement = { x: 1, y: 0.5, orientation: -45 };
    const model = setup([]);
    expect(loadSnapshot(model, withPlacement(placement)).ok).toBe(true);
    const nodes = exportSnapshot(model).nodes;
    expect(nodes[0]?.ports[0]?.placement).toEqual(placement);
  });

  it("a placement fraction outside 0 to 1 is rejected on creation", () => {
    expect(validatePortRecord(port({ x: 0.5, y: 1 })).ok).toBe(true);
    for (const bad of [
      { x: 40, y: 0.5 },
      { x: 0.5, y: -1 },
    ]) {
      const r = validatePortRecord(port(bad));
      expect(!r.ok && r.rejection.code).toBe("malformed-record");
    }
    const nan = validatePortRecord(port({ x: 0, y: 0, orientation: Infinity }));
    expect(!nan.ok && nan.rejection.code).toBe("non-finite");
    const model = setup([{ type: "t", placement: { x: 40, y: 0.5 } }]);
    expect(model.createNode("pipe", { x: 0, y: 0 }).status).toBe("rejected");
    expect(model.reader.nodes()).toHaveLength(0);
  });

  it("a placement fraction outside 0 to 1 is rejected by setPorts", () => {
    const model = setup([{ type: "t" }]);
    const created = model.createNode("pipe", { x: 0, y: 0 });
    const node = created.status === "accepted" ? created.nodeId : undefined;
    if (!node) throw new Error("create failed");
    const [p] = model.reader.portsOf(node as NodeId);
    if (!p) throw new Error("no port");
    const placement: PortPlacement = { x: 1.5, y: 0 };
    const result = model.setPorts(
      node,
      [{ id: p.id, type: "t", placement }],
      "reject",
    );
    expect(result.status).toBe("rejected");
    expect(model.reader.getPort(p.id)?.placement).toBeUndefined();
  });

  it("a placement fraction outside 0 to 1 is rejected when a fragment is read", () => {
    const model = setup([{ type: "t", placement: { x: 1, y: 0.5 } }]);
    const created = model.createNode("pipe", { x: 0, y: 0 });
    const node = created.status === "accepted" ? created.nodeId : undefined;
    if (!node) throw new Error("create failed");
    const text = JSON.stringify(fragmentOf(model, [node]));
    const broken = JSON.parse(text.replace('"x":1', '"x":40'));
    const result = parseFragmentValue(broken);
    expect(!result.ok && result.rejection.map((e) => e.path)).toEqual([
      "fragment.nodes[0].ports[0].placement.x",
    ]);
  });
});
