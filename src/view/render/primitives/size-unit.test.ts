import { describe, expect, it } from "vitest";
import { sizeUnit } from "./frame.js";

describe("Widths and port radii follow the zoom, down to half their size", () => {
  it("with scaleWithZoom they are world units from zoom 0.5 up", () => {
    for (const zoom of [0.5, 1, 4])
      expect(sizeUnit({ scaleWithZoom: true }, zoom)).toBe(1);
  });

  it("below zoom 0.5 they keep half their size on screen", () => {
    // At zoom 0.1 a 2-unit wire is 2 x 5 = 10 world units: 1 CSS pixel.
    expect(sizeUnit({ scaleWithZoom: true }, 0.1) * 0.1).toBeCloseTo(0.5);
  });

  it("without scaleWithZoom they are CSS pixels at every zoom", () => {
    for (const zoom of [0.1, 1, 4])
      expect(sizeUnit({ scaleWithZoom: false }, zoom) * zoom).toBeCloseTo(1);
  });
});
