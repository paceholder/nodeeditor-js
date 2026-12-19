/**
 * The padlock of a node the current drag cannot move: library mechanics, drawn by the scene
 * layer after the painter at every detail level, inside the body's top-right corner so it
 * covers no other node, turning with the node. It is the group frame's padlock at the same
 * on-screen size and line width, in the warning colour with a thin halo in the background
 * colour.
 */
import type { Rect } from "../../../core/index.js";
import { INSET_PX } from "../decorations/decoration-layout.js";
import { drawPadlock } from "../primitives/icons.js";
import type { ThemeTokens } from "../theme/tokens.js";

/** Padlock stroke, CSS pixels: the group frame painter's. */
export const PADLOCK_LINE_PX = 1.5;
/** Width of the ring in the background colour that sets the padlock off the node. */
const HALO_PX = 2;

/**
 * Sizes for one frame. `px` is local units per screen pixel (1 / zoom): the padlock is an icon
 * and keeps its size on screen, strokes included. `lockSizePx` is the side of a group frame's
 * padlock box, so the two padlocks cannot differ.
 */
export interface PadlockScale {
  readonly px: number;
  readonly lockSizePx: number;
}

/** The room the padlock takes in the top-right row, local units. */
function padlockSpan(scale: PadlockScale): number {
  return scale.lockSizePx * scale.px;
}

/** Context transform: node-local space. */
export function drawNodePadlock(
  ctx: CanvasRenderingContext2D,
  bounds: Rect<"local">,
  theme: Pick<ThemeTokens, "warningColor" | "backgroundColor">,
  scale: PadlockScale,
): void {
  const s = padlockSpan(scale);
  const inset = INSET_PX * scale.px;
  const box = {
    x: bounds.x + bounds.w - inset - s,
    y: bounds.y + inset,
    w: s,
    h: s,
  };
  // The halo first, then the padlock over it.
  ctx.fillStyle = theme.backgroundColor;
  ctx.strokeStyle = theme.backgroundColor;
  drawPadlock(ctx, box, true, (PADLOCK_LINE_PX + 2 * HALO_PX) * scale.px);
  ctx.fillStyle = theme.warningColor;
  ctx.strokeStyle = theme.warningColor;
  drawPadlock(ctx, box, true, PADLOCK_LINE_PX * scale.px);
}
