/**
 * Per-frame values shared by every layer painter: backing size, viewport, theme, the
 * composed matrices, and the visible world rectangle used for culling. Built once per
 * painted layer; painters never recompute the transform chain.
 */
import {
  type Affine2,
  affine,
  compose,
  type Rect,
  rect,
  type Viewport,
  viewportMatrix,
  viewportToWorld,
} from "../../../core/index.js";
import { type ResolvedTheme, resolveTheme } from "../theme/resolve-style.js";
import type { ThemeTokens } from "../theme/tokens.js";

export interface PaintFrame {
  /** CSS size of the container. */
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  readonly viewport: Viewport;
  /** The theme with every derived token worked out (`resolveTheme`). */
  readonly theme: ResolvedTheme;
  readonly viewportToDevice: Affine2<"viewport", "device">;
  readonly worldToDevice: Affine2<"world", "device">;
  readonly visibleWorld: Rect<"world">;
}

/**
 * How small sizes that follow the zoom may get: below zoom 0.5, wires, borders and ports keep
 * half their size on screen, so the overview and the minimap stay readable.
 */
const MIN_SIZE_SCALE = 0.5;

/**
 * World units per unit of the theme's widths and radii at `zoom`. With `scaleWithZoom` (the
 * default) they are world units and grow and shrink with the scene, down to `MIN_SIZE_SCALE`;
 * without it they are CSS pixels and keep their size on screen.
 */
export function sizeUnit(
  theme: Pick<ThemeTokens, "scaleWithZoom">,
  zoom: number,
): number {
  return theme.scaleWithZoom ? Math.max(1, MIN_SIZE_SCALE / zoom) : 1 / zoom;
}

export function createPaintFrame(
  size: { width: number; height: number; dpr: number },
  viewport: Viewport,
  theme: ThemeTokens,
): PaintFrame {
  const toDevice = affine<"viewport", "device">(size.dpr, 0, 0, size.dpr, 0, 0);
  const a = viewportToWorld(viewport, { x: 0, y: 0 });
  const b = viewportToWorld(viewport, { x: size.width, y: size.height });
  return {
    ...size,
    viewport,
    theme: resolveTheme(theme),
    viewportToDevice: toDevice,
    worldToDevice: compose(toDevice, viewportMatrix(viewport)),
    visibleWorld: rect(a.x, a.y, b.x - a.x, b.y - a.y),
  };
}

export function setMatrix(ctx: CanvasRenderingContext2D, m: Affine2): void {
  ctx.setTransform(m.a, m.b, m.c, m.d, m.e, m.f);
}
