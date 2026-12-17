/** connect, reconnect and disconnect planners. */
import type { Endpoint } from "../../data/model/records.js";
import type { PatchOp } from "../../data/patch/types.js";
import type { ConnectionProposal, PolicyOutcome } from "../policy/types.js";
import {
  present,
  ready,
  rejected,
  rejectedWith,
  removeConnectionOp,
  unknownEntity,
} from "./ops.js";
import type { PlanContext, PlannerFor, PlanResult } from "./types.js";

/** Describe a plan in a short human-readable form for choice alternatives. */
function describe([first, second]: readonly [Endpoint, Endpoint]): string {
  return `${first.node}.${first.port} to ${second.node}.${second.port}`;
}

function nonAccept(
  outcome: Exclude<PolicyOutcome, { kind: "accept" }>,
  proposal: ConnectionProposal,
): PlanResult {
  switch (outcome.kind) {
    case "reject":
      return rejectedWith(outcome.rejection);
    case "pending": {
      // What the validator is asked includes the connection a reconnect replaces.
      const replacing = outcome.plan?.replacing ?? proposal.replacing;
      const named = replacing === undefined ? {} : { replacing };
      return {
        kind: "pending",
        reason: outcome.reason,
        missing: [
          outcome.plan
            ? {
                ends: outcome.plan.ends,
                kind: outcome.plan.connectionKind,
                ...named,
              }
            : {
                ends: proposal.ends,
                kind: proposal.kind ?? "default",
                ...named,
              },
        ],
      };
    }
    case "choice":
      return {
        kind: "choice",
        alternatives: outcome.alternatives.map(({ key, label, ...plan }) => ({
          key,
          label: label ?? describe(plan.ends),
          plan,
        })),
      };
  }
}

export const planConnect: PlannerFor<"connect"> = (command, ctx) => {
  const proposal: ConnectionProposal = {
    ends: command.ends,
    ...(command.connectionKind === undefined
      ? {}
      : { kind: command.connectionKind }),
    ...(command.choice === undefined ? {} : { choice: command.choice }),
  };
  const outcome = ctx.policy.evaluate(proposal, ctx.reader);
  // A named alternative must resolve; asking again would loop.
  if (outcome.kind === "choice" && command.choice !== undefined) {
    return rejected(
      "choice-required",
      `The policy did not resolve the chosen alternative "${command.choice}"`,
    );
  }
  if (outcome.kind !== "accept") return nonAccept(outcome, proposal);
  const { plan } = outcome;
  const ops: PatchOp[] = [
    ...plan.auxiliary,
    {
      op: "add",
      entity: "connection",
      record: {
        id: ctx.ids.connection(),
        kind: plan.connectionKind,
        ends: plan.ends,
      },
    },
  ];
  return ready("Connect", ops, ctx.ids);
};

/** Move one end of an existing connection; the connection keeps its ID. */
export const planReconnect: PlannerFor<"reconnect"> = (command, ctx) => {
  const existing = ctx.reader.getConnection(command.connection);
  if (!existing) return unknownEntity(command.connection);
  const proposal: ConnectionProposal = {
    ends:
      command.end === "first"
        ? [command.target, existing.ends[1]]
        : [existing.ends[0], command.target],
    kind: existing.kind,
    replacing: existing.id,
  };
  const outcome = ctx.policy.evaluate(proposal, ctx.reader);
  if (outcome.kind !== "accept") return nonAccept(outcome, proposal);
  const { plan } = outcome;
  const fields: Extract<
    PatchOp,
    { op: "update"; entity: "connection" }
  >["fields"] = {
    ...(plan.ends[0].port === existing.ends[0].port &&
    plan.ends[1].port === existing.ends[1].port
      ? {}
      : { ends: { old: existing.ends, new: plan.ends } }),
    ...(plan.connectionKind === existing.kind
      ? {}
      : { kind: { old: existing.kind, new: plan.connectionKind } }),
  };
  const ops: PatchOp[] = [
    ...plan.auxiliary,
    ...(Object.keys(fields).length === 0
      ? []
      : [
          {
            op: "update",
            entity: "connection",
            id: existing.id,
            fields,
          } as const,
        ]),
  ];
  return ready("Reconnect", ops, ctx.ids);
};

export const planDisconnect: PlannerFor<"disconnect"> = (
  command,
  ctx: PlanContext,
) => {
  if (!ctx.reader.getConnection(command.connection)) {
    return unknownEntity(command.connection);
  }
  return ready(
    "Disconnect",
    present([removeConnectionOp(ctx.reader, command.connection)]),
    ctx.ids,
  );
};
