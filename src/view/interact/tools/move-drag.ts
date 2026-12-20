/**
 * The running drag of the select and move tool: where the moved nodes are, what they snap to,
 * which groups the drop joins or leaves, the hold that joins coinciding ports, and the pairs
 * already joined. Pure steps from one `Dragging` state to the next; `select-move-tool.ts`
 * decides when they run.
 */
import type { NodeId, Point, Revision, Vec2 } from "../../../core/index.js";
import type {
  HeldPair,
  SnapGuide,
} from "../../render/paint/previews/preview-types.js";
import { nodesToMove } from "../selection/moved-nodes.js";
import type { SelectionKey } from "../selection/selection-model.js";
import type { CoincidingPair } from "../snapping/port-candidates.js";
import { type SnapMemory, snapMove } from "../snapping/snap-move.js";
import { refusal } from "./connect-tool.js";
import { type GroupDrop, groupDrop } from "./group-drop.js";
import {
  advanceHold,
  type Hold,
  holdProgress,
  NO_HOLD,
  pairKey,
} from "./hold-to-connect.js";
import type { InteractionOptions } from "./interaction-options.js";
import { type MoveOrigin, partitionMovable } from "./move-offset.js";
import {
  alreadyConnected,
  askAbout,
  evaluatePairs,
} from "./pair-evaluation.js";
import type { Target } from "./select-move-target.js";
import type {
  Modifiers,
  PointerMoveInput,
  ToolContext,
  ToolEffect,
  Transition,
} from "./tool-types.js";

export interface Dragging {
  readonly kind: "dragging";
  readonly pointerId: number;
  readonly startWorld: Point<"world">;
  readonly movable: readonly MoveOrigin[];
  readonly locked: readonly NodeId[];
  readonly anchor: MoveOrigin | undefined;
  readonly offset: Vec2;
  /** The levels and the port pair the last step chose, for hysteresis. */
  readonly memory: SnapMemory;
  /** Guides and coinciding ports of the last step, for the preview. */
  readonly guides: readonly SnapGuide[];
  readonly snaps: readonly CoincidingPair[];
  /** The coinciding pairs waiting to be confirmed; none while `holdToConnect` is off. */
  readonly hold: Hold;
  /** Pairs a hold has confirmed: the release connects them wherever the node is by then. */
  readonly joined: readonly HeldPair[];
  /** The model revision the last step read. */
  readonly revision: Revision | undefined;
  /** Last pointer position and whether the primary modifier and Alt are down. */
  readonly pointer: Point<"world">;
  readonly mod: boolean;
  readonly alt: boolean;
  /** Membership changes and frames the drop would make at `offset`. */
  readonly drop: GroupDrop;
}

export const CLEAR_PREVIEW: ToolEffect = { type: "preview", preview: null };

/** The drag a press turns into, before its first step. */
export function startDrag(
  press: {
    readonly pointerId: number;
    readonly startWorld: Point<"world">;
    readonly target: Target;
    readonly selected: readonly SelectionKey[];
  },
  ctx: ToolContext,
): Dragging {
  const { movable, locked } = partitionMovable(
    nodesToMove(press.selected, ctx.reader),
    ctx,
  );
  const pressedId = press.target.kind === "node" ? press.target.id : undefined;
  return {
    kind: "dragging",
    pointerId: press.pointerId,
    startWorld: press.startWorld,
    movable,
    locked,
    anchor: movable.find((m) => m.id === pressedId) ?? movable[0],
    offset: { x: 0, y: 0 },
    memory: {},
    guides: [],
    snaps: [],
    hold: NO_HOLD,
    joined: [],
    revision: undefined,
    pointer: press.startWorld,
    mod: false,
    alt: false,
    drop: { membership: [], frames: [] },
  };
}

/** The drag at its pointer: the offset after snapping and what it snapped to. */
export function snapped(
  state: Dragging,
  ctx: ToolContext,
  options: InteractionOptions = ctx.options,
): Dragging {
  const { offset, memory, guides, snaps } = snapMove({
    start: state.startWorld,
    current: state.pointer,
    anchor: state.anchor,
    options,
    suppress: state.alt,
    ports: {
      scene: ctx.scene,
      moved: state.movable.map((m) => m.id),
      zoom: ctx.zoom,
      portsVisible: ctx.portsVisible,
      portRadiusPx: ctx.portRadiusPx,
      memory: state.memory,
    },
  });
  return { ...state, offset, memory, guides, snaps };
}

/** The pairs a release connects: the joined ones, unless Alt suppresses connecting. */
export function joinedPairs({ joined, alt }: Dragging): readonly HeldPair[] {
  return alt ? [] : joined;
}

/** The coinciding pairs that are neither joined by this drag nor connected already. */
function openPairs(
  { joined, snaps }: Dragging,
  ctx: ToolContext,
): readonly CoincidingPair[] {
  const done = new Set(
    joined.map((p) => pairKey(p.moving.port, p.target.port)),
  );
  return snaps.filter(
    (s) => !done.has(pairKey(s.moving, s.target)) && !alreadyConnected(s, ctx),
  );
}

/**
 * The held pairs with the answers they have, while the same ports coincide in the same model
 * revision: the policy is not asked again on every move. A verdict is read by `verdict`.
 */
function answered(
  before: Dragging,
  now: Dragging,
  ctx: ToolContext,
): readonly HeldPair[] | undefined {
  if (before.hold.kind === "none" || before.revision !== now.revision)
    return undefined;
  const { pairs } = before.hold;
  const open = openPairs(now, ctx);
  const same =
    pairs.length === open.length &&
    pairs.every(
      (p, i) =>
        p.moving.port === open[i]?.moving && p.target.port === open[i]?.target,
    );
  return same ? pairs : undefined;
}

/**
 * Moves the hold on to `now`: with the pairs given, or with the coinciding ones evaluated
 * again. A hold that is confirmed hands its pairs over to the joined ones and is over.
 */
function hold(
  state: Dragging,
  now: number | undefined,
  ctx: ToolContext,
  pairs?: readonly HeldPair[],
): Dragging {
  const options = ctx.options.holdToConnect;
  if (!options) return { ...state, hold: NO_HOLD, joined: [] };
  const { joined } = state;
  const next = advanceHold(
    state.hold,
    pairs ?? evaluatePairs(openPairs(state, ctx), ctx, joined),
    now,
    options,
  );
  return next.kind === "confirmed"
    ? { ...state, hold: NO_HOLD, joined: [...joined, ...next.pairs] }
    : { ...state, hold: next };
}

/** One step of the drag at time `now`, read from the scene and the model as they are. */
function step(
  state: Dragging,
  now: number,
  ctx: ToolContext,
): Transition<Dragging> {
  const at = { ...snapped(state, ctx), revision: ctx.reader.revision() };
  const known = answered(state, at, ctx);
  const next = preview(hold(at, now, ctx, known), ctx);
  const held = next.state.hold;
  // The validator too is asked once per set of pairs and model revision.
  return held.kind === "none" || known
    ? next
    : { ...next, effects: [...next.effects, ...askAbout(held.pairs)] };
}

/** A pointer move. */
export function drag(
  state: Dragging,
  input: PointerMoveInput,
  ctx: ToolContext,
): Transition<Dragging> {
  const { mod, alt } = input.modifiers;
  return step({ ...state, pointer: input.world, mod, alt }, input.time, ctx);
}

/**
 * The keys as a key event or the release reports them, without a pointer move: Alt changes what
 * the drag snaps to and whether it connects, the primary modifier whether a member leaves.
 */
export function modifiers(
  state: Dragging,
  input: { readonly modifiers: Modifiers; readonly time: number },
  ctx: ToolContext,
): Transition<Dragging> {
  const { mod, alt } = input.modifiers;
  if (alt !== state.alt) return step({ ...state, mod, alt }, input.time, ctx);
  return mod === state.mod
    ? { state, effects: [] }
    : preview({ ...state, mod }, ctx);
}

/**
 * A frame passed while a hold waits: a changed model is read again, time confirms it, and its
 * progress is drawn while time is all it waits for.
 */
export function tick(
  state: Dragging,
  now: number,
  ctx: ToolContext,
): Transition<Dragging> {
  if (state.hold.kind === "none") return { state, effects: [] };
  if (ctx.reader.revision() !== state.revision) return step(state, now, ctx);
  const next = hold(state, now, ctx, state.hold.pairs);
  const { holdToConnect } = ctx.options;
  const waits =
    next.hold.kind !== "none" &&
    (!holdToConnect || holdProgress(next.hold, holdToConnect) === undefined);
  return waits ? { state: next, effects: [] } : preview(next, ctx);
}

/**
 * A verdict settled or went away: the held pairs are read again, so a hold that has run its
 * time confirms now, and a pair the validator rejected is reported to the app.
 */
export function verdict(
  state: Dragging,
  ctx: ToolContext,
): Transition<Dragging> {
  const before = state.hold;
  if (before.kind === "none") return { state, effects: [] };
  const next = preview(hold(state, undefined, ctx), ctx);
  const held = next.state.hold;
  if (held.kind === "none") return next;
  const wasPending = new Set(
    before.pairs
      .filter((p) => p.evaluation.state === "pending")
      .map((p) => p.moving.port + p.target.port),
  );
  const rejected = held.pairs.filter(
    (p) =>
      wasPending.has(p.moving.port + p.target.port) &&
      p.evaluation.state !== "pending",
  );
  return {
    state: next.state,
    effects: [
      ...next.effects,
      ...askAbout(held.pairs),
      ...rejected.flatMap((p) => refusal(p.moving, p.target, p.evaluation)),
    ],
  };
}

/** The preview of a drag: a drop joins a group, and the modifier lets a member leave. */
export function preview(
  state: Dragging,
  ctx: ToolContext,
): Transition<Dragging> {
  const { offset, hold: held, snaps } = state;
  const touching = new Set(snaps.map((s) => pairKey(s.moving, s.target)));
  const joined = joinedPairs(state).map((pair) => ({
    ...pair,
    touching: touching.has(pairKey(pair.moving.port, pair.target.port)),
  }));
  const shown = new Set(
    [...joined, ...(held.kind === "none" ? [] : held.pairs)].map((p) =>
      pairKey(p.moving.port, p.target.port),
    ),
  );
  const { holdToConnect } = ctx.options;
  const progress = holdToConnect && holdProgress(held, holdToConnect);
  const outlined = snaps.filter((s) => !shown.has(pairKey(s.moving, s.target)));
  const moving = state.movable.map((m) => m.id);
  const drop = groupDrop(
    ctx,
    moving,
    offset,
    state.pointer,
    ctx.options.groups !== false && ctx.options.groups.dragMembership,
    state.mod,
  );
  return {
    state: { ...state, drop },
    effects: [
      {
        type: "preview",
        preview: {
          kind: "move",
          offset,
          moving,
          locked: state.locked,
          ...(drop.frames.length > 0 ? { groups: drop.frames } : {}),
          ...(state.guides.length > 0 ? { guides: state.guides } : {}),
          // Held and joined pairs are drawn as such, every other coinciding one with an outline.
          ...(outlined.length > 0
            ? {
                snaps: outlined.map((s) => ({
                  ...s.position,
                  moving: s.moving,
                  target: s.target,
                })),
              }
            : {}),
          ...(held.kind !== "none" ? { held: held.pairs } : {}),
          ...(typeof progress === "number" ? { heldProgress: progress } : {}),
          ...(joined.length > 0 ? { joined } : {}),
        },
      },
    ],
  };
}

/** The entities a drag involves: what it moves and what it will connect. */
export function involvedIn(state: Dragging): readonly string[] {
  return [
    ...state.movable.map((m) => m.id),
    ...state.locked,
    ...joinedPairs(state).flatMap((p) => [
      p.moving.port,
      p.target.port,
      p.target.node,
    ]),
  ];
}
