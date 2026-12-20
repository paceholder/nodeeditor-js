// The app's own port glyph: any shape given as SVG path data, empty while the port is free
// and solid once it is connected.
import type { PortGlyphPainter } from "@paceholder/nodeeditor-js/view";

/**
 * Path data around (0, 0). The shapes stay inside a circle of radius 1, the port's radius, so the
 * marks the view draws around a port clear them.
 */
export const DIAMOND = "M 0 -1 L 1 0 L 0 1 L -1 0 Z";
/** Points right, the way a signal flows. */
export const TRIANGLE = "M -0.6 -0.8 L 1 0 L -0.6 0.8 Z";

export function createPathGlyph(data: string): PortGlyphPainter {
  const shape = new Path2D(data);
  return {
    paint(ctx, { port, position, normal, style, unit, connected }) {
      const r = style.portRadius * unit;
      // `normal` points out of the node; what comes in runs against it.
      const way = port.name === "in" ? -1 : 1;
      ctx.save();
      ctx.translate(position.x, position.y);
      ctx.rotate(Math.atan2(way * normal.y, way * normal.x));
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
