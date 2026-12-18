/**
 * Built-in editor commands (D9): edit.delete, history.undo/redo,
 * selection.selectAll/clear, nodes.nudge, route.reset, nodes.rotate/mirror, group.create/ungroup/rename,
 * the view.* commands, and
 * edit.copy/cut/paste/duplicate when a clipboard service is given. Each is a thin wrapper
 * over the model's command API or the view-local services, so a shortcut and an API call
 * produce identical patches on equal models.
 */

import {
  type Availability,
  type Command,
  type ConnectionId,
  err,
  type NodeId,
  ok,
  type Rejection,
  rejectionOf,
} from "../../../core/index.js";
import { deepFreeze } from "../../platform/deep-freeze.js";
import {
  CLIPBOARD_COMMAND_IDS,
  registerClipboardCommands,
} from "../clipboard/clipboard-commands.js";
import type { ClipboardService } from "../clipboard/clipboard-service.js";
import { nodesToMove } from "../selection/moved-nodes.js";
import {
  connectionKey,
  groupKey,
  nodeKey,
} from "../selection/selection-model.js";
import { capabilityProbe } from "../tools/tool-context.js";
import {
  type CommandContext,
  type CommandOutcome,
  type CommandRegistry,
  type EditorCommand,
  outcomeOf,
} from "./command-registry.js";
import type { EditableModel } from "./editable-model.js";
import { GROUP_COMMAND_IDS, registerGroupCommands } from "./group-commands.js";
import {
  registerTransformCommands,
  TRANSFORM_COMMAND_IDS,
} from "./transform-commands.js";
import { DEFAULT_ZOOM_STEP } from "./zoom-commands.js";

export interface NudgeArgs {
  /** World units. */
  readonly dx: number;
  readonly dy: number;
}

export const COMMAND_IDS = deepFreeze({
  delete: "edit.delete",
  undo: "history.undo",
  redo: "history.redo",
  selectAll: "selection.selectAll",
  clearSelection: "selection.clear",
  nudge: "nodes.nudge",
  resetRoute: "route.reset",
  ...TRANSFORM_COMMAND_IDS,
  ...GROUP_COMMAND_IDS,
  fitAll: "view.fitAll",
  zoomIn: "view.zoomIn",
  zoomOut: "view.zoomOut",
  fitSelection: "view.fitSelection",
  resetView: "view.resetView",
  reveal: "view.reveal",
  ...CLIPBOARD_COMMAND_IDS,
} as const);

interface Refusal {
  readonly available: false;
  readonly rejection: Rejection;
}

const refusal = (message: string, ids: readonly string[] = []): Refusal => ({
  available: false,
  rejection: rejectionOf("unknown-entity", message, ids),
});

const READ_ONLY: Refusal = refusal("The view has no editable model");
const MODEL_MISSING = rejectionOf("unknown-entity", "The view has no model");
const OK: Availability = { available: true };

/** A command that is one model command; availability is the model's own dry run. */
function modelEdit<A>(
  id: string,
  plan: (
    ctx: CommandContext,
    args: A,
    model: EditableModel,
  ) => Command | Refusal,
): EditorCommand<A> {
  const resolve = (ctx: CommandContext, args: A) =>
    ctx.model ? plan(ctx, args, ctx.model) : READ_ONLY;
  return {
    id,
    labelKey: `command.${id}`,
    availability(args, ctx) {
      const r = resolve(ctx, args);
      return "available" in r ? r : (ctx.model?.can(r) ?? READ_ONLY);
    },
    run(args, ctx) {
      const r = resolve(ctx, args);
      if ("available" in r) {
        return err(r.rejection);
      }
      return ctx.model
        ? outcomeOf(ctx.model.execute(r))
        : err(READ_ONLY.rejection);
    },
  };
}

function planDelete(ctx: CommandContext): Command | Refusal {
  const nodes = ctx.selection.nodeIds();
  const connections = ctx.selection.connectionIds();
  // A selected group loses its frame only; its nodes go when they are selected too.
  const groups = ctx.selection.groupIds();
  if (nodes.length + connections.length + groups.length === 0)
    return refusal("Nothing is selected");
  return {
    kind: "deleteEntities",
    nodes,
    connections,
    ...(groups.length > 0 ? { groups } : {}),
  };
}

function planNudge(
  ctx: CommandContext,
  args: NudgeArgs,
  model: EditableModel,
): Command | Refusal {
  if (!Number.isFinite(args?.dx) || !Number.isFinite(args?.dy)) {
    return refusal("nodes.nudge needs finite dx and dy");
  }
  const can = capabilityProbe(model);
  const moves = nodesToMove(ctx.selection.keys(), model.reader).flatMap(
    (id) => {
      const node = model.reader.getNode(id);
      if (!node || !can("move", id).available) return [];
      const position = {
        x: node.position.x + args.dx,
        y: node.position.y + args.dy,
      };
      return [{ node: id, position }];
    },
  );
  return moves.length === 0
    ? refusal("No selected node can move")
    : { kind: "moveNodes", moves };
}

/** Reset-route: clears the constraints of the selected connections that have any. */
function planResetRoute(
  ctx: CommandContext,
  _args: unknown,
  model: EditableModel,
): Command | Refusal {
  const connections = ctx.selection
    .connectionIds()
    .filter((id) => model.reader.getConnection(id)?.route !== undefined);
  return connections.length === 0
    ? refusal("No selected connection has a pinned route")
    : { kind: "resetRoutes", connections };
}

function history(direction: "undo" | "redo"): EditorCommand {
  const id = `history.${direction}`;
  return {
    id,
    labelKey: `command.${id}`,
    availability: (_args, { model }) =>
      model ? model.can({ kind: direction }) : READ_ONLY,
    run: (_args, { model }) =>
      model
        ? outcomeOf(direction === "undo" ? model.undo() : model.redo())
        : err(READ_ONLY.rejection),
  };
}

/** A selection or view command without arguments; it works while the view is locked. */
function simple(
  id: string,
  availability: (ctx: CommandContext) => Availability,
  run: (ctx: CommandContext) => CommandOutcome,
): EditorCommand {
  return {
    id,
    labelKey: `command.${id}`,
    allowWhenLocked: true,
    availability: (_args, ctx) => availability(ctx),
    run: (_args, ctx) => run(ctx),
  };
}

/** A fit command: it takes `FitArgs`, so it can ease the viewport there. */
function fitCommand(
  id: string,
  availability: (ctx: CommandContext) => Availability,
  which: "fitAll" | "fitSelection",
): EditorCommand<FitArgs | undefined> {
  return {
    id,
    labelKey: `command.${id}`,
    allowWhenLocked: true,
    availability: (_args, ctx) => availability(ctx),
    run: (args, { view }) => view[which]({ smooth: args?.smooth === true }),
  };
}

/**
 * Arguments of the zoom commands: the factor of one step, 1.25 by default, and `smooth` to
 * ease towards the target (quick presses add up) instead of jumping.
 */
export interface ZoomArgs {
  readonly factor?: number;
  readonly smooth?: boolean;
}

/** Arguments of the fit commands: `smooth` eases the viewport there instead of jumping. */
export interface FitArgs {
  readonly smooth?: boolean;
}

/**
 * Zoom in (`direction` 1) or out (-1) about the centre of the view. Unavailable at the
 * matching zoom limit, so a toolbar button can disable itself; works while the view is
 * locked, like the other view commands.
 */
function zoomCommand(
  id: string,
  direction: 1 | -1,
): EditorCommand<ZoomArgs | undefined> {
  const factorOf = (args: ZoomArgs | undefined): number => {
    const step = args?.factor ?? DEFAULT_ZOOM_STEP;
    return direction === 1 ? step : 1 / step;
  };
  return {
    id,
    labelKey: `command.${id}`,
    allowWhenLocked: true,
    availability: (args, { view }) =>
      view.canZoomBy(factorOf(args))
        ? OK
        : refusal(
            direction === 1
              ? "Already at the maximum zoom"
              : "Already at the minimum zoom",
          ),
    run: (args, { view }) =>
      view.zoomBy(factorOf(args), { smooth: args?.smooth === true }),
  };
}

function selectAll(ctx: CommandContext): CommandOutcome {
  const { reader, selection } = ctx;
  if (!reader) return err(MODEL_MISSING);
  const keys = [
    ...reader.nodes().map((n) => nodeKey(n.id)),
    ...reader.connections().map((c) => connectionKey(c.id)),
    ...reader.groups().map((g) => groupKey(g.id)),
  ];
  return ok({ changed: selection.replace(keys) });
}

/** Registers every built-in command; the clipboard ones need the view's service. */
export function registerBuiltinCommands(
  registry: CommandRegistry,
  clipboard?: ClipboardService,
): void {
  registry.register(modelEdit<void>(COMMAND_IDS.delete, planDelete));
  registry.register(history("undo"));
  registry.register(history("redo"));
  registry.register(
    simple(
      COMMAND_IDS.selectAll,
      ({ reader }) =>
        reader && (reader.nodes().length > 0 || reader.connections().length > 0)
          ? OK
          : refusal("The graph is empty"),
      selectAll,
    ),
  );
  registry.register(
    simple(
      COMMAND_IDS.clearSelection,
      () => OK,
      ({ selection }) => ok({ changed: selection.clear() }),
    ),
  );
  registry.register(modelEdit<NudgeArgs>(COMMAND_IDS.nudge, planNudge));
  registry.register(modelEdit<void>(COMMAND_IDS.resetRoute, planResetRoute));
  registerTransformCommands(registry);
  registerGroupCommands(registry);
  registry.register(fitCommand(COMMAND_IDS.fitAll, () => OK, "fitAll"));
  registry.register(zoomCommand(COMMAND_IDS.zoomIn, 1));
  registry.register(zoomCommand(COMMAND_IDS.zoomOut, -1));
  registry.register(
    fitCommand(
      COMMAND_IDS.fitSelection,
      ({ selection }) =>
        selection.size > 0 ? OK : refusal("Nothing is selected"),
      "fitSelection",
    ),
  );
  registry.register(
    simple(
      COMMAND_IDS.resetView,
      () => OK,
      ({ view }) => view.resetView(),
    ),
  );
  registry.register({
    id: COMMAND_IDS.reveal,
    labelKey: `command.${COMMAND_IDS.reveal}`,
    allowWhenLocked: true,
    availability: () => OK,
    run: (id: NodeId | ConnectionId, { view }) => view.reveal(id),
  });
  if (clipboard) registerClipboardCommands(registry, clipboard);
}
