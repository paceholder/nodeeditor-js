/**
 * Port glyph preset. Draws a circle or square at the anchor (the
 * theme's `portShape`), filled when the port is connected and a ring when it is free, and, when the detail level allows secondary labels, the port's
 * label just inside the node, running the way the node's text runs (`textDirection`), so a
 * rotated node's labels turn with its title and never read upside down. Under the pointer only the
 * mark grows; the label stays as it is. Independent of node
 * painters and geometry: it only receives the anchor position and outward normal.
 */

import { HOVER_SCALE, paintPortMark } from "../primitives/port-mark.js";
import type { PortGlyphPainter } from "../registries/painter-types.js";

export interface PortGlyphOptions {
  /** Label font in world units; default the style's `secondaryFont`. */
  readonly labelFont?: string;
  /** Extra gap between the glyph and its label, in world units. */
  readonly labelGap?: number;
}

export function createPortGlyphPainter(
  options: PortGlyphOptions = {},
): PortGlyphPainter {
  const gap = options.labelGap ?? 4;
  return {
    // Only the mark grows under the pointer; the label keeps its size and place.
    drawsHover: true,
    paint(ctx, input) {
      const {
        port,
        position,
        normal,
        style,
        detail,
        unit,
        connected,
        hovered,
      } = input;
      const r = style.portRadius * unit;
      const grown = hovered ? r * HOVER_SCALE : r;
      paintPortMark(ctx, position, style, grown, unit, connected);

      if (!detail.secondaryLabels || !port.label) return;
      // The label sits on the inward side of the anchor.
      const off = r + gap * unit;
      const x = position.x - normal.x * off;
      const y = position.y - normal.y * off;
      // Quieter and smaller than the title: the theme's secondary text.
      ctx.fillStyle = style.secondaryTextColor;
      ctx.font = options.labelFont ?? style.secondaryFont;
      // Laid out in the node's text frame, so a rotated node's labels turn with its title
      // instead of colliding side by side along its top or bottom edge.
      const t = input.textDirection;
      const nx = normal.x * t.x + normal.y * t.y;
      const ny = -normal.x * t.y + normal.y * t.x;
      if (Math.abs(nx) >= Math.abs(ny)) {
        ctx.textAlign = nx < 0 ? "left" : "right";
        ctx.textBaseline = "middle";
      } else {
        ctx.textAlign = "center";
        ctx.textBaseline = ny < 0 ? "top" : "bottom";
      }
      if (t.x !== 1) {
        const angle = Math.atan2(t.y, t.x);
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.fillText(port.label, 0, 0);
        ctx.rotate(-angle);
        ctx.translate(-x, -y);
      } else {
        ctx.fillText(port.label, x, y);
      }
    },
  };
}
