/** What the release of a node drag commits: a move, or a move joined with its connections. */
import type { Command } from "../../../core/index.js";
import { type Dragging, joinedPairs, preview, snapped } from "./move-drag.js";
import { connectOf } from "./pair-evaluation.js";
import type { ToolContext } from "./tool-types.js";

type MoveNodes = Extract<Command, { kind: "moveNodes" }>;

function moveOf({ movable, offset, drop }: Dragging): MoveNodes {
  return {
    kind: "moveNodes",
    moves: movable.map((m) => ({
      node: m.id,
      position: { x: m.position.x + offset.x, y: m.position.y + offset.y },
    })),
    ...(drop.membership.length > 0 ? { membership: drop.membership } : {}),
  };
}

/** What a release commits: the move, together with the connections of the joined pairs. */
export function releaseCommand(
  state: Dragging,
  ctx: ToolContext,
): Command | undefined {
  let last = state;
  const pairs = ctx.options.holdToConnect ? joinedPairs(state) : [];
  if (pairs.length > 0) {
    const move = moveOf(state);
    const joined: Command = {
      ...move,
      kind: "moveAndConnect",
      connects: pairs.map(connectOf),
    };
    // Also at a zero offset: ports that already touched are joined where they are.
    if (ctx.plan(joined).kind === "ready") return joined;
    // Nothing is connected, so only the move is left; where the ports cannot be put together
    // (outside the world range) it goes where the snapping mode alone puts it.
    if (ctx.plan(move).kind !== "ready")
      last = preview(
        snapped(state, ctx, { ...ctx.options, portSnapping: false }),
        ctx,
      ).state;
  }
  const { movable, offset } = last;
  // A zero offset (after snapping) or nothing movable commits nothing.
  return movable.length > 0 && (offset.x !== 0 || offset.y !== 0)
    ? moveOf(last)
    : undefined;
}
