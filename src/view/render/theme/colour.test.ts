import { describe, expect, it } from "vitest";
import { colourToSrgb, fadeColour, mixColour, readableOn } from "./colour.js";

/** The channels of `#rrggbb`, to compare within a tolerance. */
const channels = (c: string | undefined): number[] =>
  c ? [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16)) : [];
const near = (c: string | undefined, want: number[], tol = 2) => {
  const got = channels(c);
  expect(got).toHaveLength(3);
  for (const [i, v] of got.entries()) {
    expect(Math.abs(v - (want[i] ?? 0)), `${c}`).toBeLessThanOrEqual(tol);
  }
};

describe("converting a computed colour to sRGB", () => {
  it("passes sRGB forms through: hex, rgb(), rgba(), the space-separated and percent forms", () => {
    expect(colourToSrgb("#1e2024")).toBe("#1e2024");
    expect(colourToSrgb("#abc")).toBe("#aabbcc");
    expect(colourToSrgb("rgb(30, 32, 36)")).toBe("#1e2024");
    expect(colourToSrgb("rgb(30 32 36)")).toBe("#1e2024");
    expect(colourToSrgb("rgb(100% 0% 0%)")).toBe("#ff0000");
    expect(colourToSrgb("rgba(138, 148, 166, 0.1)")).toBe(
      "rgba(138, 148, 166, 0.1)",
    );
    expect(colourToSrgb("rgb(138 148 166 / 10%)")).toBe(
      "rgba(138, 148, 166, 0.1)",
    );
    expect(colourToSrgb("#11223380")).toBe("rgba(17, 34, 51, 0.502)");
  });

  it("keeps a translucent colour exactly: no premultiplied round trip", () => {
    expect(colourToSrgb("rgba(90, 90, 110, 0.07)")).toBe(
      "rgba(90, 90, 110, 0.07)",
    );
  });

  it("converts hsl() and color(srgb ...)", () => {
    near(colourToSrgb("hsl(0 100% 50%)"), [255, 0, 0]);
    near(colourToSrgb("hsl(120, 100%, 25%)"), [0, 128, 0]);
    expect(colourToSrgb("color(srgb 1 0 0)")).toBe("#ff0000");
    expect(colourToSrgb("color(srgb 0.5 0.5 0.5 / 0.5)")).toBe(
      "rgba(128, 128, 128, 0.5)",
    );
    near(colourToSrgb("color(srgb-linear 1 1 1)"), [255, 255, 255]);
  });

  it("converts oklab and oklch, with the reference values for white, black and red", () => {
    near(colourToSrgb("oklab(1 0 0)"), [255, 255, 255]);
    near(colourToSrgb("oklab(0 0 0)"), [0, 0, 0]);
    near(colourToSrgb("oklch(62.8% 0.2577 29.23)"), [255, 0, 0], 3);
    near(colourToSrgb("oklch(0.628 0.2577 29.23deg)"), [255, 0, 0], 3);
  });

  it("converts lab and lch, with the reference values for white, mid grey and red", () => {
    near(colourToSrgb("lab(100 0 0)"), [255, 255, 255]);
    near(colourToSrgb("lab(50 0 0)"), [119, 119, 119], 2);
    near(colourToSrgb("lab(54.29 80.8 69.89)"), [255, 0, 0], 3);
    near(colourToSrgb("lch(54.29 106.84 40.85)"), [255, 0, 0], 3);
  });

  it("converts display-p3 and xyz, clipping what sRGB cannot show", () => {
    near(colourToSrgb("color(display-p3 1 1 1)"), [255, 255, 255]);
    near(colourToSrgb("color(display-p3 1 0 0)"), [255, 0, 0], 3);
    near(colourToSrgb("color(xyz-d65 0.9505 1 1.089)"), [255, 255, 255], 2);
    near(colourToSrgb("color(xyz-d50 0.9642 1 0.8251)"), [255, 255, 255], 2);
  });

  it("gives undefined for what it does not know or cannot parse", () => {
    for (const bad of [
      "",
      "red",
      "currentColor",
      "var(--x)",
      "color(rec2020 1 0 0)",
      "rgb(a b c)",
      "oklch(x y z)",
    ]) {
      expect(colourToSrgb(bad), bad).toBeUndefined();
    }
  });
});

describe("Colours are mixed and read without touching a canvas", () => {
  it("laying a colour over another at a strength gives the colour painting it partly transparent would", () => {
    expect(mixColour("#ffffff", "#000000", 0.5)).toBe("#808080");
    expect(mixColour("#ff0000", "#0000ff", 0)).toBe("#0000ff");
    expect(fadeColour("#ff0000", 0.25)).toBe("rgba(255, 0, 0, 0.25)");
  });

  it("a colour it does not understand is mixed by CSS color-mix instead", () => {
    expect(mixColour("rebeccapurple", "#000000", 0.3)).toBe(
      "color-mix(in srgb, rebeccapurple 30%, #000000)",
    );
  });

  it("text on a colour is black or white, whichever contrasts more", () => {
    expect(readableOn("#ffeb3b")).toBe("#000000");
    expect(readableOn("#1a237e")).toBe("#ffffff");
  });
});
