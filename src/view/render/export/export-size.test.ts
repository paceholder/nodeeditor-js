import { describe, expect, it } from "vitest";
import { rect } from "../../../core/index.js";
import {
  IMAGE_SIZE_LIMITS,
  imageSize,
  largestScale,
  padArea,
  SMALL_IMAGE_SIZE_LIMITS,
} from "./export-size.js";

describe("impossible exports are rejected", () => {
  it("gives the image size of an area at a scale, rounding each side up to whole pixels", () => {
    expect(imageSize(rect<"world">(0, 0, 100.2, 50), 2)).toEqual({
      ok: true,
      value: { width: 201, height: 100 },
    });
  });

  it("rejects an image longer than the side limit, with the largest scale that fits", () => {
    const area = rect<"world">(0, 0, 10_000, 100);
    const result = imageSize(area, 2);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.rejection.code).toBe("image-too-large");
    expect(result.rejection.largestScale).toBe(1.63);
    expect(imageSize(area, 1.63).ok).toBe(true);
    expect(imageSize(area, 1.64).ok).toBe(false);
  });

  it("rejects an image over the area limit although each side fits", () => {
    // 15,000 pixels on a side fits both limits; 225 million pixels fits only the large area.
    const area = rect<"world">(0, 0, 6_000, 6_000);
    expect(imageSize(area, 2.5).ok).toBe(true);
    const small = imageSize(area, 2.5, SMALL_IMAGE_SIZE_LIMITS);
    expect(small.ok).toBe(false);
    if (small.ok) return;
    expect(small.rejection.code).toBe("image-too-large");
    expect(small.rejection.largestScale).toBe(0.682);
  });

  it("the suggested scale always fits, also when rounding the sides up would not", () => {
    for (const w of [1, 7.3, 333.3, 4_097, 12_345.6]) {
      for (const h of [1, 9.9, 4_096, 20_000]) {
        const area = rect<"world">(0, 0, w, h);
        for (const limits of [IMAGE_SIZE_LIMITS, SMALL_IMAGE_SIZE_LIMITS]) {
          const scale = largestScale(area, limits);
          expect(scale).toBeGreaterThan(0);
          expect(imageSize(area, scale, limits).ok).toBe(true);
        }
      }
    }
  });

  it("rejects an empty area as having nothing to export", () => {
    for (const area of [
      undefined,
      rect<"world">(0, 0, 0, 10),
      rect<"world">(0, 0, 10, 0),
    ]) {
      const result = imageSize(area, 2);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.rejection.code).toBe("nothing-to-export");
    }
  });

  it("pads an area on every side", () => {
    expect(padArea(rect<"world">(10, 20, 30, 40), 16)).toEqual(
      rect<"world">(-6, 4, 62, 72),
    );
  });
});
