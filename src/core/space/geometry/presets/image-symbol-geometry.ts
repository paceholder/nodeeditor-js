/**
 * Image-symbol geometry preset.
 *
 * The body is a rectangle of the stored size centered on the node origin. The hit shape is
 * that rectangle unless the type supplies an outline polygon. A band under the body holds the
 * node's title (see `labelHeight`), as wide as the title (see `labelWidth`). Port anchors
 * resolve in
 * order: the port's durable placement; then the type-level placement; then even
 * distribution along two sides, the ports alternating in model order. A placement without an
 * orientation faces out of the nearest body edge.
 */
import type {
  NodeRecord,
  PortPlacement,
  PortRecord,
} from "../../../data/model/records.js";
import type { Vec2 } from "../../../data/model/values.js";
import {
  DEFAULT_CAPTURE_RADIUS_PX,
  type NodeGeometry,
  type NodeView,
  type PortAnchor,
} from "../node-geometry.js";
import { anchorFromPlacement, evenAnchors } from "../port-layout.js";
import { inflateRect } from "../rect.js";
import { polygonShape, rectShape, type Shape } from "../shapes.js";
import { type Rect, rect } from "../spaces.js";

export interface ImageSymbolOptions {
  /** Outline polygon as fractions (0..1) of the body box; defaults to the body rectangle. */
  readonly outline?: readonly Vec2[];
  /** Type-level placement for ports without durable placement. */
  readonly typePlacement?: (
    port: PortRecord,
    index: number,
  ) => PortPlacement | undefined;
  readonly captureRadiusPx?: number;
  /** Extra painted margin around the body (shadow, glow) in world units. */
  readonly paintedMargin?: number;
  /**
   * Height of the title drawn under the symbol, in world units (default 20: the painter's
   * 4-unit gap and one line of the 13-pixel theme font); 0 when the painter draws none.
   */
  readonly labelHeight?: number;
  /**
   * Width of a node's title in world units, when the app can measure it. Default: estimated
   * from the title's length at `labelFontSize`, generously, since core cannot measure text.
   */
  readonly labelWidth?: (node: NodeRecord) => number;
  /** Font size of the title in world units, for the estimated width (default 13, the theme's). */
  readonly labelFontSize?: number;
}

const DEFAULT_LABEL_HEIGHT = 20;
const DEFAULT_LABEL_FONT_SIZE = 13;
/**
 * Estimated width of one character as a share of the font size: above the average of common
 * sans-serif fonts (about 0.55), so a title of ordinary letters fits.
 */
const CHAR_WIDTH = 0.6;
/** The halo the painter strokes around the title, both sides together. */
const LABEL_HALO = 4;

/** The estimated width of a title in world units; 0 for none. */
export function estimateLabelWidth(title: string, fontSize: number): number {
  return title.length === 0
    ? 0
    : [...title].length * fontSize * CHAR_WIDTH + LABEL_HALO;
}

export function bodyOf(view: NodeView): Rect<"local"> {
  const { width, height } = view.node.size;
  return rect(-width / 2, -height / 2, width, height);
}

export function createImageSymbolGeometry(
  options: ImageSymbolOptions = {},
): NodeGeometry {
  const radius = options.captureRadiusPx ?? DEFAULT_CAPTURE_RADIUS_PX;
  const margin = options.paintedMargin ?? 0;
  const labelHeight = options.labelHeight ?? DEFAULT_LABEL_HEIGHT;
  const fontSize = options.labelFontSize ?? DEFAULT_LABEL_FONT_SIZE;
  const titleWidth =
    options.labelWidth ??
    ((node: NodeRecord) => estimateLabelWidth(node.title ?? "", fontSize));
  return {
    // The title's width sizes the label band, so a rename rebuilds the node and its frame.
    ...(labelHeight > 0 ? { dependsOn: ["title"] as const } : {}),
    bodyBounds: bodyOf,
    // Kept for every node, titled or not; only its width follows the title.
    labelBelow: () => labelHeight,
    ...(labelHeight > 0
      ? { labelWidth: (view: NodeView) => titleWidth(view.node) }
      : {}),
    hitShape(view): Shape {
      const body = bodyOf(view);
      if (options.outline) {
        const poly = polygonShape(
          options.outline.map((f) => ({
            x: body.x + f.x * body.w,
            y: body.y + f.y * body.h,
          })),
        );
        if (poly.ok) return poly.value;
      }
      return rectShape(body);
    },
    paintedBounds: (view) => inflateRect(bodyOf(view), margin),
    anchors(view): readonly PortAnchor[] {
      const body = bodyOf(view);
      const placed = new Map<string, PortAnchor>();
      const unplaced: PortRecord[] = [];
      view.ports.forEach((port, index) => {
        const placement =
          port.placement ?? options.typePlacement?.(port, index);
        if (placement) {
          placed.set(
            port.id,
            anchorFromPlacement(port, placement, body, radius),
          );
        } else unplaced.push(port);
      });
      const even = evenAnchors(unplaced, body, "horizontal", radius);
      return view.ports.flatMap((port) => {
        const anchor = placed.get(port.id) ?? even.get(port.id);
        return anchor ? [anchor] : [];
      });
    },
  };
}
