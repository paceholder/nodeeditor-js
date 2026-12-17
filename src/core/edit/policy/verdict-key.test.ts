import { describe, expect, it } from "vitest";
import { end, make, makeModel } from "../commands/test-kit.js";
import { createDefaultConnectionPolicy } from "./default-policy.js";
import type {
  ConnectionPlan,
  ConnectionPolicy,
  ConnectionProposal,
} from "./types.js";
import { verdictKey } from "./verdict-key.js";

function planOf(
  policy: ConnectionPolicy,
  proposal: ConnectionProposal,
  model: ReturnType<typeof makeModel>,
): ConnectionPlan {
  const outcome = policy.evaluate(proposal, model.reader);
  if (outcome.kind !== "accept")
    throw new Error(`not accepted: ${outcome.kind}`);
  return outcome.plan;
}

describe("verdict key", () => {
  it("is one key for the same normalized plan, however it was drawn", () => {
    const model = makeModel();
    const policy = createDefaultConnectionPolicy();
    const src = make(model, "source");
    const dst = make(model, "sink");
    const drawnForward = planOf(policy, { ends: [end(src), end(dst)] }, model);
    const drawnBackward = planOf(policy, { ends: [end(dst), end(src)] }, model);
    expect(verdictKey(drawnBackward)).toBe(verdictKey(drawnForward));
  });

  it("is one key for an undirected pair in either drawn order", () => {
    const model = makeModel();
    const policy = createDefaultConnectionPolicy();
    const a = make(model, "pipe");
    const b = make(model, "pipe", 100, 0);
    const ab = planOf(policy, { ends: [end(a), end(b)] }, model);
    const ba = planOf(policy, { ends: [end(b), end(a)] }, model);
    expect(ab.ends[0].port).not.toBe(ba.ends[0].port);
    expect(verdictKey(ab)).toBe(verdictKey(ba));
  });

  it("differs for another kind or other ports", () => {
    const model = makeModel();
    const policy = createDefaultConnectionPolicy();
    const a = make(model, "pipe");
    const b = make(model, "pipe", 100, 0);
    const base = planOf(policy, { ends: [end(a, 0), end(b, 0)] }, model);
    const otherKind = planOf(
      policy,
      { ends: [end(a, 0), end(b, 0)], kind: "flow" },
      model,
    );
    const otherPorts = planOf(policy, { ends: [end(a, 1), end(b, 0)] }, model);
    expect(verdictKey(otherKind)).not.toBe(verdictKey(base));
    expect(verdictKey(otherPorts)).not.toBe(verdictKey(base));
  });

  it("tells a reconnect of a connection from a new connection on the same ports", () => {
    const model = makeModel();
    const base = createDefaultConnectionPolicy();
    const src = make(model, "source");
    const dst = make(model, "sink");
    const plain = planOf(base, { ends: [end(src), end(dst)] }, model);
    expect(model.connect(end(src), end(dst)).status).toBe("accepted");
    const existing = model.reader.connections()[0];
    if (!existing) throw new Error("no connection");
    const replacing = { ...plain, replacing: existing.id };
    expect(verdictKey(replacing)).not.toBe(verdictKey(plain));
    expect(verdictKey({ ...plain, replacing: existing.id })).toBe(
      verdictKey(replacing),
    );
  });

  it("ignores the named choice that led to the plan", () => {
    const model = makeModel();
    const base = createDefaultConnectionPolicy();
    const src = make(model, "source");
    const dst = make(model, "sink");
    const choosing: ConnectionPolicy = {
      evaluate(proposal, graph) {
        const outcome = base.evaluate({ ends: proposal.ends }, graph);
        if (outcome.kind !== "accept") return outcome;
        if (proposal.choice === undefined) {
          return {
            kind: "choice",
            alternatives: [{ key: "only", ...outcome.plan }],
          };
        }
        return outcome;
      },
    };
    const offered = choosing.evaluate(
      { ends: [end(src), end(dst)] },
      model.reader,
    );
    expect(offered.kind).toBe("choice");
    const chosen = planOf(
      choosing,
      { ends: [end(src), end(dst)], choice: "only" },
      model,
    );
    if (offered.kind !== "choice") return;
    const alternative = offered.alternatives[0];
    if (!alternative) throw new Error("no alternative");
    expect(verdictKey(alternative)).toBe(verdictKey(chosen));
  });
});
