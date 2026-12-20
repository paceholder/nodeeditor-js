// The app's own port glyph: any shape given as SVG path data, empty while the port is free
// and solid once it is connected.
import type { PortGlyphPainter } from "@paceholder/nodeeditor-js/view";

/**
 * Path data around (0, 0). The shapes stay inside a circle of radius 1, the port's radius, so the
 * marks the view draws around a port clear them.
 */
export const DIAMOND = "M 0 -1 L 1 0 L 0 1 L -1 0 Z";
export const STAR =
  "M 0 -1 L 0.29 -0.4 L 0.95 -0.31 L 0.48 0.15 L 0.59 0.81 L 0 0.5 L -0.59 0.81 L -0.48 0.15 L -0.95 -0.31 L -0.29 -0.4 Z";

export function createPathGlyph(data: string): PortGlyphPainter {
  const shape = new Path2D(data);
  return {
    paint(ctx, { position, style, unit, connected }) {
      const r = style.portRadius * unit;
      ctx.save();
      ctx.translate(position.x, position.y);
      ctx.scale(r, r);
      ctx.fillStyle = connected ? style.portFill : style.nodeFill;
      ctx.fill(shape);
      ctx.strokeStyle = style.portFill;
      ctx.lineWidth = (1.5 * unit) / r;
      ctx.stroke(shape);
      ctx.restore();
    },
  };
}
