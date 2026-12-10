// Two custom node painters. A painter is an object with one method; the canvas is already
// moved to the node's own space (origin at the middle of its body, one unit per world
// unit), and saved and restored around the call. It draws on the canvas, so it is cheap
// for thousands of nodes and stays crisp at every zoom, but it cannot take input.
//
// Both start from the card painter, called first, and draw their content on top of it.
// What a lamp or a tank shows is the page's own computation (model.ts), handed in as a
// function: the painter only draws.
import type { NodeRecord } from "@paceholder/nodeeditor-js";
import {
  createCardPainter,
  type NodePainter,
} from "@paceholder/nodeeditor-js/view";

const TITLE_HEIGHT = 28;
const GLOW = "#ffc24a";
const WATER = "#3d8bd9";

/** A bulb that glows while `lit(node)` says so. */
export function createLampPainter(
  lit: (node: NodeRecord) => boolean,
): NodePainter {
  // The card painter draws the body, the title bar, the title and "on" or "off" at the
  // bar's right end; this painter adds the bulb.
  const card = createCardPainter({
    secondaryOf: (node) => (lit(node) ? "on" : "off"),
  });
  return {
    paint(ctx, input) {
      card.paint(ctx, input);
      const { node, bounds, style, detail, unit } = input;
      // The content shows at full detail only, the zoom where the page shows its HTML
      // controls, so painted and HTML content appear and go together.
      if (detail.level !== "full") return;
      const on = lit(node);
      const cx = bounds.x + bounds.w * 0.6;
      const cy = bounds.y + TITLE_HEIGHT + (bounds.h - TITLE_HEIGHT) / 2;
      const r = 20;
      if (on) {
        const glow = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 2);
        glow.addColorStop(0, "rgba(255, 194, 74, 0.55)");
        glow.addColorStop(1, "rgba(255, 194, 74, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4);
      }
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = on ? GLOW : style.nodeFill;
      ctx.fill();
      ctx.lineWidth = style.nodeLineWidth * unit;
      ctx.strokeStyle = on ? GLOW : style.nodeStroke;
      ctx.stroke();
    },
  };
}

/** A vessel filled to `level(node)` percent, with the number; empty and "–" when unknown. */
export function createTankPainter(
  level: (node: NodeRecord) => number | undefined,
): NodePainter {
  // The card painter draws the body, the title bar and the title; this one adds to it.
  const card = createCardPainter();
  return {
    paint(ctx, input) {
      card.paint(ctx, input);
      const { node, bounds, style, detail, unit } = input;
      if (detail.level !== "full") return; // as the lamp: full detail only
      const value = level(node);
      const share = Math.min(1, Math.max(0, (value ?? 0) / 100));
      const vessel = {
        x: bounds.x + 36,
        y: bounds.y + TITLE_HEIGHT + 10,
        w: bounds.w - 50,
        h: bounds.h - TITLE_HEIGHT - 22,
      };
      ctx.beginPath();
      ctx.roundRect(vessel.x, vessel.y, vessel.w, vessel.h, 6);
      ctx.save();
      ctx.clip();
      ctx.fillStyle = WATER;
      const filled = vessel.h * share;
      ctx.fillRect(vessel.x, vessel.y + vessel.h - filled, vessel.w, filled);
      ctx.restore();
      ctx.lineWidth = style.nodeLineWidth * unit;
      ctx.strokeStyle = style.nodeStroke;
      ctx.stroke();
      ctx.font = style.font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = share > 0.55 ? "#ffffff" : style.textColor;
      ctx.fillText(
        value === undefined ? "–" : `${Math.round(value)}%`,
        vessel.x + vessel.w / 2,
        vessel.y + vessel.h / 2,
      );
    },
  };
}
