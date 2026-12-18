import { describe, expect, it } from "vitest";
import type { NodeGeometry } from "../core/index.js";
import { card } from "./card.js";
import { add, codeOf, dataflowModel, pin } from "./fixtures.js";
import { policy } from "./policy.js";

describe("the dataflow policy and card: sides, flows and one wire per input", () => {
  const model = dataflowModel(policy());
  const geometry: NodeGeometry = card();
  const source = add(model, "source");
  const other = add(model, "source");
  const mixer = add(model, "mixer");
  const plain = add(model, "plain");

  it("inputs sit left and outputs right on a card", () => {
    const node = model.reader.getNode(mixer);
    if (!node) throw new Error("no node");
    const normals = geometry
      .anchors({ node, ports: model.reader.portsOf(mixer) })
      .map((a) => a.normal.x);
    expect(normals).toEqual([-1, -1, 1]);
  });

  it("an output joins an input from either end, and two outputs are refused as incompatible", () => {
    expect(
      codeOf(model.connect(pin(model, source, "out"), pin(model, mixer, "a"))),
    ).toBe("accepted");
    expect(
      codeOf(model.connect(pin(model, mixer, "b"), pin(model, other, "out"))),
    ).toBe("accepted");
    expect(
      codeOf(
        model.connect(pin(model, source, "out"), pin(model, other, "out")),
      ),
    ).toBe("incompatible");
  });

  it("a second wire into an input is refused as capacity-exhausted", () => {
    expect(
      codeOf(model.connect(pin(model, other, "out"), pin(model, mixer, "a"))),
    ).toBe("capacity-exhausted");
  });

  it("a port without a flow joins only another without", () => {
    expect(
      codeOf(model.connect(pin(model, plain, "x"), pin(model, mixer, "sum"))),
    ).toBe("incompatible");
  });
});

describe("optional dataflow entry point", () => {
  it("headless import: the entry loads in Node without a DOM and its model accepts an output-to-input wire", async () => {
    expect(typeof (globalThis as { document?: unknown }).document).toBe(
      "undefined",
    );
    const dataflow = await import("./index.js");
    const model = dataflowModel(dataflow.policy());
    const s = add(model, "source");
    const t = add(model, "sink");
    expect(
      codeOf(model.connect(pin(model, s, "out"), pin(model, t, "in"))),
    ).toBe("accepted");
  });
});
