import { describe, expect, it } from "vitest";
import type { PortRecord } from "../../data/model/records.js";
import { end, make, makeModel } from "../commands/test-kit.js";
import { createDefaultConnectionPolicy } from "./default-policy.js";
import { kindFromSharedType } from "./kind-from-shared-type.js";
import type { PolicyOutcome } from "./types.js";

function code(outcome: PolicyOutcome): string {
  return outcome.kind === "reject" ? outcome.rejection.code : outcome.kind;
}

const message = (outcome: PolicyOutcome) =>
  outcome.kind === "reject" ? outcome.rejection.message : "";

describe("generic default policy", () => {
  it("same type: two ports of different nodes with equal types are accepted", () => {
    const model = makeModel();
    const s1 = make(model, "shaft");
    const s2 = make(model, "shaft");
    const policy = createDefaultConnectionPolicy();
    expect(
      code(policy.evaluate({ ends: [end(s1), end(s2)] }, model.reader)),
    ).toBe("accept");
  });

  it("different types: the default policy rejects with a type mismatch", () => {
    const model = makeModel();
    const s = make(model, "shaft");
    const p = make(model, "pipe");
    const policy = createDefaultConnectionPolicy();
    expect(
      code(policy.evaluate({ ends: [end(s), end(p)] }, model.reader)),
    ).toBe("type-mismatch");
  });

  it("keeps the proposed order of the ends and never turns a connection round", () => {
    const model = makeModel();
    const src = make(model, "source");
    const dst = make(model, "sink");
    const outcome = createDefaultConnectionPolicy().evaluate(
      { ends: [end(dst), end(src)] },
      model.reader,
    );
    expect(outcome.kind).toBe("accept");
    if (outcome.kind === "accept") {
      expect(outcome.plan.ends).toEqual([end(dst), end(src)]);
    }
  });

  it("either order: a connection from B to A is a duplicate of one from A to B", () => {
    const model = makeModel();
    const s1 = make(model, "shaft");
    const s2 = make(model, "shaft");
    expect(model.connect(end(s1), end(s2)).status).toBe("accepted");
    const reverse = model.connect(end(s2), end(s1));
    expect(reverse.status).toBe("rejected");
    if (reverse.status === "rejected")
      expect(reverse.rejection.code).toBe("duplicate-connection");
    const same = model.connect(end(s1), end(s2));
    expect(same.status === "rejected" && same.rejection.code).toBe(
      "duplicate-connection",
    );
  });

  it("rejects a second connection to a port whose limit is reached", () => {
    const model = makeModel();
    const a = make(model, "source");
    const b = make(model, "source");
    const dst = make(model, "sink");
    expect(model.connect(end(a), end(dst)).status).toBe("accepted");
    const second = model.connect(end(b), end(dst));
    expect(second.status).toBe("rejected");
    if (second.status === "rejected")
      expect(second.rejection.code).toBe("capacity-exhausted");
  });

  it("allows a cycle through three different nodes", () => {
    const model = makeModel();
    const [x, y, z] = [
      make(model, "shaft"),
      make(model, "shaft"),
      make(model, "shaft"),
    ];
    expect(model.connect(end(x, 1), end(y, 0)).status).toBe("accepted");
    expect(model.connect(end(y, 1), end(z, 0)).status).toBe("accepted");
    expect(model.connect(end(z, 1), end(x, 0)).status).toBe("accepted");
  });

  it("rejects a self-loop and the same port by default", () => {
    const model = makeModel();
    const r = make(model, "shaft");
    const policy = createDefaultConnectionPolicy();
    expect(
      code(policy.evaluate({ ends: [end(r, 1), end(r, 0)] }, model.reader)),
    ).toBe("self-loop");
    expect(
      code(policy.evaluate({ ends: [end(r), end(r)] }, model.reader)),
    ).toBe("same-port");
  });

  it("does not read a port's signature", () => {
    const model = makeModel();
    model.registry.register({
      type: "signed",
      label: "Signed",
      defaultSize: { width: 1, height: 1 },
      ports: () => [{ type: "mechanical", signature: { end: "plus" } }],
    });
    const a = make(model, "signed");
    const b = make(model, "signed");
    expect(
      code(
        createDefaultConnectionPolicy().evaluate(
          { ends: [end(a), end(b)] },
          model.reader,
        ),
      ),
    ).toBe("accept");
  });
});

describe("app compatibility function", () => {
  /** A rule that reads the `end` of each port's signature: plus joins minus. */
  const endOf = (p: PortRecord): unknown =>
    typeof p.signature === "object" &&
    p.signature !== null &&
    !Array.isArray(p.signature)
      ? (p.signature as { end?: unknown }).end
      : undefined;
  const plusMinus = (a: PortRecord, b: PortRecord): true | string =>
    endOf(a) === endOf(b) ? `both ends are ${String(endOf(a))}` : true;

  function poles(limit?: number) {
    const model = makeModel();
    for (const [type, end] of [
      ["anode", "plus"],
      ["cathode", "minus"],
    ] as const) {
      model.registry.register({
        type,
        label: type,
        defaultSize: { width: 1, height: 1 },
        ports: () => [
          {
            type: type === "anode" ? "fluid-heat" : "fluid-heat-reduced",
            signature: { end },
            ...(limit === undefined ? {} : { limit }),
          },
        ],
      });
    }
    return model;
  }

  it("different types accepted: the function replaces the equal-type check", () => {
    const model = poles();
    const a = make(model, "anode");
    const c = make(model, "cathode");
    expect(
      code(
        createDefaultConnectionPolicy({ compatible: plusMinus }).evaluate(
          { ends: [end(a), end(c)] },
          model.reader,
        ),
      ),
    ).toBe("accept");
  });

  it("reason shown: a rejection has the code incompatible and the function's reason", () => {
    const model = poles();
    const a = make(model, "anode");
    const b = make(model, "anode");
    const outcome = createDefaultConnectionPolicy({
      compatible: plusMinus,
    }).evaluate({ ends: [end(a), end(b)] }, model.reader);
    expect(code(outcome)).toBe("incompatible");
    expect(message(outcome)).toBe("both ends are plus");
  });

  it("only true accepts: false, an empty string or another answer rejects with a plain message", () => {
    const model = poles();
    const a = make(model, "anode");
    const b = make(model, "anode");
    for (const answer of [false, "", undefined, 1, null]) {
      const outcome = createDefaultConnectionPolicy({
        // A plain-JS app may return anything; the type does not stop it.
        compatible: () => answer as unknown as true,
      }).evaluate({ ends: [end(a), end(b)] }, model.reader);
      expect(code(outcome)).toBe("incompatible");
      expect(message(outcome)).toBe("These ports do not fit");
    }
  });

  it("other checks remain: limit, duplicate and same port still apply when the function accepts", () => {
    const registry = poles(1).registry;
    const model = makeModel({
      registry,
      connectionPolicy: createDefaultConnectionPolicy({
        compatible: () => true,
      }),
    });
    const a = make(model, "anode");
    const c1 = make(model, "cathode");
    const c2 = make(model, "cathode");
    expect(model.connect(end(a), end(c1)).status).toBe("accepted");
    const full = model.connect(end(c2), end(a));
    expect(full.status === "rejected" && full.rejection.code).toBe(
      "capacity-exhausted",
    );
    const twice = model.connect(end(c1), end(a));
    expect(twice.status === "rejected" && twice.rejection.code).toBe(
      "duplicate-connection",
    );
    const loop = model.connect(end(c1), end(c1));
    expect(loop.status === "rejected" && loop.rejection.code).toBe("same-port");
  });

  it("dragged from either port: a symmetric rule accepts both orders", () => {
    const model = poles();
    const a = make(model, "anode");
    const c = make(model, "cathode");
    const policy = createDefaultConnectionPolicy({ compatible: plusMinus });
    expect(
      code(policy.evaluate({ ends: [end(a), end(c)] }, model.reader)),
    ).toBe("accept");
    expect(
      code(policy.evaluate({ ends: [end(c), end(a)] }, model.reader)),
    ).toBe("accept");
  });

  it("is called with the two port records in the order proposed", () => {
    const model = poles();
    const a = make(model, "anode");
    const c = make(model, "cathode");
    const seen: string[] = [];
    createDefaultConnectionPolicy({
      compatible: (first, second) => {
        seen.push(first.type, second.type);
        return true;
      },
    }).evaluate({ ends: [end(c), end(a)] }, model.reader);
    expect(seen).toEqual(["fluid-heat-reduced", "fluid-heat"]);
  });
});

describe("topology options", () => {
  it("allows self-loops when enabled", () => {
    const model = makeModel({
      connectionPolicy: createDefaultConnectionPolicy({ selfLoops: true }),
    });
    const s = make(model, "shaft");
    expect(model.connect(end(s, 0), end(s, 1)).status).toBe("accepted");
  });

  it("allows parallel connections, each with its own ID", () => {
    const model = makeModel({
      connectionPolicy: createDefaultConnectionPolicy({ parallel: true }),
    });
    const s1 = make(model, "shaft");
    const s2 = make(model, "shaft");
    expect(model.connect(end(s1), end(s2)).status).toBe("accepted");
    expect(model.connect(end(s1), end(s2)).status).toBe("accepted");
    const ids = model.reader.connections().map((c) => c.id);
    expect(new Set(ids).size).toBe(2);
  });
});

describe("attachment limits", () => {
  function withLimit(limit: number | "unlimited") {
    const model = makeModel();
    model.registry.register({
      type: "bus",
      label: "Bus",
      defaultSize: { width: 1, height: 1 },
      ports: () => [{ type: "mechanical", limit }],
    });
    return model;
  }

  it("limit 0 never accepts", () => {
    const model = withLimit(0);
    const bus = make(model, "bus");
    const shaft = make(model, "shaft");
    expect(model.connect(end(bus), end(shaft)).status).toBe("rejected");
  });

  it("finite limit allows exactly that many, unlimited allows many", () => {
    const finite = withLimit(2);
    const bus = make(finite, "bus");
    const results = [0, 1, 2].map(
      () => finite.connect(end(bus), end(make(finite, "shaft"))).status,
    );
    expect(results).toEqual(["accepted", "accepted", "rejected"]);

    const open = withLimit("unlimited");
    const hub = make(open, "bus");
    for (let i = 0; i < 4; i++) {
      expect(open.connect(end(hub), end(make(open, "shaft"))).status).toBe(
        "accepted",
      );
    }
  });

  it("a port without a limit is unlimited", () => {
    const model = makeModel();
    model.registry.register({
      type: "hub",
      label: "Hub",
      defaultSize: { width: 1, height: 1 },
      ports: () => [{ type: "mechanical" }],
    });
    const hub = make(model, "hub");
    expect(model.reader.getPort(hub.ports[0] ?? ("" as never))?.limit).toBe(
      "unlimited",
    );
    for (let i = 0; i < 5; i++) {
      expect(model.connect(end(make(model, "shaft")), end(hub)).status).toBe(
        "accepted",
      );
    }
  });

  it("lowering a limit to 0 keeps existing connections", () => {
    const model = makeModel();
    const s1 = make(model, "shaft");
    const s2 = make(model, "shaft");
    model.connect(end(s1), end(s2));
    const port = s1.ports[0];
    if (!port) throw new Error("setup");
    const lowered = model.submit({
      ops: [
        {
          op: "update",
          entity: "port",
          id: port,
          fields: { limit: { old: "unlimited", new: 0 } },
        },
      ],
    });
    expect(lowered.status).toBe("accepted");
    expect(model.reader.connections()).toHaveLength(1);
  });
});

describe("refusal reasons name ports and nodes in words", () => {
  function labelled() {
    const model = makeModel();
    model.registry.register({
      type: "mixer",
      label: "Mixer",
      defaultSize: { width: 1, height: 1 },
      ports: () => [
        { type: "signal", label: "a" },
        { type: "signal", label: "out" },
      ],
    });
    model.registry.register({
      type: "speaker",
      label: "Speaker",
      defaultSize: { width: 1, height: 1 },
      ports: () => [
        { type: "signal", label: "in", limit: 1 },
        { type: "audio", label: "line" },
      ],
    });
    const mixer = make(model, "mixer");
    const out = make(model, "speaker");
    model.updateNode(mixer.node, { title: "Mixer" });
    model.updateNode(out.node, { title: "Output" });
    return { model, mixer, out };
  }

  it("full port: the message names the port's label and its node's title, not IDs", () => {
    const { model, mixer, out } = labelled();
    expect(model.connect(end(mixer, 1), end(out)).status).toBe("accepted");
    const second = make(model, "source");
    const outcome = createDefaultConnectionPolicy().evaluate(
      { ends: [end(second), end(out)] },
      model.reader,
    );
    expect(code(outcome)).toBe("capacity-exhausted");
    expect(message(outcome)).toBe('"in" of Output is full');
    if (outcome.kind === "reject") {
      expect(outcome.rejection.entities).toEqual([end(out).port]);
    }
  });

  it("type mismatch: the message names both ports and both nodes in words", () => {
    const { model, mixer, out } = labelled();
    const outcome = createDefaultConnectionPolicy().evaluate(
      { ends: [end(mixer, 0), end(out, 1)] },
      model.reader,
    );
    expect(code(outcome)).toBe("type-mismatch");
    expect(message(outcome)).toBe(
      '"a" of Mixer carries "signal" and "line" of Output carries "audio"',
    );
  });

  it("a port without a label is named by its name, before its ID", () => {
    const model = makeModel();
    model.registry.register({
      type: "named",
      label: "Named",
      defaultSize: { width: 1, height: 1 },
      ports: () => [{ type: "signal", name: "gain", limit: 1 }],
    });
    const src = make(model, "source");
    const dst = make(model, "named");
    model.updateNode(dst.node, { title: "Amp" });
    expect(model.connect(end(src), end(dst)).status).toBe("accepted");
    const outcome = createDefaultConnectionPolicy().evaluate(
      { ends: [end(make(model, "source")), end(dst)] },
      model.reader,
    );
    expect(message(outcome)).toBe('"gain" of Amp is full');
  });

  it("a port without a label falls back to its ID and a node without a title to its type", () => {
    const model = makeModel();
    const src = make(model, "source");
    const dst = make(model, "sink");
    expect(model.connect(end(src), end(dst)).status).toBe("accepted");
    const outcome = createDefaultConnectionPolicy().evaluate(
      { ends: [end(make(model, "source")), end(dst)] },
      model.reader,
    );
    expect(message(outcome)).toBe(`Port ${end(dst).port} of sink is full`);
  });
});

describe("connection kind from the ports", () => {
  const kindOfPlan = (outcome: PolicyOutcome): string | undefined =>
    outcome.kind === "accept" ? outcome.plan.connectionKind : undefined;

  it("keeps the kind default when the app gives no kindOf", () => {
    const model = makeModel();
    const src = make(model, "source");
    const dst = make(model, "sink");
    const outcome = createDefaultConnectionPolicy().evaluate(
      { ends: [end(src), end(dst)] },
      model.reader,
    );
    expect(kindOfPlan(outcome)).toBe("default");
  });

  it("takes the kind from kindOf when the proposal names none", () => {
    const model = makeModel();
    const src = make(model, "source");
    const dst = make(model, "sink");
    const outcome = createDefaultConnectionPolicy({
      kindOf: kindFromSharedType,
    }).evaluate({ ends: [end(src), end(dst)] }, model.reader);
    expect(kindOfPlan(outcome)).toBe("signal");
  });

  it("prefers the kind that the proposal names and does not ask kindOf", () => {
    const model = makeModel();
    const src = make(model, "source");
    const dst = make(model, "sink");
    let asked = 0;
    const outcome = createDefaultConnectionPolicy({
      kindOf: () => {
        asked += 1;
        return "other";
      },
    }).evaluate({ ends: [end(src), end(dst)], kind: "power" }, model.reader);
    expect(kindOfPlan(outcome)).toBe("power");
    expect(asked).toBe(0);
  });

  it("orientation: kindOf gets the ports in the order proposed", () => {
    const model = makeModel();
    const src = make(model, "source");
    const dst = make(model, "sink");
    const seen: unknown[] = [];
    createDefaultConnectionPolicy({
      kindOf: (first, second) => {
        seen.push(first.id, second.id);
        return "x";
      },
    }).evaluate({ ends: [end(dst), end(src)] }, model.reader);
    expect(seen).toEqual([end(dst).port, end(src).port]);
  });

  it("does not ask kindOf for a connection it rejects", () => {
    const model = makeModel();
    const a = make(model, "shaft");
    const b = make(model, "pipe");
    let asked = 0;
    const outcome = createDefaultConnectionPolicy({
      kindOf: () => {
        asked += 1;
        return "x";
      },
    }).evaluate({ ends: [end(a), end(b)] }, model.reader);
    expect(outcome.kind).toBe("reject");
    expect(asked).toBe(0);
  });
});
