/**
 * Port glyph preset. Draws a circle or square at the anchor (the
 * theme's `portShape`), filled when the port is connected and a ring when it is free, and, when the detail level allows secondary labels, the port's
 * label just inside the node, upright whatever the node rotation. Under the pointer only the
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
    paint(
      ctx,
      { port, position, normal, style, detail, unit, connected, hovered },
    ) {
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
      if (Math.abs(normal.x) >= Math.abs(normal.y)) {
        ctx.textAlign = normal.x < 0 ? "left" : "right";
        ctx.textBaseline = "middle";
      } else {
        ctx.textAlign = "center";
        ctx.textBaseline = normal.y < 0 ? "top" : "bottom";
      }
      ctx.fillText(port.label, x, y);
    },
  };
}
