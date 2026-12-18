import { describe, expect, it } from "vitest";
import { add, dataflowModel, pin } from "./fixtures.js";
import { policy } from "./policy.js";
import { inputOf, inputsOf, outputOf, outputsOf } from "./readers.js";

describe("dataflow readers", () => {
  it("ends by flow: a wire drawn from the input still has its output end and its input end", () => {
    const model = dataflowModel(policy());
    const source = add(model, "source");
    const sink = add(model, "sink");
    const input = pin(model, sink, "in");
    const output = pin(model, source, "out");
    model.connect(input, output);
    const [wire] = model.reader.connections();
    if (!wire) throw new Error("no wire");
    expect(outputOf(model.reader, wire)).toEqual(output);
    expect(inputOf(model.reader, wire)).toEqual(input);
  });

  it("a wire between two ports without a flow has no output end and no input end", () => {
    const model = dataflowModel(policy());
    const p = add(model, "plain");
    const q = add(model, "plain");
    model.connect(pin(model, p, "x"), pin(model, q, "y"));
    const [wire] = model.reader.connections();
    if (!wire) throw new Error("no wire");
    expect(outputOf(model.reader, wire)).toBeUndefined();
    expect(inputOf(model.reader, wire)).toBeUndefined();
  });

  it("ports by flow: the inputs and outputs of a node in its port order", () => {
    const model = dataflowModel();
    const node = add(model, "interleaved");
    const plain = add(model, "plain");
    expect(inputsOf(model.reader, node).map((p) => p.name)).toEqual(["a", "b"]);
    expect(outputsOf(model.reader, node).map((p) => p.name)).toEqual(["sum"]);
    expect(inputsOf(model.reader, plain)).toEqual([]);
    expect(outputsOf(model.reader, plain)).toEqual([]);
  });
});
