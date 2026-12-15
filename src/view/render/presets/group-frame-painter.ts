/**
 * Default group frame painter: a filled rounded rectangle, a border, the title in the
 * title strip and a pin and a padlock in the strip's corner. States differ by more than color:
 * the border is dashed when idle, solid and thicker when selected, and doubled while a
 * dragged node is about to join; the padlock is drawn closed or open.
 */
import { drawPadlock, drawPin } from "../primitives/icons.js";
import type { GroupFramePainter } from "../registries/painter-types.js";
import { createTextMeasurer } from "./text-measure.js";

const PAD = 8;

export function createGroupFramePainter(): GroupFramePainter {
  // Per painter instance, never module-level.
  const measurer = createTextMeasurer();
  return {
    paint(ctx, input) {
      const { group, frame, titleStrip, lockBox, pinBox } = input;
      const { style, theme, unit, state } = input;
      const outline = (inset: number): void => {
        ctx.beginPath();
        ctx.roundRect(
          frame.x + inset,
          frame.y + inset,
          Math.max(0, frame.w - 2 * inset),
          Math.max(0, frame.h - 2 * inset),
          Math.max(0, theme.groupRadius - inset),
        );
      };
      outline(0);
      ctx.fillStyle = style.groupFill;
      ctx.fill();

      if (state.joinTarget) {
        ctx.setLineDash([]);
        ctx.strokeStyle = theme.groupJoinColor;
        ctx.lineWidth = 2 * unit;
        ctx.stroke();
        outline(4 * unit);
        ctx.stroke();
      } else if (state.selected) {
        ctx.setLineDash([]);
        ctx.strokeStyle = theme.selectionColor;
        ctx.lineWidth = theme.selectionWidth * unit;
        ctx.stroke();
      } else {
        ctx.setLineDash([6 * unit, 4 * unit]);
        ctx.strokeStyle = style.groupStroke;
        ctx.lineWidth = unit;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (input.detail.level === "overview") return;
      ctx.strokeStyle = style.groupTitleColor;
      ctx.fillStyle = style.groupTitleColor;
      drawPadlock(ctx, lockBox, group.locked, 1.5 * unit);
      drawPin(ctx, pinBox, group.pinned, 1.5 * unit);
      if (!input.detail.title || group.title === "") return;
      ctx.font = theme.font;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      const room = pinBox.x - titleStrip.x - 2 * PAD;
      ctx.fillText(
        measurer.fit(ctx, group.title, Math.max(0, room)),
        titleStrip.x + PAD,
        titleStrip.y + titleStrip.h / 2,
      );
    },
  };
}
