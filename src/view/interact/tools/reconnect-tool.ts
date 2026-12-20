/**
 * Reconnect tool (D3): grab a connection close to an end and pull that end off.
 *
 * A press on a connection within a grab zone (see `grab-zone.ts`), away from any port or
 * node and with no modifier, arms the gesture; the zone's end is the one that comes loose.
 * A press further along the connection is not the tool's. Past the drag threshold a provisional path from the other, fixed end
 * follows the pointer and snaps to the nearest candidate port, judged by the policy with the
 * connection being moved passed as replaced; the stored connection is hidden meanwhile. It
 * is untouched until the release commits exactly one `reconnect`, which keeps its ID.
 * Releasing on empty space cancels, or deletes with the `onEmptyDrop` option; releasing on a
 * refused port, Escape, a removed entity or any other cancellation submits nothing. A
 * press-release below the threshold is a click on the connection. A press on a
 * port with room belongs to the connect tool, which comes first. A full port never starts a
 * wire: with exactly one wire, that wire's end there is pulled off the same way.
 */
import {
  type Command,
  type ConnectionId,
  type ConnectionRecord,
  type Endpoint,
  nearestPoint,
  type PathGeometry,
  type Point,
  type PortId,
} from "../../../core/index.js";
import { deepFreeze } from "../../platform/deep-freeze.js";
import {
  connectionKey,
  nodeKey,
  type SelectionChange,
} from "../selection/selection-model.js";
import {
  connectPreview,
  portAt,
  portIsFull,
  sameEndpoint,
} from "./connect-candidates.js";
import { nearbyPorts } from "./connect-nearby.js";
import { POINTER_CANCELS, pairKey, refusal } from "./connect-tool.js";
import { GRAB_DISTANCE_PX, grabZoneAt } from "./grab-zone.js";
import { distancePx, dragThreshold } from "./interaction-options.js";
import type {
  ConnectionEvaluation,
  Modifiers,
  PointerType,
  Tool,
  ToolContext,
  ToolEffect,
  ToolInput,
  Transition,
} from "./tool-types.js";

type End = "first" | "second";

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

const otherEnd = (end: End): End => (end === "first" ? "second" : "first");
const endOf = (c: ConnectionRecord, end: End): Endpoint =>
  c.ends[end === "first" ? 0 : 1];

const reconnectCommand = (g: Grabbed, target: Endpoint): Command => ({
  kind: "reconnect",
  connection: g.connection,
  end: g.end,
  target,
});

/** A connection under the pointer and the end that would come loose, for a press or a hover. */
export interface WireGrab extends Grabbed {
  /** The connection's kind, for the cue's width. */
  readonly kind: string;
  /** The port at the end that would come loose. */
  readonly port: PortId;
  /** The nearest point of the path to the pointer: where the grab point sits. */
  readonly at: Point<"world">;
  /** Its parameter along the path, 0 at the first end and 1 at the second end. */
  readonly t: number;
  readonly path: PathGeometry;
}

/**
 * The connection the pointer is over and the end whose grab zone holds it, or undefined
 * when the tool is off, the point is further along than both zones, a port, node or other
 * entity is picked first, or the connection cannot be detached (the capability model or a locked view
 * forbids it).
 */
export function wireGrabAt(
  world: Point<"world">,
  ctx: ToolContext,
): WireGrab | undefined {
  if (!ctx.options.reconnect) return undefined;
  const hits = ctx.pick(world);
  // A port or a node under the pointer is not a wire: those presses are theirs.
  if (hits.some((h) => h.kind === "port" || h.kind === "node"))
    return undefined;
  // A wire is taken hold of from farther off than it is picked to select it.
  const top =
    hits.find((h) => h.kind === "connection") ??
    ctx.pick(world, GRAB_DISTANCE_PX).find((h) => h.kind === "connection");
  if (top?.kind !== "connection") return undefined;
  const entry = ctx.scene.connection(top.connectionId);
  if (!entry?.path) return undefined;
  if (!ctx.canDetach(entry.id).available) return undefined;
  const near = nearestPoint(entry.path, world);
  const zone = grabZoneAt(entry.path, near.t, ctx.zoom);
  if (!zone) return undefined;
  const { end } = zone;
  return {
    connection: entry.id,
    kind: entry.record.kind,
    port: endOf(entry.record, end).port,
    end,
    fixed: endOf(entry.record, otherEnd(end)),
    at: near.point,
    t: near.t,
    path: entry.path,
  };
}

/**
 * A full port that holds exactly one connection gives that connection up to a press: the
 * connection's end at the port comes loose. A press on any other port starts a new wire
 * (connect tool) or, on a full port with several wires, does nothing here: those are pulled
 * by grabbing the wire itself.
 */
function portGrabAt(
  world: Point<"world">,
  ctx: ToolContext,
): { readonly grab: Grabbed; readonly node: Endpoint["node"] } | undefined {
  if (!ctx.options.reconnect) return undefined;
  const port = portAt(ctx.pick(world));
  if (!port || !portIsFull(ctx, port)) return undefined;
  const wires = ctx.reader.connectionsOfPort(port.port);
  const only = wires.length === 1 ? wires[0] : undefined;
  if (!only || !ctx.canDetach(only.id).available) return undefined;
  const end: End = sameEndpoint(only.ends[0], port) ? "first" : "second";
  return {
    grab: { connection: only.id, end, fixed: endOf(only, otherEnd(end)) },
    node: port.node,
  };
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
  const evaluate = evaluator(g, ctx);
  const base = connectPreview(g.fixed, at, ctx, evaluate);
  const movedKind = ctx.reader.getConnection(g.connection)?.kind;
  const preview = {
    kind: "reconnect",
    connection: g.connection,
    connectionKind: movedKind,
    end: g.end,
    source: base.source,
    pointer: base.pointer,
    target: base.target,
    candidates: base.candidates,
    nearby: nearbyPorts(g.fixed, at, ctx, evaluate),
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
      // The port and its callout answer; the cursor stays the same (see the connect tool).
      { type: "cursor", cursor: "crosshair" },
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
  const record = ctx.scene.connection(g.connection)?.record;
  const current = record && endOf(record, g.end);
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

/** A modifier belongs to selection or snapping, not to pulling a wire off. */
const plain = (m: Modifiers): boolean => !m.shift && !m.mod && !m.alt;

function idle(input: ToolInput, ctx: ToolContext): Transition<ReconnectState> {
  if (input.type !== "pointer-down" || !plain(input.modifiers)) {
    return { state: IDLE, effects: [] };
  }
  const wire = wireGrabAt(input.world, ctx);
  const port = wire ? undefined : portGrabAt(input.world, ctx);
  const grabbed = wire ?? port?.grab;
  if (!grabbed) return { state: IDLE, effects: [] };
  return {
    state: {
      connection: grabbed.connection,
      end: grabbed.end,
      fixed: grabbed.fixed,
      kind: "pressed",
      pointerId: input.pointerId,
      pointerType: input.pointerType,
      startViewport: input.viewport,
      select: {
        mode: "replace",
        keys: [port ? nodeKey(port.node) : connectionKey(grabbed.connection)],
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
            connectionKind: ctx.reader.getConnection(state.connection)?.kind,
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
    plain(input.modifiers) &&
    (wireGrabAt(input.world, ctx) ?? portGrabAt(input.world, ctx)) !==
      undefined,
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
