/** Turns a node's hit shape (node-local space) into canvas path commands. */
import type { Shape } from "../../../core/index.js";

/** Add the shape's outline to the current canvas path. Exhaustive over `Shape`. */
export function traceShape(ctx: CanvasRenderingContext2D, shape: Shape): void {
  switch (shape.kind) {
    case "rect": {
      const b = shape.bounds;
      ctx.rect(b.x, b.y, b.w, b.h);
      return;
    }
    case "roundRect": {
      const b = shape.bounds;
      ctx.roundRect(b.x, b.y, b.w, b.h, shape.radius);
      return;
    }
    case "ellipse": {
      const b = shape.bounds;
      ctx.ellipse(
        b.x + b.w / 2,
        b.y + b.h / 2,
        b.w / 2,
        b.h / 2,
        0,
        0,
        Math.PI * 2,
      );
      return;
    }
    case "polygon": {
      const [first, ...rest] = shape.points;
      if (!first) return;
      ctx.moveTo(first.x, first.y);
      for (const p of rest) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      return;
    }
  }
}
