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
 *
 * With `holdToConnect` on, ports that port snapping has put together are joined once they have
 * been held (`hold-to-connect.ts`), and the same release connects them, wherever the node has
 * been pulled since; `move-drag.ts` has the drag itself.
 */

import type { Point } from "../../../core/index.js";
import { deepFreeze } from "../../platform/deep-freeze.js";
import {
  applySelectionChange,
  type SelectionChange,
  type SelectionKey,
} from "../selection/selection-model.js";
import { distancePx, dragThreshold } from "./interaction-options.js";
import {
  CLEAR_PREVIEW,
  type Dragging,
  drag,
  involvedIn,
  modifiers,
  startDrag,
  tick,
  verdict,
} from "./move-drag.js";
import { releaseCommand } from "./move-release.js";
import {
  keyOf,
  pan,
  pinned,
  type Target,
  targetOf,
} from "./select-move-target.js";
import type {
  PointerDownInput,
  PointerType,
  Tool,
  ToolContext,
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
  | Dragging;

const IDLE: SelectMoveState = { kind: "idle" };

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

function release(
  state: Dragging,
  ctx: ToolContext,
): Transition<SelectMoveState> {
  const command = releaseCommand(state, ctx);
  return {
    state: IDLE,
    effects: command
      ? [CLEAR_PREVIEW, { type: "commit", command }]
      : [CLEAR_PREVIEW],
  };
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
  needsTicks: (state) =>
    state.kind === "dragging" && state.hold.kind === "holding",
  involved(state) {
    switch (state.kind) {
      case "idle":
      case "panning":
        return [];
      case "pressed":
        return [state.target.id];
      case "dragging":
        return involvedIn(state);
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
          // A key may have changed without a move or a key event reaching the view.
          return release(modifiers(state, input, ctx).state, ctx);
        }
        if (input.type === "key-down" || input.type === "key-up")
          return modifiers(state, input, ctx);
        if (input.type === "tick") return tick(state, input.time, ctx);
        if (input.type === "verdict") return verdict(state, ctx);
        if (input.type === "cancel") {
          return { state: IDLE, effects: [CLEAR_PREVIEW] };
        }
        return { state, effects: [] };
      }
    }
  },
});
