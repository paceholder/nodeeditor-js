import { describe, expect, it } from "vitest";
import type { GraphModel, NodeGeometry, NodeId } from "../core/index.js";
import { card } from "./card.js";
import { add, dataflowModel } from "./fixtures.js";

/** The side each port of a node sits on, by its name, read from the anchor's normal. */
function sides(
  model: GraphModel,
  node: NodeId,
  geometry: NodeGeometry,
): Record<string, string> {
  const record = model.reader.getNode(node);
  if (!record) throw new Error("no node");
  const ports = model.reader.portsOf(node);
  const anchors = geometry.anchors({ node: record, ports });
  const out: Record<string, string> = {};
  anchors.forEach((a, i) => {
    const { x, y } = a.normal;
    const side = x < 0 ? "left" : x > 0 ? "right" : y < 0 ? "top" : "bottom";
    out[ports[i]?.name ?? a.portId] = side;
  });
  return out;
}

describe("dataflow card sides", () => {
  it("default sides: inputs on the left edge in model order, the output on the right", () => {
    const model = dataflowModel();
    const mixer = add(model, "mixer");
    const geometry = card();
    expect(sides(model, mixer, geometry)).toEqual({
      a: "left",
      b: "left",
      sum: "right",
    });
    const record = model.reader.getNode(mixer);
    if (!record) throw new Error("no node");
    const [a, b] = geometry.anchors({
      node: record,
      ports: model.reader.portsOf(mixer),
    });
    expect(a && b && a.position.y < b.position.y).toBe(true);
  });

  it("vertical layout: inputs on the top edge and the output on the bottom", () => {
    const model = dataflowModel();
    const mixer = add(model, "mixer");
    expect(sides(model, mixer, card({ layout: "vertical" }))).toEqual({
      a: "top",
      b: "top",
      sum: "bottom",
    });
  });

  it("inputs on top, outputs on the right", () => {
    const model = dataflowModel();
    const mixer = add(model, "mixer");
    expect(
      sides(model, mixer, card({ inputs: "top", outputs: "right" })),
    ).toEqual({ a: "top", b: "top", sum: "right" });
  });

  it("ports without a flow take the card's default sides, or the app's own side rule", () => {
    const model = dataflowModel();
    const plain = add(model, "plain");
    expect(sides(model, plain, card())).toEqual({ x: "left", y: "right" });
    expect(sides(model, plain, card({ sideOf: () => "bottom" }))).toEqual({
      x: "bottom",
      y: "bottom",
    });
  });
});
