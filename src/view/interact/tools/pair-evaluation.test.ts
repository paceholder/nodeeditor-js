import { describe, expect, it } from "vitest";
import {
  type ConnectionPolicy,
  createDefaultConnectionPolicy,
  type PortId,
  portId,
} from "../../../core/index.js";
import { buildModel } from "../../../core/space/scene/scene-fixtures.js";
import { coincidingPairs, type SnapPort } from "../snapping/port-candidates.js";
import { evaluationOf } from "./connect-evaluation.js";
import { evaluatePairs } from "./pair-evaluation.js";

const port = (id: string, y: number): SnapPort => ({
  port: portId(id),
  position: { x: 0, y },
  normal: { x: 1, y: 0 },
  orientation: undefined,
});

const ids = ["1", "2", "3", "4"];

function setup() {
  const model = buildModel(
    [
      { id: "m", x: 0, y: 0, ports: ids.map((i) => ({ id: `m${i}` })) },
      {
        id: "t",
        x: 100,
        y: 0,
        ports: ids.map((i) => ({
          id: `t${i}`,
          ...(i === "4" && { limit: 1 }),
        })),
      },
      { id: "o", x: 0, y: 100, ports: [{ id: "o1" }] },
    ],
    [["w", "o", "o1", "t", "t4"]],
  );
  const base = createDefaultConnectionPolicy({
    compatible: (a, b) => ([a, b].some((p) => p.id === "t3") ? "no" : true),
  });
  const policy: ConnectionPolicy = {
    evaluate: (p, g) =>
      p.ends.some((e) => e.port === "t2")
        ? { kind: "pending", reason: "asking" }
        : base.evaluate(p, g),
  };
  let asked = 0;
  const ctx = {
    reader: model.reader,
    plan: model.plan,
    evaluateConnection: ((first, second) => {
      asked++;
      const o = policy.evaluate({ ends: [first, second] }, model.reader);
      return evaluationOf(
        o.kind === "reject"
          ? { kind: "rejected", rejection: o.rejection }
          : o.kind === "pending"
            ? { kind: "pending", reason: o.reason, missing: [] }
            : {
                kind: "ready",
                patch: { ops: [] },
                label: "",
                effects: {} as never,
              },
        second,
        model.reader,
      );
    }) as Parameters<typeof evaluatePairs>[1]["evaluateConnection"],
  };
  return { ctx, asked: () => asked };
}

const pairsOf = (moved: string[], targets: string[]) =>
  coincidingPairs(
    moved.map((i) => port(`m${i}`, Number(i))),
    targets.map((i) => port(`t${i}`, Number(i))),
    { x: 0, y: 0 },
    0.1,
  );

describe("connecting several pairs: every pair has its own answer", () => {
  it("accepted, pending, rejected and occupied pairs map to the connect tool's target states, with reasons", () => {
    const { ctx } = setup();
    const out = evaluatePairs(pairsOf(ids, ids), ctx);
    expect(out.map((p) => [p.target.port, p.evaluation.state])).toEqual([
      ["t1", "compatible"],
      ["t2", "pending"],
      ["t3", "incompatible"],
      ["t4", "occupied"],
    ]);
    expect(out[0]?.moving).toEqual({ node: "m", port: "m1" });
    expect(out[2]?.evaluation.reason).toContain("no");
    expect(out[3]?.evaluation.code).toBe("capacity-exhausted");
  });

  it("is the same for any order of the ports", () => {
    const { ctx } = setup();
    expect(
      evaluatePairs(pairsOf(["3", "1", "4", "2"], ["2", "4", "1", "3"]), ctx),
    ).toEqual(evaluatePairs(pairsOf(ids, ids), ctx));
  });

  it("leaves out a pair whose port no longer exists", () => {
    const { ctx, asked } = setup();
    const gone = [
      {
        moving: "m1" as PortId,
        target: "zz" as PortId,
        position: { x: 0, y: 0 },
      },
    ];
    expect(evaluatePairs(gone, ctx)).toEqual([]);
    expect(asked()).toBe(0);
  });
});
