/**
 * The ghost of content dragged in from outside: a translucent box with the item's icon in
 * its tint and the title below. A refused drop draws the box in the theme's error colour.
 * Context starts in world space. Never part of the model.
 */
import type { Rect } from "../../../../core/index.js";
import type { AssetDrawer } from "../../assets/asset-types.js";
import type { PaintFrame } from "../../primitives/frame.js";
import { iconTintOf } from "../../theme/resolve-style.js";

export interface DropGhost {
  readonly rect: Rect<"world">;
  readonly title?: string;
  readonly icon?: { readonly asset: string; readonly tint?: string };
  readonly refused: boolean;
}

const TITLE_GAP = 4;

export function paintDropGhost(
  ctx: CanvasRenderingContext2D,
  frame: PaintFrame,
  assets: AssetDrawer,
  ghost: DropGhost,
): void {
  const { theme } = frame;
  const { rect } = ghost;
  const unit = theme.screenSpaceLines ? 1 / frame.viewport.zoom : 1;
  ctx.save();
  ctx.globalAlpha = 0.7;
  ctx.fillStyle = theme.nodeFill;
  ctx.strokeStyle = ghost.refused ? theme.errorColor : theme.nodeStroke;
  ctx.lineWidth = theme.nodeLineWidth * unit;
  ctx.setLineDash([6 * unit, 4 * unit]);
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, theme.nodeRadius);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  if (ghost.icon) {
    assets.drawAsset(
      ghost.icon.asset,
      rect as unknown as Rect<"local">,
      ghost.icon.tint ?? iconTintOf(theme),
    );
  }
  if (ghost.title) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = ghost.refused ? theme.errorColor : theme.textColor;
    ctx.font = theme.font;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(
      ghost.title,
      rect.x + rect.w / 2,
      rect.y + rect.h + TITLE_GAP * unit,
    );
  }
  ctx.restore();
}
