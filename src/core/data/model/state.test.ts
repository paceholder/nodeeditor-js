import { describe, expect, it } from "vitest";
import { nodeId } from "../../base/ids/ids.js";
import { createGraphStructure } from "./graph-structure.js";
import { createGraphReader } from "./reader.js";
import { mkNode } from "./test-helpers.js";

describe("immutable read snapshots", () => {
  it("writing to a returned record throws when freezing is on", () => {
    const structure = createGraphStructure();
    structure.batch(
      (tx) => void tx.putNode(mkNode("n1", { payload: { a: [1] } })),
    );
    const reader = createGraphReader(structure);
    const node = reader.getNode(nodeId("n1")) as {
      position: { x: number };
      z: number;
    };
    expect(() => {
      node.z = 5;
    }).toThrow(TypeError);
    expect(() => {
      node.position.x = 5;
    }).toThrow(TypeError);
    expect(Object.isFrozen(reader.state())).toBe(true);
    expect(Object.isFrozen(reader.state().nodes)).toBe(true);
    expect(reader.getNode(nodeId("n1"))?.position.x).toBe(0);
  });

  it("a kept state still shows old values after a later batch", () => {
    const structure = createGraphStructure();
    structure.batch((tx) => void tx.putNode(mkNode("n1")));
    const reader = createGraphReader(structure);
    const kept = reader.state();
    structure.batch(
      (tx) => void tx.putNode(mkNode("n1", { position: { x: 7, y: 7 } })),
    );
    structure.batch((tx) => void tx.putNode(mkNode("n2")));
    expect(kept.nodes).toHaveLength(1);
    expect(kept.nodes[0]?.position.x).toBe(0);
    expect(reader.state().nodes).toHaveLength(2);
    expect(reader.getNode(nodeId("n1"))?.position.x).toBe(7);
  });

  it("the state is reused while the revision is unchanged", () => {
    const structure = createGraphStructure();
    structure.batch((tx) => void tx.putNode(mkNode("n1")));
    const reader = createGraphReader(structure);
    const first = reader.state();
    expect(reader.state()).toBe(first);
    structure.batch((tx) => void tx.putNode(mkNode("n2")));
    expect(reader.state()).not.toBe(first);
    expect(reader.state().revision).toBe(reader.revision());
  });
});

describe("production opt-out", () => {
  it("freezeRecords: false returns unfrozen records", () => {
    const structure = createGraphStructure({ freezeRecords: false });
    structure.batch((tx) => void tx.putNode(mkNode("n1")));
    const reader = createGraphReader(structure);
    expect(Object.isFrozen(reader.getNode(nodeId("n1")))).toBe(false);
    expect(Object.isFrozen(reader.state())).toBe(false);
    expect(Object.isFrozen(reader.nodes())).toBe(false);
  });
});
