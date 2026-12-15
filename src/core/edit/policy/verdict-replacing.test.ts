import { describe, expect, it } from "vitest";
import { end, make, makeModel } from "../commands/test-kit.js";
import { createDefaultConnectionPolicy } from "./default-policy.js";
import { createValidatedPolicy } from "./validated-policy.js";
import { createVerdictCache } from "./verdict-cache.js";
import type { VerdictProposal } from "./verdict-types.js";

function setup() {
  const asked: VerdictProposal[] = [];
  const cache = createVerdictCache({
    validator: async ({ proposal }) => {
      asked.push(proposal);
      return { valid: true };
    },
    revision: () => 1,
  });
  const policy = createValidatedPolicy(createDefaultConnectionPolicy(), cache);
  const model = makeModel({ connectionPolicy: policy });
  return { asked, cache, policy, model };
}

async function connected() {
  const world = setup();
  const src = make(world.model, "source");
  const dst = make(world.model, "sink");
  const other = make(world.model, "sink");
  const pending = world.policy.evaluate(
    { from: end(src), to: end(dst) },
    world.model.reader,
  );
  if (pending.kind !== "pending" || !pending.plan) throw new Error("no plan");
  await world.cache.request(pending.plan);
  expect(world.model.connect(end(src), end(dst)).status).toBe("accepted");
  const existing = world.model.reader.connections()[0];
  if (!existing) throw new Error("no connection");
  world.asked.length = 0;
  return { ...world, src, dst, other, existing };
}

describe("the validator sees the replaced connection", () => {
  it("a reconnect reaches the validator with the ID of the connection it replaces", async () => {
    const { asked, cache, policy, model, src, dst, existing } =
      await connected();
    const outcome = policy.evaluate(
      { from: end(src), to: end(dst), replacing: existing.id },
      model.reader,
    );
    if (outcome.kind !== "pending" || !outcome.plan) throw new Error("no plan");
    await cache.request(outcome.plan);
    expect(asked).toHaveLength(1);
    expect(asked[0]?.replacing).toBe(existing.id);
  });

  it("a new connection carries no replaced connection", async () => {
    const { asked, cache, policy, model, src, other } = await connected();
    const outcome = policy.evaluate(
      { from: end(src), to: end(other) },
      model.reader,
    );
    if (outcome.kind !== "pending" || !outcome.plan) throw new Error("no plan");
    await cache.request(outcome.plan);
    expect(asked).toHaveLength(1);
    expect(asked[0]).not.toHaveProperty("replacing");
  });

  it("a verdict for a reconnect is never used for a plan without the replaced connection", async () => {
    const { cache, policy, model, src, other, existing } = await connected();
    const moved = policy.evaluate(
      { from: end(src), to: end(other), replacing: existing.id },
      model.reader,
    );
    if (moved.kind !== "pending" || !moved.plan) throw new Error("no plan");
    await cache.request(moved.plan);
    expect(cache.lookup(moved.plan).kind).toBe("valid");
    const { replacing: _replacing, ...asNew } = moved.plan;
    expect(cache.lookup(asNew).kind).not.toBe("valid");
  });

  it("the commit of a reconnect finds the verdict of the gesture and asks the validator once", async () => {
    const { asked, cache, policy, model, src, other, existing } =
      await connected();
    const outcome = policy.evaluate(
      { from: end(src), to: end(other), replacing: existing.id },
      model.reader,
    );
    if (outcome.kind !== "pending" || !outcome.plan) throw new Error("no plan");
    await cache.request(outcome.plan);
    expect(asked).toHaveLength(1);
    const plan = model.plan({
      kind: "reconnect",
      connection: existing.id,
      end: "to",
      target: end(other),
    });
    if (plan.kind !== "ready") throw new Error(`not ready: ${plan.kind}`);
    expect(model.submit(plan.patch).status).toBe("accepted");
    expect(model.reader.getConnection(existing.id)?.to.node).toBe(
      end(other).node,
    );
    expect(asked).toHaveLength(1);
  });
});
