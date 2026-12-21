/**
 * Where an export's painters actually draw.
 *
 * The scene's painted bounds cover what the geometry knows, but a painter may draw past them:
 * the title under an image symbol is as wide as its text, not as its picture, and an app's
 * painter may add a glow or a label of its own. Before the real paint, the area grown by a
 * margin is painted once at a low resolution on a transparent canvas, and the box of the pixels
 * drawn there is added to the area. Pictures are left out of this pass (a picture stays inside
 * its node), so it loads nothing.
 */
import { type Rect, rect, unionRects } from "../../../core/index.js";
import type { AssetService } from "../assets/asset-service.js";
import { type ExportSceneDeps, paintExport } from "./export-paint.js";
import { padArea } from "./export-size.js";

/** World units around the area in which drawing past the painted bounds is found. */
export const EXTENT_MARGIN = 200;
/** Largest number of pixels of the measuring canvas. */
const MEASURE_PIXELS = 1_000_000;
/** Measuring scale at most: finer brings nothing at the precision an image needs. */
const MAX_MEASURE_SCALE = 0.5;

/** An asset service that draws nothing and loads nothing. */
function noPictures(assets: AssetService): AssetService {
  return { ...assets, drawer: () => ({ drawAsset: () => "drawn" }) };
}

/** The box of the pixels with any alpha, in canvas pixels; undefined when none has. */
function drawnPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): { x0: number; y0: number; x1: number; y1: number } | undefined {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (data[row + x * 4 + 3] === 0) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  return x1 < 0 ? undefined : { x0, y0, x1, y1 };
}

/**
 * `area` grown to cover everything the painters draw near it. One measuring pixel is
 * `1 / scale` world units, so the result is rounded outward by one pixel on every side.
 */
export function drawnExtent(
  document: Document,
  deps: ExportSceneDeps,
  area: Rect<"world">,
): Rect<"world"> {
  const wide = padArea(area, EXTENT_MARGIN);
  const scale = Math.min(
    MAX_MEASURE_SCALE,
    Math.sqrt(MEASURE_PIXELS / (wide.w * wide.h)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(wide.w * scale));
  canvas.height = Math.max(1, Math.ceil(wide.h * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return area;
  try {
    paintExport(
      ctx,
      { ...deps, assets: noPictures(deps.assets) },
      { area: wide, scale, background: "transparent" },
    );
    const box = drawnPixels(
      ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      canvas.width,
      canvas.height,
    );
    if (!box) return area;
    const px = 1 / scale;
    const drawn = rect<"world">(
      wide.x + (box.x0 - 1) * px,
      wide.y + (box.y0 - 1) * px,
      (box.x1 - box.x0 + 3) * px,
      (box.y1 - box.y0 + 3) * px,
    );
    return unionRects(area, drawn);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
