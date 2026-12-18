/**
 * The key a verdict is cached under.
 *
 * It names the connection plan the base policy produced: the two ports and the
 * connection kind. The named choice of the original proposal is deliberately absent. It
 * only selects which plan the policy produces, so two proposals that lead to the same plan
 * share one verdict, and commit revalidation of the stored connection finds the verdict the
 * gesture obtained. The replaced connection is part of the key, because the answer differs:
 * the same two ports are a duplicate for a new connection and not for a reconnect of the
 * wire that already joins them.
 *
 * The ports are sorted, so a pair has one key in either drawn order; the validator must
 * therefore answer the same for both orders. IDs
 * contain no whitespace, which makes a space an unambiguous separator.
 */
import type { ConnectionPlan } from "./types.js";

export type VerdictKey = string;

export function verdictKey(
  plan: Pick<ConnectionPlan, "ends" | "connectionKind" | "replacing">,
): VerdictKey {
  const [a, b] = plan.ends;
  const [first, second] =
    a.port <= b.port ? [a.port, b.port] : [b.port, a.port];
  const base = `${first} ${second} ${plan.connectionKind}`;
  return plan.replacing === undefined ? base : `${base} ${plan.replacing}`;
}
