import { describe, expect, it } from "vitest";
import { inputPort, outputPort } from "./ports.js";
import { flowOf } from "./signature.js";

describe("dataflow port helpers", () => {
  it("port specs: an input has the flow input and a limit of one, an output the flow output and no limit", () => {
    expect(
      inputPort("signal", { name: "in", signature: { socket: "image" } }),
    ).toEqual({
      type: "signal",
      name: "in",
      signature: { flow: "input", socket: "image" },
      limit: 1,
    });
    expect(outputPort("signal")).toEqual({
      type: "signal",
      signature: { flow: "output" },
      limit: "unlimited",
    });
  });

  it("the options set the label, the limit and the placement", () => {
    const placement = { x: 0.5, y: 0, orientation: 270 };
    expect(
      inputPort("signal", { label: "in", limit: 3, placement }),
    ).toMatchObject({ label: "in", limit: 3, placement });
  });

  it("the options never override the flow", () => {
    const spec = outputPort("signal", { signature: { flow: "input" } });
    expect(spec.signature).toEqual({ flow: "output" });
    expect(flowOf(spec)).toBe("output");
  });
});

describe("the flow of a port", () => {
  it("reads input or output from an object signature, and nothing from any other signature", () => {
    expect(flowOf({ signature: { flow: "input" } })).toBe("input");
    expect(flowOf({ signature: { flow: "output", x: 1 } })).toBe("output");
    expect(flowOf({})).toBeUndefined();
    expect(flowOf({ signature: "input" })).toBeUndefined();
    expect(flowOf({ signature: ["input"] })).toBeUndefined();
    expect(flowOf({ signature: { flow: "sideways" } })).toBeUndefined();
    expect(flowOf({ signature: null })).toBeUndefined();
  });
});
