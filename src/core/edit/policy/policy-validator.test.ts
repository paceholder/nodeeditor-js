import { describe, expect, it } from "vitest";
import { connectionId } from "../../base/ids/ids.js";
import { end, make, makeModel } from "../commands/test-kit.js";
import { createDefaultConnectionPolicy } from "./default-policy.js";
import type { ConnectionPolicy, PolicyOutcome } from "./types.js";

describe("one policy for all input routes", () => {
  it("rejects a raw patch adding an invalid connection with the policy's reason", () => {
    const model = makeModel();
    const a = make(model, "shaft");
    const b = make(model, "pipe");
    const viaCommand = model.connect(end(a), end(b));
    const viaPatch = model.submit({
      ops: [
        {
          op: "add",
          entity: "connection",
          record: {
            id: connectionId("c9"),
            kind: "default",
            ends: [end(a), end(b)],
          },
        },
      ],
    });
    expect(viaPatch.status).toBe("rejected");
    if (viaPatch.status === "rejected" && viaCommand.status === "rejected") {
      expect(viaPatch.rejection.code).toBe("type-mismatch");
      expect(viaPatch.rejection.code).toBe(viaCommand.rejection.code);
    }
    expect(model.reader.connections()).toEqual([]);
  });

  it("accepts a raw connection in either order of its ends", () => {
    const model = makeModel();
    const src = make(model, "source");
    const dst = make(model, "sink");
    const result = model.submit({
      ops: [
        {
          op: "add",
          entity: "connection",
          record: {
            id: connectionId("c9"),
            kind: "default",
            ends: [end(dst), end(src)],
          },
        },
      ],
    });
    expect(result.status).toBe("accepted");
    expect(model.reader.connections()[0]?.ends[0]).toEqual(end(dst));
  });

  it("revalidates connections when a port type changes", () => {
    const model = makeModel();
    const s1 = make(model, "shaft");
    const s2 = make(model, "shaft");
    model.connect(end(s1), end(s2));
    const port = s1.ports[0];
    if (!port) throw new Error("setup");
    const result = model.submit({
      ops: [
        {
          op: "update",
          entity: "port",
          id: port,
          fields: { type: { old: "mechanical", new: "thermal" } },
        },
      ],
    });
    expect(result.status).toBe("rejected");
    if (result.status === "rejected")
      expect(result.rejection.code).toBe("type-mismatch");
  });
});

describe("commit-time revalidation", () => {
  it("rejects a stale plan whose target was filled meanwhile", () => {
    const model = makeModel();
    const a = make(model, "source");
    const b = make(model, "source");
    const dst = make(model, "sink");
    const plan = model.plan({ kind: "connect", ends: [end(a), end(dst)] });
    expect(plan.kind).toBe("ready");
    // Another edit fills the input first (a different connection ID, as a second client would).
    const filler = model.submit({
      ops: [
        {
          op: "add",
          entity: "connection",
          record: {
            id: connectionId("c50"),
            kind: "default",
            ends: [end(b), end(dst)],
          },
        },
      ],
    });
    expect(filler.status).toBe("accepted");
    if (plan.kind !== "ready") return;
    const stale = model.submit(plan.patch);
    expect(stale.status).toBe("rejected");
    if (stale.status === "rejected")
      expect(stale.rejection.code).toBe("capacity-exhausted");
    expect(model.reader.connections()).toHaveLength(1);
  });
});

describe("app policy", () => {
  it("accepts signal to hydraulic when the app policy says so", () => {
    const fallback = createDefaultConnectionPolicy();
    const policy: ConnectionPolicy = {
      evaluate(p, graph) {
        const a = graph.getPort(p.ends[0].port);
        const b = graph.getPort(p.ends[1].port);
        if (a?.type === "signal" && b?.type === "hydraulic") {
          return {
            kind: "accept",
            plan: {
              ends: p.ends,
              connectionKind: "default",
              auxiliary: [],
            },
          };
        }
        return fallback.evaluate(p, graph);
      },
    };
    const strict = makeModel();
    const s0 = make(strict, "source");
    const h0 = make(strict, "pipe");
    expect(strict.connect(end(s0), end(h0)).status).toBe("rejected");

    const model = makeModel({ connectionPolicy: policy });
    const src = make(model, "source");
    const pipe = make(model, "pipe");
    expect(model.connect(end(src), end(pipe)).status).toBe("accepted");
  });
});

describe("structured policy outcomes", () => {
  const plan = (n: number) => ({
    ends: [
      { node: `n${n}`, port: `p${n}` } as never,
      { node: "n9", port: "p9" } as never,
    ] as const,
    connectionKind: "default",
    auxiliary: [],
  });
  const fixed = (outcome: PolicyOutcome): ConnectionPolicy => ({
    evaluate: () => outcome,
  });

  it("choice yields choice-required with alternatives and changes nothing", () => {
    const model = makeModel({
      connectionPolicy: fixed({
        kind: "choice",
        alternatives: [
          { ...plan(1), key: "one" },
          { ...plan(2), key: "two", label: "Second" },
        ],
      }),
    });
    const a = make(model, "source");
    const b = make(model, "sink");
    const result = model.connect(end(a), end(b));
    expect(result.status).toBe("choice-required");
    if (result.status === "choice-required")
      expect(result.alternatives.map(({ key, label }) => [key, label])).toEqual(
        [
          ["one", "n1.p1 to n9.p9"],
          ["two", "Second"],
        ],
      );
    expect(model.reader.connections()).toEqual([]);
  });

  it("pending yields unverified and is never treated as accepted", () => {
    const model = makeModel({
      connectionPolicy: fixed({ kind: "pending", reason: "validator offline" }),
    });
    const a = make(model, "source");
    const b = make(model, "sink");
    const result = model.connect(end(a), end(b));
    expect(result).toEqual({
      status: "unverified",
      reason: "validator offline",
      missing: [{ ends: [end(a), end(b)], kind: "default" }],
    });
    expect(model.reader.connections()).toEqual([]);
  });

  it("a raw patch hitting choice or pending is rejected at commit", () => {
    for (const [outcome, code] of [
      [{ kind: "choice", alternatives: [] }, "choice-required"],
      [{ kind: "pending", reason: "wait" }, "pending-validation"],
    ] as const) {
      const model = makeModel({ connectionPolicy: fixed(outcome) });
      const a = make(model, "source");
      const b = make(model, "sink");
      const result = model.submit({
        ops: [
          {
            op: "add",
            entity: "connection",
            record: {
              id: connectionId("c9"),
              kind: "default",
              ends: [end(a), end(b)],
            },
          },
        ],
      });
      expect(result.status).toBe("rejected");
      if (result.status === "rejected")
        expect(result.rejection.code).toBe(code);
    }
  });
});
