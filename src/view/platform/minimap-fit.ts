/**
 * The minimap's picture of the whole document. The picture shows one world rectangle, the
 * fitted area: the document's bounds united with the area the main view shows, plus a margin.
 * It is scaled by one factor into a box that has the main view's shape and centred, so the
 * frame (the main view's area) always lies inside the box. Screen position is world position
 * times zoom plus pan; the minimap paints with its own zoom and pan derived here, and keeps
 * no viewport of its own.
 */
import type { Point, Rect, Viewport } from "../../core/index.js";

/** The margin round the fitted area, as a fraction of the box's width. */
export const FIT_MARGIN = 0.06;

type Size = { readonly width: number; readonly height: number };
type World = Rect<"world">;

export interface MinimapFit {
  /** CSS pixels. */
  readonly width: number;
  /** CSS pixels: the main view's shape at the minimap's width. */
  readonly height: number;
  /** Box pixels per world unit. */
  readonly scale: number;
  /** The viewport the minimap paints with. */
  readonly viewport: Viewport;
  /** The area the main view shows, in box pixels. */
  readonly frame: {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
  };
  /** The world point under a point of the box (box pixels). */
  toWorld(x: number, y: number): Point<"world">;
}

/** The world area the main view shows. */
export function viewArea(main: Viewport, mainSize: Size): World {
  return {
    x: -main.panX / main.zoom,
    y: -main.panY / main.zoom,
    w: mainSize.width / main.zoom,
    h: mainSize.height / main.zoom,
  } as World;
}

/** The document's bounds united with the area the main view shows. */
export function fitArea(
  main: Viewport,
  mainSize: Size,
  document: World | undefined,
): World {
  const view = viewArea(main, mainSize);
  if (!document) return view;
  const x = Math.min(view.x, document.x);
  const y = Math.min(view.y, document.y);
  const right = Math.max(view.x + view.w, document.x + document.w);
  const bottom = Math.max(view.y + view.h, document.y + document.h);
  return { x, y, w: right - x, h: bottom - y } as World;
}

/**
 * The picture of `area` in a box `width` wide with the main view's shape. Undefined while the
 * main view, the width or the area has no usable size. The frame is inside the box when `area`
 * holds the main view's area, as `fitArea` makes it.
 */
export function fitMinimap(
  main: Viewport,
  mainSize: Size,
  width: number,
  area: World,
): MinimapFit | undefined {
  if (!(mainSize.width > 0) || !(mainSize.height > 0) || !(width > 0)) {
    return undefined;
  }
  if (!(area.w > 0) || !(area.h > 0) || !(main.zoom > 0)) return undefined;
  const height = (mainSize.height * width) / mainSize.width;
  const margin = FIT_MARGIN * width;
  const scale = Math.min(
    (width - 2 * margin) / area.w,
    (height - 2 * margin) / area.h,
  );
  const panX = width / 2 - (area.x + area.w / 2) * scale;
  const panY = height / 2 - (area.y + area.h / 2) * scale;
  const view = viewArea(main, mainSize);
  const toWorld = (x: number, y: number): Point<"world"> =>
    ({ x: (x - panX) / scale, y: (y - panY) / scale }) as Point<"world">;
  return {
    width,
    height,
    scale,
    viewport: { zoom: scale, panX, panY },
    frame: {
      x: view.x * scale + panX,
      y: view.y * scale + panY,
      w: view.w * scale,
      h: view.h * scale,
    },
    toWorld,
  };
}
