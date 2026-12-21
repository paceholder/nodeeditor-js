/**
 * The canvas an export paints into, checked before use (D6).
 *
 * Some browsers answer a canvas over their limit with one that draws nothing instead of an
 * error, so the far corner is drawn and read back: a canvas that keeps nothing is too large for
 * this browser, and the export is rejected with the scale that fits the smaller limit.
 */
import type { Rect, Result } from "../../../core/index.js";
import {
  type ImageExportRejection,
  type ImageSize,
  imageSize,
  SMALL_IMAGE_SIZE_LIMITS,
} from "./export-size.js";

/** Whether a pixel drawn in the far corner of the canvas can be read back. */
function keepsPixels(ctx: CanvasRenderingContext2D, size: ImageSize): boolean {
  const x = size.width - 1;
  const y = size.height - 1;
  try {
    // Fresh from a resize, so no transform, clip or alpha of an earlier pass applies.
    ctx.fillStyle = "#000";
    ctx.fillRect(x, y, 1, 1);
    const alpha = ctx.getImageData(x, y, 1, 1).data[3] ?? 0;
    ctx.clearRect(x, y, 1, 1);
    return alpha > 0;
  } catch {
    return false;
  }
}

/**
 * Size `canvas` to the image and return its context, or reject an image this browser cannot
 * hold, giving the largest scale under the smaller limit.
 */
export function prepareCanvas(
  canvas: HTMLCanvasElement,
  size: ImageSize,
  area: Rect<"world">,
  scale: number,
): Result<CanvasRenderingContext2D, ImageExportRejection> {
  const resized = canvas.width !== size.width || canvas.height !== size.height;
  if (resized) {
    canvas.width = size.width;
    canvas.height = size.height;
  }
  const ctx = canvas.getContext("2d");
  // A canvas already probed at this size is known to work.
  if (ctx && (!resized || keepsPixels(ctx, size)))
    return { ok: true, value: ctx };
  // Free the memory at once rather than when the canvas is collected.
  canvas.width = 0;
  canvas.height = 0;
  const small = imageSize(area, scale, SMALL_IMAGE_SIZE_LIMITS);
  if (!small.ok) return small;
  // Within the small limit and still blank: no scale can be promised.
  return {
    ok: false,
    rejection: {
      code: "image-too-large",
      message: `This browser cannot make a canvas of ${size.width} x ${size.height} pixels`,
      entities: [],
    },
  };
}

/** The canvas as a PNG. */
export function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("no PNG from the canvas")),
      "image/png",
    ),
  );
}
