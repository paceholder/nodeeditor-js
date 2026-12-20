/**
 * What the connection policy says about the pairs of ports a snapped move brings together.
 * The answers come from the model's planner through the tool context, which caches them per
 * pair until the model changes or a verdict arrives. A pair that is accepted alone is also
 * planned together with the pairs the same release will connect, so two pairs cannot both
 * count on the last place of a port.
 */
import type { Endpoint, PortId } from "../../../core/index.js";
import type { HeldPair } from "../../render/paint/previews/preview-types.js";
import type { CoincidingPair } from "../snapping/port-candidates.js";
import { evaluationOf } from "./connect-evaluation.js";
import type { ToolContext, ToolEffect } from "./tool-types.js";

/**
 * Every pair with its answer, in the order given, next to the pairs already `joined` by this
 * drag; a pair with a missing port is left out.
 */
export function evaluatePairs(
  pairs: readonly CoincidingPair[],
  ctx: Pick<ToolContext, "reader" | "evaluateConnection" | "plan">,
  joined: readonly HeldPair[] = [],
): readonly HeldPair[] {
  const accepted = joined.map(connectOf);
  const end = (port: PortId) => {
    const node = ctx.reader.getPort(port)?.node;
    return node === undefined ? undefined : { node, port };
  };
  return pairs.flatMap(({ moving: from, target: to, position }) => {
    const moving = end(from);
    const target = end(to);
    if (!moving || !target) return [];
    const pair = { moving, target, position };
    const alone = ctx.evaluateConnection(moving, target);
    if (alone.state !== "compatible") return [{ ...pair, evaluation: alone }];
    const connects = [...accepted, connectOf(pair)];
    if (connects.length > 1) {
      const plan = ctx.plan({ kind: "moveAndConnect", moves: [], connects });
      if (plan.kind !== "ready")
        return [
          { ...pair, evaluation: evaluationOf(plan, target, ctx.reader) },
        ];
    }
    accepted.push(connectOf(pair));
    return [{ ...pair, evaluation: alone }];
  });
}

/**
 * Whether the two ports are connected to each other already. Such a pair has nothing to join:
 * it is no candidate, whatever the policy says about a second connection.
 */
export function alreadyConnected(
  { moving, target }: CoincidingPair,
  ctx: Pick<ToolContext, "reader">,
): boolean {
  return ctx.reader
    .connectionsOfPort(moving)
    .some(({ ends }) => ends.some((e) => e.port === target));
}

/** The connection a pair becomes, as `moveAndConnect` takes it. */
export function connectOf({
  moving,
  target,
}: Pick<HeldPair, "moving" | "target">): {
  readonly ends: readonly [Endpoint, Endpoint];
} {
  return { ends: [moving, target] };
}

/** Asks the validator about the pairs without a verdict, all of them in one request. */
export function askAbout(pairs: readonly HeldPair[]): readonly ToolEffect[] {
  const waiting = pairs.filter((p) => p.evaluation.state === "pending");
  return waiting.length === 0
    ? []
    : [
        {
          type: "request-verdicts",
          pairs: waiting.map(({ moving, target }) => ({
            source: moving,
            target,
          })),
        },
      ];
}
