import { describe, expect, it } from "vitest";
import { createDefaultConnectionPolicy } from "../core/index.js";
import { add, codeOf, dataflowModel, messageOf, pin } from "./fixtures.js";
import { policy } from "./policy.js";
import { compatible } from "./rule.js";

describe("dataflow connection rule", () => {
  it("valid directed connection: an output joins an empty input of the same type", () => {
    const model = dataflowModel(policy());
    const source = add(model, "source");
    const sink = add(model, "sink");
    const result = model.connect(
      pin(model, source, "out"),
      pin(model, sink, "in"),
    );
    expect(codeOf(result)).toBe("accepted");
  });

  it("drawn from the input: the connection is accepted with its ends in the order drawn", () => {
    const model = dataflowModel(policy());
    const source = add(model, "source");
    const sink = add(model, "sink");
    const input = pin(model, sink, "in");
    const output = pin(model, source, "out");
    expect(codeOf(model.connect(input, output))).toBe("accepted");
    const [wire] = model.reader.connections();
    expect(wire?.ends).toEqual([input, output]);
  });

  it("wrong flows: two outputs or two inputs are rejected as incompatible, with both ports named", () => {
    const model = dataflowModel(policy());
    const a = add(model, "source");
    const b = add(model, "source");
    const outputs = model.connect(pin(model, a, "out"), pin(model, b, "out"));
    expect(codeOf(outputs)).toBe("incompatible");
    expect(messageOf(outputs)).toBe(
      '"out" is an output and "out" is an output: an output does not join an output',
    );
    const mixer = add(model, "mixer");
    const sink = add(model, "sink");
    const inputs = model.connect(
      pin(model, mixer, "a"),
      pin(model, sink, "in"),
    );
    expect(codeOf(inputs)).toBe("incompatible");
    expect(messageOf(inputs)).toBe(
      '"a" is an input and "in" is an input: an input does not join an input',
    );
  });

  it("ports without flow join each other, and not a port with a flow", () => {
    const model = dataflowModel(policy());
    const p = add(model, "plain");
    const q = add(model, "plain");
    const sink = add(model, "sink");
    expect(codeOf(model.connect(pin(model, p, "x"), pin(model, q, "y")))).toBe(
      "accepted",
    );
    const mixed = model.connect(pin(model, p, "y"), pin(model, sink, "in"));
    expect(codeOf(mixed)).toBe("incompatible");
    expect(messageOf(mixed)).toBe(
      '"y" has no flow and "in" is an input: an input joins only an output',
    );
  });

  it("cycle allowed: a connection that closes a cycle through three different nodes is accepted", () => {
    const model = dataflowModel(policy());
    const [m1, m2, m3] = [
      add(model, "mixer"),
      add(model, "mixer"),
      add(model, "mixer"),
    ];
    for (const [from, to] of [
      [m1, m2],
      [m2, m3],
      [m3, m1],
    ] as const) {
      const result = model.connect(
        pin(model, from, "sum"),
        pin(model, to, "a"),
      );
      expect(codeOf(result)).toBe("accepted");
    }
  });

  it("input already occupied: a second output into an input is rejected as capacity-exhausted", () => {
    const model = dataflowModel(policy());
    const sink = add(model, "sink");
    const a = add(model, "source");
    const b = add(model, "source");
    model.connect(pin(model, a, "out"), pin(model, sink, "in"));
    const second = model.connect(pin(model, b, "out"), pin(model, sink, "in"));
    expect(codeOf(second)).toBe("capacity-exhausted");
  });

  it("the verdict is the same for either order of the two ports", () => {
    const model = dataflowModel();
    for (const type of ["source", "sink", "mixer", "plain"]) add(model, type);
    const ports = model.reader.ports();
    const text = ports.map((p) => ({ ...p, type: "text" }));
    const all = [...ports, ...text];
    for (const a of all)
      for (const b of all)
        expect(compatible(a, b) === true, `${a.id} ${b.id}`).toBe(
          compatible(b, a) === true,
        );
  });

  it("different types are refused with both types named", () => {
    const model = dataflowModel();
    const source = add(model, "source");
    const out = model.reader.portsOf(source)[0];
    if (!out) throw new Error("no port");
    expect(
      compatible(out, { ...out, id: "p9" as typeof out.id, type: "text" }),
    ).toBe('"out" carries "signal" and "out" carries "text"');
  });

  it("a port without a label is named by its name, else its ID", () => {
    const model = dataflowModel();
    const source = add(model, "source");
    const out = model.reader.portsOf(source)[0];
    if (!out) throw new Error("no port");
    const { label: _l, ...named } = out;
    const { name: _n, ...bare } = named;
    expect(compatible(named, named)).toContain('"out" is an output');
    expect(compatible(bare, bare)).toContain(`"${out.id}" is an output`);
  });

  it("self-loops and duplicates follow the default policy's switches", () => {
    const strict = dataflowModel(policy());
    const m = add(strict, "mixer");
    expect(
      codeOf(strict.connect(pin(strict, m, "sum"), pin(strict, m, "a"))),
    ).toBe("self-loop");
    const loose = dataflowModel(policy({ selfLoops: true }));
    const n = add(loose, "mixer");
    expect(
      codeOf(loose.connect(pin(loose, n, "sum"), pin(loose, n, "a"))),
    ).toBe("accepted");
  });
});

describe("core stays free of dataflow", () => {
  it("core without dataflow: the default policy joins two outputs, since it never reads a signature", () => {
    const model = dataflowModel(createDefaultConnectionPolicy());
    const a = add(model, "source");
    const b = add(model, "source");
    expect(
      codeOf(model.connect(pin(model, a, "out"), pin(model, b, "out"))),
    ).toBe("accepted");
  });
});
