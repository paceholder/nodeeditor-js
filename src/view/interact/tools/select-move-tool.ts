/**
 * Select and move tool (D5, D6).
 *
 * A press on a node, a connection or a group frame (its title strip, its border or its
 * empty interior) updates the selection immediately; past the drag threshold a press on a
 * node or a frame becomes a move of the whole selection. A selected group moves all its members, and a member of
 * a locked group brings the whole group along. Nothing is submitted until release, which
 * commits one `moveNodes` command for the permitted nodes, carrying the membership
 * changes of the drop (`group-drop.ts`). Locked nodes stay in place and are marked in
 * the preview. A free node dropped on a frame joins it; a member leaves only while the
 * primary modifier is held during the drag, and pressing or releasing it updates the preview
 * at once. A pinned group is not moved: a drag on its title strip or border pans, and its
 * interior is plain canvas.
 */

import type { NodeId, Point, Vec2 } from "../../../core/index.js";
import { deepFreeze } from "../../platform/deep-freeze.js";
import type {
  SnapGuide,
  SnapPoint,
} from "../../render/paint/previews/preview-types.js";
import { nodesToMove } from "../selection/moved-nodes.js";
import {
  applySelectionChange,
  type SelectionChange,
  type SelectionKey,
} from "../selection/selection-model.js";
import { type SnapMemory, snapMove } from "../snapping/snap-move.js";
import { type GroupDrop, groupDrop } from "./group-drop.js";
import { distancePx, dragThreshold } from "./interaction-options.js";
import { type MoveOrigin, partitionMovable } from "./move-offset.js";
import {
  keyOf,
  pan,
  pinned,
  type Target,
  targetOf,
} from "./select-move-target.js";
import type {
  PointerDownInput,
  PointerMoveInput,
  PointerType,
  Tool,
  ToolContext,
  ToolEffect,
  Transition,
} from "./tool-types.js";

export type SelectMoveState =
  | { readonly kind: "idle" }
  | {
      readonly kind: "pressed";
      readonly pointerId: number;
      readonly pointerType: PointerType | undefined;
      readonly startViewport: Point<"viewport">;
      readonly startWorld: Point<"world">;
      readonly target: Target;
      /** Selection right after the press; the set a drag would move. */
      readonly selected: readonly SelectionKey[];
      /** Applied on release when no drag happened (click on an already-selected item). */
      readonly onClick: SelectionChange | undefined;
    }
  /** A drag that began on a pinned frame scrolls the view. */
  | {
      readonly kind: "panning";
      readonly pointerId: number;
      readonly last: Point<"viewport">;
    }
  | {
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
      readonly snaps: readonly SnapPoint[];
      /** Last pointer position and whether the primary modifier is down. */
      readonly pointer: Point<"world">;
      readonly mod: boolean;
      /** Membership changes and frames the drop would make at `offset`. */
      readonly drop: GroupDrop;
    };

const IDLE: SelectMoveState = { kind: "idle" };
const CLEAR_PREVIEW: ToolEffect = { type: "preview", preview: null };

function press(
  input: PointerDownInput,
  target: Target,
  ctx: ToolContext,
): Transition<SelectMoveState> {
  const key = keyOf(target);
  const isSelected = ctx.selection.has(key);
  const { shift, mod } = input.modifiers;
  let change: SelectionChange | undefined;
  let onClick: SelectionChange | undefined;
  if (mod) {
    if (isSelected) onClick = { mode: "toggle", keys: [key] };
    else change = { mode: "add", keys: [key] };
  } else if (shift) {
    if (!isSelected) change = { mode: "add", keys: [key] };
  } else if (isSelected) {
    onClick = { mode: "replace", keys: [key] };
  } else {
    change = { mode: "replace", keys: [key] };
  }
  const selected = change
    ? applySelectionChange(ctx.selection.keys(), change)
    : ctx.selection.keys();
  return {
    state: {
      kind: "pressed",
      pointerId: input.pointerId,
      pointerType: input.pointerType,
      startViewport: input.viewport,
      startWorld: input.world,
      target,
      selected,
      onClick,
    },
    effects: change ? [{ type: "select", change }] : [],
  };
}

type Dragging = Extract<SelectMoveState, { kind: "dragging" }>;

function startDrag(
  state: Extract<SelectMoveState, { kind: "pressed" }>,
  ctx: ToolContext,
): Dragging {
  const { movable, locked } = partitionMovable(
    nodesToMove(state.selected, ctx.reader),
    ctx,
  );
  const pressedId = state.target.kind === "node" ? state.target.id : undefined;
  return {
    kind: "dragging",
    pointerId: state.pointerId,
    startWorld: state.startWorld,
    movable,
    locked,
    anchor: movable.find((m) => m.id === pressedId) ?? movable[0],
    offset: { x: 0, y: 0 },
    memory: {},
    guides: [],
    snaps: [],
    pointer: state.startWorld,
    mod: false,
    drop: { membership: [], frames: [] },
  };
}

function drag(
  state: Dragging,
  input: PointerMoveInput,
  ctx: ToolContext,
): Transition<SelectMoveState> {
  const snapped = snapMove({
    start: state.startWorld,
    current: input.world,
    anchor: state.anchor,
    options: ctx.options,
    suppress: input.modifiers.alt,
    ports: {
      scene: ctx.scene,
      moved: state.movable.map((m) => m.id),
      zoom: ctx.zoom,
      portsVisible: ctx.portsVisible,
      portRadiusPx: ctx.portRadiusPx,
      memory: state.memory,
    },
  });
  return preview(
    {
      ...state,
      offset: snapped.offset,
      memory: snapped.memory,
      guides: snapped.guides,
      snaps: snapped.snaps.map((s) => ({
        ...s.position,
        moving: s.moving,
        target: s.target,
      })),
      pointer: input.world,
      mod: input.modifiers.mod,
    },
    ctx,
  );
}

/** The preview of a drag: a drop joins a group, and the modifier lets a member leave. */
function preview(
  state: Dragging,
  ctx: ToolContext,
): Transition<SelectMoveState> {
  const { offset } = state;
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
          ...(state.snaps.length > 0 ? { snaps: state.snaps } : {}),
        },
      },
    ],
  };
}

function release(state: Dragging): Transition<SelectMoveState> {
  const { offset } = state;
  const effects: ToolEffect[] = [CLEAR_PREVIEW];
  // A zero offset (after snapping) or nothing movable commits nothing.
  if (state.movable.length > 0 && (offset.x !== 0 || offset.y !== 0)) {
    effects.push({
      type: "commit",
      command: {
        kind: "moveNodes",
        moves: state.movable.map((m) => ({
          node: m.id,
          position: { x: m.position.x + offset.x, y: m.position.y + offset.y },
        })),
        ...(state.drop.membership.length > 0
          ? { membership: state.drop.membership }
          : {}),
      },
    });
  }
  return { state: IDLE, effects };
}

export const selectMoveTool: Tool<SelectMoveState> = deepFreeze({
  id: "select-move",
  idle: IDLE,
  accepts: ({ input, hits, spaceHeld }, ctx) =>
    input.button === 0 &&
    !spaceHeld &&
    targetOf(input, hits, ctx) !== undefined,
  isIdle: (state) => state.kind === "idle",
  autoPans: (state) => state.kind === "dragging",
  involved(state) {
    switch (state.kind) {
      case "idle":
      case "panning":
        return [];
      case "pressed":
        return [state.target.id];
      case "dragging":
        return [...state.movable.map((m) => m.id), ...state.locked];
    }
  },
  transition(state, input, ctx) {
    switch (state.kind) {
      case "idle": {
        if (input.type !== "pointer-down") return { state, effects: [] };
        const target = targetOf(input, ctx.pick(input.world), ctx);
        return target ? press(input, target, ctx) : { state, effects: [] };
      }
      case "pressed": {
        if (
          input.type === "pointer-move" &&
          input.pointerId === state.pointerId
        ) {
          const moved = distancePx(input.viewport, state.startViewport);
          if (
            state.target.kind === "connection" ||
            moved <= dragThreshold(ctx.options, state.pointerType)
          ) {
            return { state, effects: [] };
          }
          if (pinned(state.target, ctx))
            return pan(state.pointerId, state.startViewport, input.viewport);
          return drag(startDrag(state, ctx), input, ctx);
        }
        if (
          input.type === "pointer-up" &&
          input.pointerId === state.pointerId
        ) {
          return {
            state: IDLE,
            effects: state.onClick
              ? [{ type: "select", change: state.onClick }]
              : [],
          };
        }
        if (input.type === "cancel") return { state: IDLE, effects: [] };
        return { state, effects: [] };
      }
      case "panning": {
        if (
          input.type === "pointer-move" &&
          input.pointerId === state.pointerId
        ) {
          return pan(state.pointerId, state.last, input.viewport);
        }
        // Releasing or cancelling keeps the pan: the viewport is view state.
        if (
          input.type === "cancel" ||
          (input.type === "pointer-up" && input.pointerId === state.pointerId)
        ) {
          return {
            state: IDLE,
            effects: [{ type: "cursor", cursor: "default" }],
          };
        }
        return { state, effects: [] };
      }
      case "dragging": {
        if (
          input.type === "pointer-move" &&
          input.pointerId === state.pointerId
        ) {
          return drag(state, input, ctx);
        }
        if (
          input.type === "pointer-up" &&
          input.pointerId === state.pointerId
        ) {
          // The key may have changed without a move or a key event reaching the view.
          if (input.modifiers.mod === state.mod) return release(state);
          const last = preview({ ...state, mod: input.modifiers.mod }, ctx);
          return release(last.state as Dragging);
        }
        if (input.type === "key-down" || input.type === "key-up") {
          return input.modifiers.mod === state.mod
            ? { state, effects: [] }
            : preview({ ...state, mod: input.modifiers.mod }, ctx);
        }
        if (input.type === "cancel") {
          return { state: IDLE, effects: [CLEAR_PREVIEW] };
        }
        return { state, effects: [] };
      }
    }
  },
});
