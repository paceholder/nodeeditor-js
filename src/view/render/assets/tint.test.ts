import { describe, expect, it } from "vitest";
import { applyTint, safeTint } from "./tint.js";

describe("tinted monochrome icons: an unsafe tint is ignored", () => {
  it("accepts hex colours and simple rgb, rgba, hsl and hsla forms", () => {
    for (const tint of [
      "#fff",
      "#1A2b3C",
      "#11223344",
      "rgb(10, 20, 30)",
      "rgba(10,20,30,0.5)",
      "rgb(10 20 30 / 50%)",
      "hsl(210, 40%, 50%)",
      "HSLA(210 40% 50% / 0.25)",
    ]) {
      expect(safeTint(tint)).toBe(tint);
    }
  });

  it("rejects quotes, semicolons, angle brackets, keywords and empty text", () => {
    for (const tint of [
      "",
      "red",
      "currentColor",
      'red;" onload="x',
      "#fff;",
      "#ffff",
      '#ff"f',
      "rgb(1,2,3)>",
      "rgb(1,2,3);fill:red",
      "url(#a)",
      "rgb(calc(1),2,3)",
      " #fff",
      `rgb(${"1,".repeat(40)}1)`,
    ]) {
      expect(safeTint(tint)).toBeUndefined();
    }
    expect(safeTint(undefined)).toBeUndefined();
  });

  it("replaces every currentColor and nothing else", () => {
    expect(
      applyTint(
        '<svg><path fill="currentColor"/><path stroke="currentcolor" fill="#000"/></svg>',
        "#123456",
      ),
    ).toBe(
      '<svg><path fill="#123456"/><path stroke="#123456" fill="#000"/></svg>',
    );
  });
});
