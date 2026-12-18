/**
 * The minimap's picture of the main view: the same area, scaled down. Screen position is
 * world position times zoom plus pan, so a picture `scale` times the size of the main view
 * has the zoom and the pan multiplied by `scale`, and shows every entity at the same
 * relative position from corner to corner.
 */
import type { Viewport } from "../../core/index.js";

export interface MinimapGeometry {
  /** CSS pixels. */
  readonly width: number;
  /** CSS pixels: the main view's shape at the minimap's width. */
  readonly height: number;
  /** The minimap's width over the main view's width. */
  readonly scale: number;
  /** The viewport the minimap paints with. */
  readonly viewport: Viewport;
}

/** Undefined while the main view or the wanted width has no usable size. */
export function mirrorViewport(
  main: Viewport,
  mainSize: { readonly width: number; readonly height: number },
  width: number,
): MinimapGeometry | undefined {
  if (!(mainSize.width > 0) || !(mainSize.height > 0) || !(width > 0)) {
    return undefined;
  }
  const scale = width / mainSize.width;
  return {
    width,
    height: mainSize.height * scale,
    scale,
    viewport: {
      zoom: main.zoom * scale,
      panX: main.panX * scale,
      panY: main.panY * scale,
    },
  };
}
