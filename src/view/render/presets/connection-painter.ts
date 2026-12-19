/**
 * Connection preset. Strokes the path geometry in world space and draws nothing else: ports
 * show whether they are connected, and arrows or other marks at the ends are decorations.
 * Dashes come from the painter's `dash` option when it is given, otherwise from the theme's
 * `connectionDash` pattern (world units).
 */
import { tracePath } from "../primitives/trace-path.js";
import type { ConnectionPainter } from "../registries/painter-types.js";
import { dashOf } from "../theme/resolve-style.js";

export interface ConnectionPainterOptions {
  /** Dash pattern in multiples of the line width; solid when omitted. */
  readonly dash?: readonly [number, number];
}

export function createConnectionPainter(
  options: ConnectionPainterOptions = {},
): ConnectionPainter {
  return {
    paint(ctx, { path, style, unit }) {
      const w = style.connectionWidth * unit;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = w;
      ctx.strokeStyle = style.connectionColor;
      const themed = dashOf(style);
      if (options.dash) {
        ctx.setLineDash([options.dash[0] * w, options.dash[1] * w]);
      } else if (themed.length > 0) {
        ctx.setLineDash([...themed]);
      }
      ctx.beginPath();
      tracePath(ctx, path);
      ctx.stroke();
      ctx.setLineDash([]);
    },
  };
}
