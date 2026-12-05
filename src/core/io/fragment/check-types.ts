/**
 * The type check shared by paste and duplicate: every node type must be registered and
 * creatable. Each offending type is named once, in the order the nodes list them.
 */
import {
  creationBlock,
  notCreatableMessage,
} from "../../edit/commands/create-node.js";
import { rejected } from "../../edit/commands/ops.js";
import type { PlanContext, PlanResult } from "../../edit/commands/types.js";

/** A rejection for unregistered or non-creatable types, or undefined when all are fine. */
export function checkTypes(
  nodes: readonly { readonly type: string }[],
  ctx: PlanContext,
): PlanResult | undefined {
  const types = [...new Set(nodes.map((n) => n.type))];
  const unknown = types.filter((t) => !ctx.registry.has(t));
  if (unknown.length > 0) {
    return rejected(
      "unknown-type",
      `Node type ${unknown.join(", ")} is not registered`,
      unknown,
    );
  }
  const fixed = types.filter((t) => creationBlock(t, ctx) !== undefined);
  if (fixed.length > 0) {
    // Named by the type when any type refuses itself; by the model otherwise.
    const byType = fixed.some((t) => creationBlock(t, ctx) === "type");
    return rejected(
      "not-creatable",
      notCreatableMessage(fixed, byType ? "type" : "model"),
      fixed,
    );
  }
  return undefined;
}
