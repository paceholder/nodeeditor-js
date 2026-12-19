/**
 * Card node preset painter. A rounded body with a soft shadow and a tinted title bar closed by
 * a divider line; the title, semibold, is fitted to the bar with cached text measurement and
 * an optional secondary label sits at the bar's right end. A hovered node's border is one
 * step brighter. The bar height must match the card geometry's `titleHeight`
 * (both default to 28). Port labels are drawn by the port glyph preset, which receives
 * each port's anchor from the scene, so this painter needs no port data.
 */
import type { NodeRecord } from "../../../core/index.js";
import type { NodePainter } from "../registries/painter-types.js";
import { restyleFont } from "../theme/derive.js";
import { payloadString } from "./image-symbol-painter.js";
import { createTextMeasurer } from "./text-measure.js";

export interface CardPainterOptions {
  readonly titleHeight?: number;
  /** Secondary label of a node; defaults to a string `subtitle` field of its payload. */
  readonly secondaryOf?: (node: NodeRecord) => string | undefined;
  /** Font of the secondary label; default the style's `secondaryFont`. */
  readonly secondaryFont?: string;
}

const PAD = 8;
/** The card's shadow: blur and drop, CSS pixels. */
const SHADOW_BLUR_PX = 5;
const SHADOW_DROP_PX = 1.5;

export function createCardPainter(
  options: CardPainterOptions = {},
): NodePainter {
  const barH = options.titleHeight ?? 28;
  const secondaryOf =
    options.secondaryOf ?? ((n) => payloadString(n.payload, "subtitle"));
  // Per painter instance, never module-level.
  const measurer = createTextMeasurer();
  // The title is the style's font made semibold, worked out once per font.
  let lastFont = "";
  let lastTitle = "";
  const titleFont = (font: string): string => {
    if (font !== lastFont) {
      lastFont = font;
      lastTitle = restyleFont(font, { weight: 600 });
    }
    return lastTitle;
  };
  return {
    // The hovered border is brighter, so the scene repaints when the pointer enters or leaves.
    repaintOnHover: true,
    paint(ctx, { node, bounds, style, detail, unit, state }) {
      ctx.beginPath();
      ctx.roundRect(bounds.x, bounds.y, bounds.w, bounds.h, style.nodeRadius);
      ctx.fillStyle = style.nodeFill;
      if (detail.level === "full") {
        // Shadows ignore the transform: scale CSS pixels to device pixels by hand.
        const t = ctx.getTransform();
        const device = Math.hypot(t.a, t.b) * unit;
        ctx.save();
        ctx.shadowColor = style.nodeShadowColor;
        ctx.shadowBlur = SHADOW_BLUR_PX * device;
        ctx.shadowOffsetY = SHADOW_DROP_PX * device;
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fill();
      }

      // Title bar: the body's rounded top, clipped, closed by a divider.
      const bar = Math.min(barH, bounds.h);
      ctx.save();
      ctx.clip();
      ctx.fillStyle = style.nodeHeaderFill;
      ctx.fillRect(bounds.x, bounds.y, bounds.w, bar);
      if (bar < bounds.h) {
        ctx.fillStyle = style.nodeDividerColor;
        ctx.fillRect(bounds.x, bounds.y + bar - unit / 2, bounds.w, unit);
      }
      ctx.restore();

      ctx.lineWidth = style.nodeLineWidth * unit;
      ctx.beginPath();
      ctx.roundRect(bounds.x, bounds.y, bounds.w, bounds.h, style.nodeRadius);
      ctx.strokeStyle = state.hovered
        ? style.nodeHoverStroke
        : style.nodeStroke;
      ctx.stroke();

      if (!detail.title) return;
      const midY = bounds.y + barH / 2;
      const secondary = detail.secondaryLabels ? secondaryOf(node) : undefined;
      ctx.textBaseline = "middle";
      let titleRoom = bounds.w - 2 * PAD;
      if (secondary) {
        ctx.font = options.secondaryFont ?? style.secondaryFont;
        const text = measurer.fit(ctx, secondary, bounds.w * 0.4);
        ctx.fillStyle = style.secondaryTextColor;
        ctx.textAlign = "right";
        ctx.fillText(text, bounds.x + bounds.w - PAD, midY);
        titleRoom -= measurer.width(ctx, text) + PAD;
      }
      if (node.title) {
        ctx.font = titleFont(style.font);
        ctx.fillStyle = style.textColor;
        ctx.textAlign = "left";
        ctx.fillText(
          measurer.fit(ctx, node.title, Math.max(0, titleRoom)),
          bounds.x + PAD,
          midY,
        );
      }
    },
  };
}
