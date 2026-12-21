/**
 * The size of an exported image, worked out before any canvas is made.
 *
 * Browsers limit a canvas in side and in area, and some answer a canvas over the limit with a
 * blank picture instead of an error. An export checks the size here first, then probes the
 * canvas it made (`export-canvas.ts`) for the browsers whose limit is lower than these.
 */
import {
  type Rect,
  type Rejection,
  type Result,
  rect,
} from "../../../core/index.js";

export interface ImageSizeLimits {
  /** Longest side in pixels. */
  readonly side: number;
  /** Largest area in pixels. */
  readonly area: number;
}

/**
 * The limits of desktop Chromium and Safari: 16,384 pixels on a side and 16,384 x 16,384 in
 * area. Firefox allows more, so these hold for all three.
 */
export const IMAGE_SIZE_LIMITS: ImageSizeLimits = Object.freeze({
  side: 16_384,
  area: 268_435_456,
});

/**
 * The limits where a canvas is smaller (Safari on iPhone and iPad, 4,096 x 4,096 in area):
 * used when the probe finds a canvas within `IMAGE_SIZE_LIMITS` blank.
 */
export const SMALL_IMAGE_SIZE_LIMITS: ImageSizeLimits = Object.freeze({
  side: 16_384,
  area: 16_777_216,
});

/** A rejected export. `largestScale` is given when the image was too large. */
export interface ImageExportRejection extends Rejection {
  /** The largest scale whose image fits the limits, for an `image-too-large` rejection. */
  readonly largestScale?: number;
}

export interface ImageSize {
  readonly width: number;
  readonly height: number;
}

const pixels = (length: number, scale: number): number =>
  Math.ceil(length * scale);

function fits(area: Rect<"world">, scale: number, limits: ImageSizeLimits) {
  const width = pixels(area.w, scale);
  const height = pixels(area.h, scale);
  return (
    width <= limits.side &&
    height <= limits.side &&
    width * height <= limits.area
  );
}

/**
 * The largest scale whose image of `area` fits `limits`, rounded down to three significant
 * digits so it reads well in a message.
 */
export function largestScale(
  area: Rect<"world">,
  limits: ImageSizeLimits,
): number {
  const exact = Math.min(
    limits.side / area.w,
    limits.side / area.h,
    Math.sqrt(limits.area / (area.w * area.h)),
  );
  const step = 10 ** (Math.floor(Math.log10(exact)) - 2);
  let scale = Math.floor(exact / step) * step;
  // Rounding a side up to whole pixels can still go over: step down until it fits.
  while (scale > step && !fits(area, scale, limits)) scale -= step;
  return Number(scale.toPrecision(3));
}

/** The area grown by `padding` world units on every side. */
export function padArea(area: Rect<"world">, padding: number): Rect<"world"> {
  return rect(
    area.x - padding,
    area.y - padding,
    area.w + 2 * padding,
    area.h + 2 * padding,
  );
}

/**
 * The image size of `area` at `scale` image pixels per world unit, or why there is none: an
 * empty area has nothing to export, and an image over the limits is too large.
 */
export function imageSize(
  area: Rect<"world"> | undefined,
  scale: number,
  limits: ImageSizeLimits = IMAGE_SIZE_LIMITS,
): Result<ImageSize, ImageExportRejection> {
  if (!area || !(area.w > 0) || !(area.h > 0)) {
    return {
      ok: false,
      rejection: {
        code: "nothing-to-export",
        message: "The area to export is empty",
        entities: [],
      },
    };
  }
  const width = pixels(area.w, scale);
  const height = pixels(area.h, scale);
  if (fits(area, scale, limits)) return { ok: true, value: { width, height } };
  const largest = largestScale(area, limits);
  return {
    ok: false,
    rejection: {
      code: "image-too-large",
      message: `An image of ${width} x ${height} pixels is over the limit; the largest scale that fits is ${largest}`,
      entities: [],
      largestScale: largest,
    },
  };
}
