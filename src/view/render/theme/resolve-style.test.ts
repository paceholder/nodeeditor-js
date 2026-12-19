import { describe, expect, it } from "vitest";
import {
  resolveGroupStyle,
  resolveStyle,
  resolveTheme,
} from "./resolve-style.js";
import { DEFAULT_THEME, mergeTheme } from "./tokens.js";

describe("resolveStyle", () => {
  const theme = mergeTheme(DEFAULT_THEME, {
    typeOverrides: { pump: { nodeFill: "#111111", nodeStroke: "#222222" } },
    entityOverrides: { n7: { nodeFill: "#333333" } },
  });

  it("per-type and per-entity overrides: entity beats type beats theme", () => {
    expect(resolveStyle(theme, { type: "valve", id: "n1" }).nodeFill).toBe(
      DEFAULT_THEME.nodeFill,
    );
    const typed = resolveStyle(theme, { type: "pump", id: "n1" });
    expect(typed.nodeFill).toBe("#111111");
    expect(typed.nodeStroke).toBe("#222222");
    const entity = resolveStyle(theme, { type: "pump", id: "n7" });
    expect(entity.nodeFill).toBe("#333333");
    expect(entity.nodeStroke).toBe("#222222"); // type override still applies
  });

  it("no override returns the resolved theme, the same object every time", () => {
    expect(resolveStyle(theme, { type: "valve", id: "n1" })).toBe(
      resolveTheme(theme),
    );
  });

  it("prototype names are not overrides", () => {
    expect(resolveStyle(theme, { type: "constructor", id: "toString" })).toBe(
      resolveTheme(theme),
    );
  });

  it("merging a patch keeps earlier overrides", () => {
    const next = mergeTheme(theme, {
      typeOverrides: { valve: { nodeFill: "#444444" } },
    });
    expect(resolveStyle(next, { type: "pump", id: "x" }).nodeFill).toBe(
      "#111111",
    );
    expect(resolveStyle(next, { type: "valve", id: "x" }).nodeFill).toBe(
      "#444444",
    );
    expect(theme.typeOverrides).not.toHaveProperty("valve"); // base untouched
  });

  it("an undefined override removes it and leaves the others", () => {
    const next = mergeTheme(theme, {
      typeOverrides: { pump: undefined },
      entityOverrides: { n7: undefined },
    });
    expect(next.typeOverrides).not.toHaveProperty("pump");
    expect(next.entityOverrides).not.toHaveProperty("n7");
    expect(resolveStyle(next, { type: "pump", id: "n7" })).toBe(
      resolveTheme(next),
    );
    expect(theme.typeOverrides).toHaveProperty("pump"); // base untouched
  });
});

describe("default icon tint", () => {
  it("an icon takes the style's text colour unless a tint is set, by the theme or an override", () => {
    const theme = mergeTheme(DEFAULT_THEME, {
      entityOverrides: {
        n2: { iconTint: "#ff8800" },
        n3: { textColor: "#00ff00" },
      },
    });
    const of = (id: string) => resolveStyle(theme, { type: "t", id }).iconTint;
    expect(of("n1")).toBe(DEFAULT_THEME.textColor);
    expect(of("n2")).toBe("#ff8800");
    expect(of("n3")).toBe("#00ff00");
    expect(
      resolveTheme(mergeTheme(DEFAULT_THEME, { iconTint: "#123456" })).iconTint,
    ).toBe("#123456");
  });
});

describe("Finer colours and the smaller font are worked out from the core ones when a theme leaves them unset", () => {
  it("the default theme derives every one from its text, fill, border, background and selection colours", () => {
    const t = resolveTheme(DEFAULT_THEME);
    // The text colour #e6e9ef laid over the fill #2b3039 at 5%.
    expect(t.nodeHeaderFill).toBe("#343942");
    expect(t.secondaryTextColor).toBe("rgba(230, 233, 239, 0.72)");
    expect(t.nodeDividerColor).toBe("rgba(103, 112, 127, 0.5)");
    expect(t.secondaryFont).toBe(DEFAULT_THEME.font.replace("13px", "12px"));
    expect(t.portFill).toBe(DEFAULT_THEME.nodeStroke);
    expect(t.groupStroke).toBe(DEFAULT_THEME.nodeStroke);
    // One accent: guides and the group a node is about to join use the selection colour.
    expect(t.alignmentGuideColor).toBe(DEFAULT_THEME.selectionColor);
    expect(t.groupJoinColor).toBe(DEFAULT_THEME.selectionColor);
  });

  it("a value the theme sets wins over the derived one", () => {
    const t = resolveTheme(
      mergeTheme(DEFAULT_THEME, {
        nodeHeaderFill: "#010203",
        secondaryFont: "10px serif",
      }),
    );
    expect(t.nodeHeaderFill).toBe("#010203");
    expect(t.secondaryFont).toBe("10px serif");
  });

  it("a type that sets its own fill gets a header tinted from that fill, not the theme's", () => {
    const theme = mergeTheme(DEFAULT_THEME, {
      typeOverrides: { pump: { nodeFill: "#000000", textColor: "#ffffff" } },
    });
    expect(resolveStyle(theme, { type: "pump", id: "n1" }).nodeHeaderFill).toBe(
      "#0d0d0d",
    );
    // Asking through the resolved theme a frame carries gives the same answer.
    expect(
      resolveStyle(resolveTheme(theme), { type: "pump", id: "n1" })
        .nodeHeaderFill,
    ).toBe("#0d0d0d");
  });

  it("the same theme and override resolve to the same object, so painting allocates nothing", () => {
    const theme = mergeTheme(DEFAULT_THEME, {
      typeOverrides: { pump: { nodeFill: "#000000" } },
    });
    expect(resolveTheme(theme)).toBe(resolveTheme(theme));
    expect(resolveStyle(theme, { type: "pump", id: "a" })).toBe(
      resolveStyle(theme, { type: "pump", id: "b" }),
    );
  });

  it("a named group style that sets only a fill takes its border from the node border", () => {
    const theme = mergeTheme(DEFAULT_THEME, {
      nodeStroke: "#abcdef",
      groupStyles: { note: { groupFill: "#fff8" } },
    });
    const g = resolveGroupStyle(theme, "note");
    expect(g.groupFill).toBe("#fff8");
    expect(g.groupStroke).toBe("#abcdef");
  });
});
