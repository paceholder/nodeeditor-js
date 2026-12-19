import { describe, expect, it } from "vitest";
import type { ConnectionRecord, GraphModel } from "../core/index.js";
import { direction } from "./direction.js";
import { add, dataflowModel, pin } from "./fixtures.js";
import { policy } from "./policy.js";

function directionOf(model: GraphModel, wire: ConnectionRecord) {
  const r = model.reader;
  const [a, b] = wire.ends;
  const ports = [r.getPort(a.port), r.getPort(b.port)] as const;
  const nodes = [r.getNode(a.node), r.getNode(b.node)] as const;
  if (!ports[0] || !ports[1] || !nodes[0] || !nodes[1])
    throw new Error("dangling");
  return direction({
    connection: wire,
    ports: [ports[0], ports[1]],
    nodes: [nodes[0], nodes[1]],
  });
}

describe("dataflow connection direction", () => {
  it("a wire drawn from the input still runs from the output's port to the input's port", () => {
    const model = dataflowModel(policy());
    const input = pin(model, add(model, "sink"), "in");
    const output = pin(model, add(model, "source"), "out");
    model.connect(input, output);
    const [wire] = model.reader.connections();
    if (!wire) throw new Error("no wire");
    expect(directionOf(model, wire)).toEqual({
      way: "one",
      tail: output.port,
      head: input.port,
    });
  });

  it("a wire between two outputs has no direction", () => {
    // The generic default policy lets two outputs of one type meet.
    const model = dataflowModel();
    model.connect(
      pin(model, add(model, "source"), "out"),
      pin(model, add(model, "mixer"), "sum"),
    );
    const [wire] = model.reader.connections();
    if (!wire) throw new Error("no wire");
    expect(directionOf(model, wire)).toBeUndefined();
  });

  it("a wire between ports without a flow has no direction", () => {
    const model = dataflowModel();
    model.connect(
      pin(model, add(model, "plain"), "x"),
      pin(model, add(model, "plain"), "y"),
    );
    const [wire] = model.reader.connections();
    if (!wire) throw new Error("no wire");
    expect(directionOf(model, wire)).toBeUndefined();
  });
});
