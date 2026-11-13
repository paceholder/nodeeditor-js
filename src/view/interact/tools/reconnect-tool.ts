/**
 * Reconnect tool (D3): drag one end of the selected connection to another port.
 *
 * A press on an endpoint grip of the one selected connection arms the gesture (Alt gives the
 * press to the connect tool, since the grip sits on the port's anchor); past the drag
 * threshold a provisional path from the fixed end follows the pointer and snaps to the
 * nearest candidate port, judged by the policy with the connection being moved passed as
 * replaced. The stored connection is untouched until the release commits exactly one
 * `reconnect`, which keeps its ID. Releasing on empty space cancels, or deletes with the
 * `onEmptyDrop` option; releasing on a refused port, Escape, a removed entity or any other
 * cancellation submits nothing. A press-release below the threshold is a click on the
 * connection.
 */
import type {
  Command,
  ConnectionId,
  Endpoint,
  Point,
} from "../../../core/index.js";
import { deepFreeze } from "../../platform/deep-freeze.js";
import {
  type EndpointGrips,
  endpointGrips,
  gripEndAt,
} from "../../render/paint/previews/endpoint-grip.js";
import {
  connectionKey,
  type SelectionChange,
} from "../selection/selection-model.js";
import { connectPreview, sameEndpoint } from "./connect-candidates.js";
import {
  cursorFor,
  POINTER_CANCELS,
  pairKey,
  refusal,
} from "./connect-tool.js";
import { distancePx, dragThreshold } from "./thresholds.js";
import type {
  ConnectionEvaluation,
  PointerType,
  Tool,
  ToolContext,
  ToolEffect,
  ToolInput,
  Transition,
} from "./tool-types.js";

type End = "from" | "to";

interface Grabbed {
  readonly connection: ConnectionId;
  /** The end being moved. */
  readonly end: End;
  /** The end that stays. */
  readonly fixed: Endpoint;
}

export type ReconnectState =
  | { readonly kind: "idle" }
  | (Grabbed & {
      readonly kind: "pressed";
      readonly pointerId: number;
      readonly pointerType: PointerType | undefined;
      readonly startViewport: Point<"viewport">;
      readonly select: SelectionChange;
    })
  | (Grabbed & {
      readonly kind: "dragging";
      readonly pointerId: number;
      /** Last pointer position, to re-read the target when a verdict arrives. */
      readonly at: Point<"world">;
      /** The pair a verdict was last requested for, so a drag asks once per pair. */
      readonly asked: string | undefined;
    })
  /** Released on a target whose verdict is pending: only a verdict or a cancel moves on. */
  | (Grabbed & {
      readonly kind: "awaiting";
      readonly target: Endpoint;
      readonly at: Point<"world">;
    });

const IDLE: ReconnectState = { kind: "idle" };
const END: readonly ToolEffect[] = [
  { type: "preview", preview: null },
  { type: "cursor", cursor: "default" },
];

const otherEnd = (end: End): End => (end === "from" ? "to" : "from");

const reconnectCommand = (g: Grabbed, target: Endpoint): Command => ({
  kind: "reconnect",
  connection: g.connection,
  end: g.end,
  target,
});

/**
 * The grips of the one selected connection, or undefined when the tool is off, no single
 * connection is selected, or the connection cannot be detached (the capability model or a
 * locked view forbids it), so no grip is drawn or pressable.
 */
export function reconnectGripsOf(ctx: ToolContext): EndpointGrips | undefined {
  const options = ctx.options.reconnect;
  if (!options) return undefined;
  const ids = ctx.selection.connectionIds();
  const id = ids.length === 1 ? ids[0] : undefined;
  const entry = id !== undefined ? ctx.scene.connection(id) : undefined;
  if (!entry) return undefined;
  if (!ctx.canDetach(entry.id).available) return undefined;
  const grips = endpointGrips(ctx.scene, entry.record);
  return grips.length === 0
    ? undefined
    : { connection: entry.id, grips, radiusPx: options.gripRadiusPx };
}

/** The end of the selected connection whose grip is at `world`, for a press or a hover. */
export function gripPressAt(
  world: Point<"world">,
  ctx: ToolContext,
): Grabbed | undefined {
  const found = reconnectGripsOf(ctx);
  const end = found && gripEndAt(found, world, ctx.zoom);
  const record = found && ctx.scene.connection(found.connection)?.record;
  return found && end && record
    ? { connection: found.connection, end, fixed: record[otherEnd(end)] }
    : undefined;
}

/** `grab` over an endpoint grip of the selected connection, else undefined. */
export function reconnectCursorAt(
  world: Point<"world">,
  ctx: ToolContext,
): "grab" | undefined {
  // Grips exist only for a selected connection: skip the work for an empty selection.
  if (ctx.selection.size === 0) return undefined;
  return gripPressAt(world, ctx) ? "grab" : undefined;
}

const evaluator =
  (g: Grabbed, ctx: ToolContext) =>
  (target: Endpoint): ConnectionEvaluation =>
    ctx.evaluateReconnect(g.connection, g.end, target);

function follow(
  g: Grabbed,
  pointerId: number,
  at: Point<"world">,
  asked: string | undefined,
  ctx: ToolContext,
): Transition<ReconnectState> {
  const base = connectPreview(g.fixed, at, ctx, evaluator(g, ctx));
  const preview = {
    kind: "reconnect",
    connection: g.connection,
    end: g.end,
    source: base.source,
    pointer: base.pointer,
    target: base.target,
    candidates: base.candidates,
  } as const;
  const target = base.target;
  const pending =
    target &&
    base.candidates.find((c) => c.endpoint === target)?.evaluation.state ===
      "pending";
  const key = target && pending ? pairKey(g.fixed, target) : undefined;
  const ask: readonly ToolEffect[] =
    target && key !== undefined && key !== asked
      ? [
          {
            type: "request-verdict",
            source: g.fixed,
            target,
            command: reconnectCommand(g, target),
          },
        ]
      : [];
  return {
    state: { ...g, kind: "dragging", pointerId, at, asked: key ?? asked },
    effects: [
      { type: "preview", preview },
      { type: "cursor", cursor: cursorFor(preview) },
      ...ask,
    ],
  };
}

/** What a release, or the verdict a release waited for, does for a settled target. */
function settle(
  g: Grabbed,
  target: Endpoint,
  evaluation: ConnectionEvaluation,
  ctx: ToolContext,
): Transition<ReconnectState> {
  const current = ctx.scene.connection(g.connection)?.record[g.end];
  // Dropped back on the port it came from: nothing changes, so nothing is committed.
  if (current && sameEndpoint(current, target)) {
    return { state: IDLE, effects: END };
  }
  if (evaluation.state === "compatible") {
    return {
      state: IDLE,
      effects: [
        ...END,
        { type: "commit", command: reconnectCommand(g, target) },
      ],
    };
  }
  // A choice commits nothing: the cue was shown while hovering and no chooser applies.
  return {
    state: IDLE,
    effects:
      evaluation.state === "choice"
        ? END
        : [...END, ...refusal(g.fixed, target, evaluation)],
  };
}

function idle(input: ToolInput, ctx: ToolContext): Transition<ReconnectState> {
  if (input.type !== "pointer-down" || input.modifiers.alt) {
    return { state: IDLE, effects: [] };
  }
  const grabbed = gripPressAt(input.world, ctx);
  if (!grabbed) return { state: IDLE, effects: [] };
  return {
    state: {
      ...grabbed,
      kind: "pressed",
      pointerId: input.pointerId,
      pointerType: input.pointerType,
      startViewport: input.viewport,
      select: {
        mode: input.modifiers.shift ? "add" : "replace",
        keys: [connectionKey(grabbed.connection)],
      },
    },
    effects: [],
  };
}

function release(
  state: Extract<ReconnectState, { kind: "dragging" }>,
  at: Point<"world">,
  ctx: ToolContext,
): Transition<ReconnectState> {
  const preview = connectPreview(state.fixed, at, ctx, evaluator(state, ctx));
  const { target, candidates } = preview;
  const evaluation = candidates.find((c) => c.endpoint === target)?.evaluation;
  if (!target || !evaluation) {
    const nearest = candidates[0];
    if (nearest) {
      // Over a refused port: say why and keep the connection.
      return {
        state: IDLE,
        effects: [
          ...END,
          ...refusal(state.fixed, nearest.endpoint, nearest.evaluation),
        ],
      };
    }
    const drop = ctx.options.reconnect;
    return {
      state: IDLE,
      effects:
        drop && drop.onEmptyDrop === "delete"
          ? [
              ...END,
              {
                type: "commit",
                command: { kind: "disconnect", connection: state.connection },
              },
            ]
          : END,
    };
  }
  if (evaluation.state === "pending") {
    // The verdict is not known yet: keep the preview where it was released and wait.
    return {
      state: {
        kind: "awaiting",
        connection: state.connection,
        end: state.end,
        fixed: state.fixed,
        target,
        at,
      },
      effects: [
        {
          type: "preview",
          preview: {
            kind: "reconnect",
            connection: state.connection,
            end: state.end,
            source: preview.source,
            pointer: preview.pointer,
            target,
            candidates: preview.candidates,
          },
        },
        { type: "cursor", cursor: "default" },
        { type: "release", pointerId: state.pointerId },
        {
          type: "validate-wait",
          source: state.fixed,
          target,
          command: reconnectCommand(state, target),
        },
      ],
    };
  }
  return settle(state, target, evaluation, ctx);
}

/** The wait of the pending target resolution rule: only a verdict or a cancellation moves it on. */
function awaiting(
  state: Extract<ReconnectState, { kind: "awaiting" }>,
  input: ToolInput,
  ctx: ToolContext,
): Transition<ReconnectState> {
  if (input.type === "cancel") {
    // No pointer is down while waiting, so pointer and focus cancellations do not concern it.
    return POINTER_CANCELS.has(input.reason)
      ? { state, effects: [] }
      : { state: IDLE, effects: END };
  }
  if (input.type !== "verdict") return { state, effects: [] };
  const evaluation = ctx.evaluateReconnect(
    state.connection,
    state.end,
    state.target,
  );
  return evaluation.state === "pending"
    ? { state, effects: [] }
    : settle(state, state.target, evaluation, ctx);
}

export const reconnectTool: Tool<ReconnectState> = deepFreeze({
  id: "reconnect",
  idle: IDLE,
  accepts: ({ input, spaceHeld }, ctx) =>
    input.button === 0 &&
    !spaceHeld &&
    !input.modifiers.alt &&
    gripPressAt(input.world, ctx) !== undefined,
  isIdle: (state) => state.kind === "idle",
  autoPans: (state) => state.kind === "dragging",
  awaiting: (state) => state.kind === "awaiting",
  involved(state) {
    if (state.kind === "idle") return [];
    const base = [state.connection, state.fixed.node, state.fixed.port];
    return state.kind === "awaiting"
      ? [...base, state.target.node, state.target.port]
      : base;
  },
  transition(state, input, ctx) {
    if (state.kind === "idle") return idle(input, ctx);
    if (state.kind === "awaiting") return awaiting(state, input, ctx);
    if (input.type === "verdict") {
      // A verdict may also have removed one: a target that is pending again is asked about
      // again, as the request is shared and answered from the cache when known.
      return state.kind === "dragging"
        ? follow(state, state.pointerId, state.at, undefined, ctx)
        : { state, effects: [] };
    }
    if (input.type === "cancel") {
      return { state: IDLE, effects: state.kind === "dragging" ? END : [] };
    }
    const own =
      (input.type === "pointer-move" || input.type === "pointer-up") &&
      input.pointerId === state.pointerId;
    if (!own) return { state, effects: [] };
    if (state.kind === "pressed") {
      if (input.type === "pointer-up") {
        return {
          state: IDLE,
          effects: [{ type: "select", change: state.select }],
        };
      }
      const moved = distancePx(input.viewport, state.startViewport);
      return moved <= dragThreshold(ctx.options, state.pointerType)
        ? { state, effects: [] }
        : follow(state, state.pointerId, input.world, undefined, ctx);
    }
    return input.type === "pointer-move"
      ? follow(state, state.pointerId, input.world, state.asked, ctx)
      : release(state, input.world, ctx);
  },
});
