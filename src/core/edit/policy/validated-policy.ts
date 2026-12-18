/**
 * The policy wrapper that reads the verdict cache.
 *
 * The base policy keeps the cheap structural rules (types, duplicates, capacity) and answers
 * first. Only a structurally acceptable plan reaches the cache: a current valid verdict
 * returns the base outcome, a current invalid one rejects with the validator's reason, and
 * anything else is `pending`. Reading is all this does. It never starts a request, so
 * evaluating, `can`, availability checks, dry runs and undo never reach the network.
 */
import type { ConnectionPolicy } from "./types.js";
import type { VerdictCache } from "./verdict-cache.js";

export function createValidatedPolicy(
  base: ConnectionPolicy,
  cache: Pick<VerdictCache, "lookup">,
): ConnectionPolicy {
  return {
    evaluate(proposal, graph) {
      const outcome = base.evaluate(proposal, graph);
      if (outcome.kind !== "accept") return outcome;
      // The reconnect is part of what the validator is asked, so the plan carries it.
      const plan =
        proposal.replacing === undefined
          ? outcome.plan
          : { ...outcome.plan, replacing: proposal.replacing };
      const found = cache.lookup(plan);
      switch (found.kind) {
        case "valid":
          return { kind: "accept", plan };
        case "invalid":
          return { kind: "reject", rejection: found.rejection };
        case "pending":
        case "unknown":
          return {
            kind: "pending",
            reason: "Waiting for the connection to be validated",
            plan,
          };
      }
    },
  };
}
