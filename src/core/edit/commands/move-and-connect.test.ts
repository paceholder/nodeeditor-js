import { describe, expect, it } from "vitest";
import { rejectionOf } from "../../base/result.js";
import { createDefaultConnectionPolicy } from "../policy/default-policy.js";
import type { ConnectionPolicy } from "../policy/types.js";
import { end, type Made, make, makeModel } from "./test-kit.js";
import type { Command } from "./types.js";

type MoveAndConnect = Extract<Command, { kind: "moveAndConnect" }>;

/** Move `a` to (60, 0) and join the given ports of `a` and `b`. */
function command(
  a: Made,
  b: Made,
  pairs: readonly (readonly [number, number])[] = [[0, 0]],
): MoveAndConnect {
  return {
    kind: "moveAndConnect",
    moves: [{ node: a.node, position: { x: 60, y: 0 } }],
    connects: pairs.map(([i, j]) => ({ ends: [end(a, i), end(b, j)] })),
  };
}

describe("atomic commit of a move with its connections", () => {
  it("one patch holds the move and the new connection, and one undo reverts both", () => {
    const model = makeModel();
    const a = make(model, "source");
    const b = make(model, "sink", 100, 0);
    const planned = model.plan(command(a, b));
    if (planned.kind !== "ready") throw new Error(planned.kind);
    expect(planned.label).toBe("Move and connect");
    expect(planned.patch.ops.map((o) => `${o.op} ${o.entity}`)).toEqual([
      "update node",
      "add connection",
    ]);
    expect(planned.effects.updated.nodes).toEqual([a.node]);
    expect(planned.effects.created.connections).toHaveLength(1);

    const revision = model.revision();
    expect(model.execute(command(a, b)).status).toBe("accepted");
    expect(model.revision()).toBe(revision + 1);
    expect(model.reader.getNode(a.node)?.position).toEqual({ x: 60, y: 0 });
    expect(model.reader.connections()).toHaveLength(1);
    model.undo();
    expect(model.reader.getNode(a.node)?.position).toEqual({ x: 0, y: 0 });
    expect(model.reader.connections()).toEqual([]);
  });

  it("two accepted pairs add two connections in the same patch", () => {
    const model = makeModel();
    const a = make(model, "pipe");
    const b = make(model, "pipe", 100, 0);
    const planned = model.plan(
      command(a, b, [
        [0, 0],
        [1, 1],
      ]),
    );
    if (planned.kind !== "ready") throw new Error(planned.kind);
    expect(planned.effects.created.connections).toHaveLength(2);
    expect(new Set(planned.effects.created.connections).size).toBe(2);
    expect(
      model.execute(
        command(a, b, [
          [0, 0],
          [1, 1],
        ]),
      ).status,
    ).toBe("accepted");
    expect(model.reader.connections()).toHaveLength(2);
  });

  it("group changes of the drop are part of the same edit", () => {
    const model = makeModel();
    const a = make(model, "source");
    const b = make(model, "sink", 100, 0);
    model.groupNodes([b.node]);
    const group = model.reader.groups()[0]?.id;
    if (!group) throw new Error("no group");
    const result = model.execute({
      ...command(a, b),
      membership: [{ node: a.node, group }],
    });
    expect(result.status).toBe("accepted");
    expect(model.reader.getNode(a.node)?.group).toBe(group);
    model.undo();
    expect(model.reader.getNode(a.node)?.group).toBeUndefined();
    expect(model.reader.connections()).toEqual([]);
  });

  it("a position outside the supported world range rejects the whole command", () => {
    const model = makeModel();
    const a = make(model, "source");
    const b = make(model, "sink", 100, 0);
    const far: MoveAndConnect = {
      ...command(a, b),
      moves: [{ node: a.node, position: { x: 1e12, y: 0 } }],
    };
    expect(model.plan(far).kind).toBe("rejected");
    expect(model.execute(far).status).toBe("rejected");
    expect(model.reader.getNode(a.node)?.position).toEqual({ x: 0, y: 0 });
    expect(model.reader.connections()).toEqual([]);
  });
});

describe("one policy for all input routes", () => {
  it("a wrong type rejects the whole command and names the rejection", () => {
    const model = makeModel();
    const a = make(model, "pipe");
    const b = make(model, "shaft", 100, 0);
    const planned = model.plan(command(a, b));
    if (planned.kind !== "rejected") throw new Error(planned.kind);
    expect(planned.rejection.code).toBe("type-mismatch");
    expect(planned).not.toHaveProperty("patch");
    expect(model.execute(command(a, b)).status).toBe("rejected");
    expect(model.reader.getNode(a.node)?.position).toEqual({ x: 0, y: 0 });
  });

  it("one rejected pair rejects the accepted one and the move with it", () => {
    const model = makeModel();
    const a = make(model, "pipe");
    const b = make(model, "pipe", 100, 0);
    model.connect(end(a, 1), end(b, 1));
    const both = command(a, b, [
      [0, 0],
      [1, 1],
    ]);
    const result = model.execute(both);
    if (result.status !== "rejected") throw new Error(result.status);
    expect(result.rejection.code).toBe("duplicate-connection");
    expect(model.reader.connections()).toHaveLength(1);
    expect(model.reader.getNode(a.node)?.position).toEqual({ x: 0, y: 0 });
  });

  it("two pairs cannot share the last place of a port, though each alone fits", () => {
    const model = makeModel();
    const a = make(model, "source");
    const other = make(model, "source", 0, 50);
    const sink = make(model, "sink", 100, 0);
    const result = model.plan({
      kind: "moveAndConnect",
      moves: [{ node: sink.node, position: { x: 40, y: 0 } }],
      connects: [
        { ends: [end(sink), end(a)] },
        { ends: [end(sink), end(other)] },
      ],
    });
    if (result.kind !== "rejected") throw new Error(result.kind);
    expect(result.rejection.code).toBe("capacity-exhausted");
  });

  it("execute and can agree", () => {
    const model = makeModel();
    const a = make(model, "source");
    const b = make(model, "sink", 100, 0);
    const c = make(model, "pipe", 200, 0);
    for (const cmd of [command(a, b), command(c, b)]) {
      const can = model.can(cmd).available;
      expect(model.execute(cmd).status === "accepted").toBe(can);
    }
  });

  it("a pair that needs a choice returns the choice and commits nothing", () => {
    const base = createDefaultConnectionPolicy();
    const asking: ConnectionPolicy = {
      evaluate(proposal, graph) {
        const outcome = base.evaluate(proposal, graph);
        const kind = proposal.choice ?? proposal.kind;
        if (outcome.kind !== "accept") return outcome;
        return kind === undefined
          ? {
              kind: "choice",
              alternatives: ["fast", "slow"].map((key) => ({
                ...outcome.plan,
                connectionKind: key,
                key,
              })),
            }
          : { kind: "accept", plan: { ...outcome.plan, connectionKind: kind } };
      },
    };
    const model = makeModel({ connectionPolicy: asking });
    const a = make(model, "source");
    const b = make(model, "sink", 100, 0);
    const result = model.execute(command(a, b));
    if (result.status !== "choice-required") throw new Error(result.status);
    expect(result.alternatives.map((x) => x.key)).toEqual(["fast", "slow"]);
    expect(model.reader.connections()).toEqual([]);
    const chosen = model.execute({
      ...command(a, b),
      connects: [{ ends: [end(a), end(b)], choice: "slow" }],
    });
    expect(chosen.status).toBe("accepted");
    expect(model.reader.connections()[0]?.kind).toBe("slow");
  });
});

describe("pending validation of a move with its connections", () => {
  const pairs = [
    [0, 0],
    [1, 1],
  ] as const;

  it("is returned unverified, lists every pair without a verdict and commits nothing; the repeat connects", async () => {
    const model = makeModel({
      connectionValidator: async () => ({ valid: true }),
    });
    const a = make(model, "pipe");
    const b = make(model, "pipe", 100, 0);
    const first = model.execute(command(a, b, pairs));
    if (first.status !== "unverified") throw new Error(first.status);
    expect(first.missing).toHaveLength(2);
    expect(model.reader.getNode(a.node)?.position).toEqual({ x: 0, y: 0 });
    expect(model.reader.connections()).toEqual([]);
    await model.verifyConnections(first.missing);
    expect(model.execute(command(a, b, pairs)).status).toBe("accepted");
    expect(model.reader.connections()).toHaveLength(2);
  });

  it("a rejected verdict rejects the whole command", async () => {
    const rejection = rejectionOf("type-mismatch", "Not these two");
    const model = makeModel({
      connectionValidator: async () => ({ valid: false, rejection }),
    });
    const a = make(model, "pipe");
    const b = make(model, "pipe", 100, 0);
    const first = model.execute(command(a, b));
    if (first.status !== "unverified") throw new Error(first.status);
    await model.verifyConnections(first.missing);
    const again = model.execute(command(a, b));
    if (again.status !== "rejected") throw new Error(again.status);
    expect(again.rejection.message).toBe("Not these two");
    expect(model.reader.getNode(a.node)?.position).toEqual({ x: 0, y: 0 });
  });
});
