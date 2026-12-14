/**
 * The paste and duplicate planners.
 *
 * Paste validates the untrusted fragment (shape, limits, codecs), requires every node
 * type to be registered and creatable, gives every node, port and connection a fresh ID,
 * places the fragment, and builds one add-only patch. The command layer then dry-runs it
 * through the capability and connection-policy validators like any other command, so a
 * refusal there rejects the whole paste and changes nothing. Duplicate extracts a fragment
 * from the current graph and runs the very same steps, so the two cannot diverge. When the
 * backend names nodes, the same validation runs and then one create-fragment intent is built
 * instead of a patch (`plan-delegated.ts`); a duplicate is then handed over by ID
 * (`plan-delegated-duplicate.ts`) without any fragment.
 */
import { rejectionOf } from "../../base/result.js";
import type { PatchOp } from "../../data/patch/types.js";
import { frontZ } from "../../edit/commands/create-node.js";
import { ready, rejected, rejectedWith } from "../../edit/commands/ops.js";
import type {
  ExternalHandling,
  FragmentPlanners,
  Placement,
  PlanContext,
  PlannerFor,
  PlanResult,
} from "../../edit/commands/types.js";
import type {
  PayloadCodecRegistry,
  SnapshotLimits,
} from "../snapshot/snapshot-errors.js";
import { checkTypes } from "./check-types.js";
import { extractFragment } from "./extract.js";
import { readFragment } from "./fragment-text.js";
import { planDelegatedFragment } from "./plan-delegated.js";
import { planDelegatedDuplicate } from "./plan-delegated-duplicate.js";
import { planExternal } from "./plan-external.js";
import { allocateIds, placementDelta, remapRecords } from "./remap.js";

export interface FragmentPlannerOptions {
  readonly codecs?: PayloadCodecRegistry;
  /** Limits for pasted fragments. Defaults to `DEFAULT_SNAPSHOT_LIMITS`. */
  readonly limits?: Partial<SnapshotLimits>;
}

interface FragmentCommand {
  readonly fragment: unknown;
  readonly placement: Placement;
  readonly external?: ExternalHandling;
}

function planFragment(
  command: FragmentCommand,
  ctx: PlanContext,
  options: FragmentPlannerOptions,
  label: string,
): PlanResult {
  const read = readFragment(command.fragment, options);
  if (!read.ok) {
    const [first] = read.rejection;
    const more = read.rejection.length - 1;
    if (!first) return rejected("invalid-shape", "Fragment is invalid");
    return rejectedWith(
      rejectionOf(
        first.code,
        `${first.message}${first.path ? ` (at ${first.path})` : ""}${more > 0 ? `; ${more} more error${more > 1 ? "s" : ""}` : ""}`,
        first.entities,
      ),
    );
  }
  const { fragment, payloads } = read.value;
  const snapshot = fragment.fragment;
  if (snapshot.nodes.length === 0) {
    return rejected("empty-fragment", "The fragment holds no nodes");
  }
  const wrongType = checkTypes(snapshot.nodes, ctx);
  if (wrongType) return wrongType;
  if (ctx.delegation) {
    return planDelegatedFragment(
      read.value,
      placementDelta(command.placement, snapshot),
      command.external ?? "exclude",
      label,
      ctx.delegation.operationId(),
      ctx,
    );
  }

  const maps = allocateIds(snapshot, ctx.ids);
  const records = remapRecords(
    snapshot,
    payloads,
    maps,
    placementDelta(command.placement, snapshot),
    frontZ(ctx),
  );
  const ops: PatchOp[] = [
    ...records.groups.map(
      (record): PatchOp => ({ op: "add", entity: "group", record }),
    ),
    ...records.nodes.flatMap(({ node, ports }): PatchOp[] => [
      { op: "add", entity: "node", record: node },
      ...ports.map(
        (record): PatchOp => ({ op: "add", entity: "port", record }),
      ),
    ]),
    ...records.connections.map(
      (record): PatchOp => ({ op: "add", entity: "connection", record }),
    ),
  ];
  const external = planExternal(
    fragment.external,
    command.external ?? "exclude",
    maps,
    ops,
    ctx,
  );
  const plan = ready(label, [...ops, ...external.ops], ctx.ids);
  return plan.kind === "ready"
    ? { ...plan, effects: { ...plan.effects, excluded: external.excluded } }
    : plan;
}

export function createFragmentPlanners(
  options: FragmentPlannerOptions = {},
): FragmentPlanners {
  const paste: PlannerFor<"paste"> = (command, ctx) =>
    planFragment(command, ctx, options, "Paste");
  const duplicate: PlannerFor<"duplicate"> = (command, ctx) => {
    // The backend copies by ID: no fragment is built, encoded or validated.
    if (ctx.delegation)
      return planDelegatedDuplicate(command, ctx, ctx.delegation.operationId);
    const extracted = extractFragment(
      ctx.reader,
      {
        nodes: command.nodes,
        ...(command.groups ? { groups: command.groups } : {}),
      },
      options,
    );
    if (!extracted.ok) return rejectedWith(extracted.rejection);
    return planFragment(
      { ...command, fragment: extracted.value.fragment },
      ctx,
      options,
      "Duplicate",
    );
  };
  return { paste, duplicate };
}
