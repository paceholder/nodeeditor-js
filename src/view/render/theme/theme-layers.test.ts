import { describe, expect, it } from "vitest";
import {
  CODE_ONLY_TOKENS,
  CSS_TOKENS,
  inRange,
  parseCssDash,
  parseCssNumber,
  parseGridPattern,
  parsePortShape,
} from "./token-registry.js";
import {
  composeTheme,
  DEFAULT_THEME,
  mergePatches,
  mergeTheme,
  OVERRIDE_TABLES,
  sameTheme,
} from "./tokens.js";

describe("the token registry", () => {
  it("every scalar token of the default theme is either settable from CSS or listed as code-only", () => {
    const scalars = Object.keys(DEFAULT_THEME).filter(
      (k) => ![...OVERRIDE_TABLES, "groupStyles"].includes(k as never),
    );
    const known = new Set<string>([
      ...CSS_TOKENS.map((t) => t.key),
      ...CODE_ONLY_TOKENS,
    ]);
    // These have no built-in value: they are derived from the core colours when unset (the icon
    // tint and secondary text from the text colour, a port and a group's border from the node
    // border, the guides and a joined group from the selection colour, ...), a connection is
    // solid, and the minimap's colours follow the scheme, when they are unset.
    const optional = [
      "iconTint",
      "portFill",
      "nodeHoverStroke",
      "nodeHeaderFill",
      "nodeDividerColor",
      "secondaryTextColor",
      "secondaryFont",
      "alignmentGuideColor",
      "groupJoinColor",
      "groupStroke",
      "groupTitleColor",
      "calloutFill",
      "calloutTextColor",
      "connectionDash",
      "minimapFill",
      "minimapStroke",
      "minimapFrameFill",
      "minimapFrameStroke",
    ];
    const missing = [...scalars, ...optional].filter((k) => !known.has(k));
    expect(missing).toEqual([]);
    for (const key of known) {
      expect(key in DEFAULT_THEME || optional.includes(key), key).toBe(true);
    }
  });

  it("CSS names are the prefix and the key in kebab-case, and are unique", () => {
    expect(CSS_TOKENS.find((t) => t.key === "nodeFill")?.css).toBe(
      "--nodeeditor-node-fill",
    );
    expect(CSS_TOKENS.find((t) => t.key === "gridMajorEvery")?.css).toBe(
      "--nodeeditor-grid-major-every",
    );
    const names = CSS_TOKENS.map((t) => t.css);
    expect(new Set(names).size).toBe(names.length);
  });

  it("parses numbers, lengths in pixels, dash patterns and port shapes, and refuses the rest", () => {
    expect(parseCssNumber("2")).toBe(2);
    expect(parseCssNumber(" 1.5px ")).toBe(1.5);
    expect(parseCssNumber("-3")).toBe(-3);
    for (const bad of ["", "2em", "calc(1px + 1px)", "abc", "1 2"]) {
      expect(parseCssNumber(bad), bad).toBeUndefined();
    }
    expect(parseCssDash("6 3")).toEqual([6, 3]);
    expect(parseCssDash("6, 3,2")).toEqual([6, 3, 2]);
    expect(parseCssDash("none")).toEqual([]);
    expect(parseCssDash("6 x")).toBeUndefined();
    expect(parsePortShape(" square ")).toBe("square");
    expect(parsePortShape("hexagon")).toBeUndefined();
  });

  it("the grid pattern is lines, dots, crosses or none, and any other text is not a value", () => {
    for (const p of ["lines", "dots", "crosses", "none"] as const) {
      expect(parseGridPattern(` ${p} `)).toBe(p);
    }
    for (const bad of ["", "dot", "grid", "Lines"]) {
      expect(parseGridPattern(bad), bad).toBeUndefined();
    }
    expect(CSS_TOKENS.find((t) => t.key === "gridPattern")?.css).toBe(
      "--nodeeditor-grid-pattern",
    );
  });

  it("numeric ranges: sizes are not negative, the grid spacing is above zero, major-every is a whole number of one or more", () => {
    const spec = (key: string) => {
      const found = CSS_TOKENS.find((t) => t.key === key);
      if (!found) throw new Error(key);
      return found;
    };
    expect(inRange(spec("connectionWidth"), 0)).toBe(true);
    expect(inRange(spec("connectionWidth"), -1)).toBe(false);
    expect(inRange(spec("gridSpacing"), 0)).toBe(false);
    expect(inRange(spec("gridSpacing"), 0.5)).toBe(true);
    expect(inRange(spec("gridMajorEvery"), 2.5)).toBe(false);
    expect(inRange(spec("gridMajorEvery"), 0)).toBe(false);
    expect(inRange(spec("gridMajorEvery"), 5)).toBe(true);
    expect(inRange(spec("nodeRadius"), Number.NaN)).toBe(false);
  });
});

describe("the layers of the theme", () => {
  it("code wins over CSS, and CSS over the default", () => {
    const theme = composeTheme(
      { nodeFill: "#111111", selectionColor: "#222222" },
      { selectionColor: "#333333" },
    );
    expect(theme.nodeFill).toBe("#111111");
    expect(theme.selectionColor).toBe("#333333");
    expect(theme.backgroundColor).toBe(DEFAULT_THEME.backgroundColor);
  });

  it("with nothing set the theme is the built-in default, value for value", () => {
    expect(sameTheme(composeTheme({}, {}), DEFAULT_THEME)).toBe(true);
  });

  it("patches add up: scalars replace and override tables merge per key", () => {
    const a = mergePatches(
      {},
      {
        selectionColor: "#aaaaaa",
        nodeTypeOverrides: { pump: { nodeFill: "#010101" } },
      },
    );
    const b = mergePatches(a, {
      nodeFill: "#bbbbbb",
      nodeTypeOverrides: { valve: { nodeFill: "#020202" } },
    });
    expect(b).toMatchObject({
      selectionColor: "#aaaaaa",
      nodeFill: "#bbbbbb",
      nodeTypeOverrides: {
        pump: { nodeFill: "#010101" },
        valve: { nodeFill: "#020202" },
      },
    });
    const c = mergePatches(b, { nodeTypeOverrides: { pump: undefined } });
    expect(c.nodeTypeOverrides).toEqual({ valve: { nodeFill: "#020202" } });
  });

  it("a scalar set to undefined removes the code value, so the CSS value applies again", () => {
    const code = mergePatches(mergePatches({}, { selectionColor: "#333333" }), {
      selectionColor: undefined,
    });
    expect("selectionColor" in code).toBe(false);
    expect(
      composeTheme({ selectionColor: "#222222" }, code).selectionColor,
    ).toBe("#222222");
  });

  it("the old merge still keeps its behaviour for whole themes", () => {
    expect(mergeTheme(DEFAULT_THEME, { nodeFill: "#abcdef" }).nodeFill).toBe(
      "#abcdef",
    );
  });
});

describe("telling two themes apart", () => {
  it("equal by content, different by any token, dash pattern or table", () => {
    const a = composeTheme({}, { connectionDash: [6, 3] });
    const b = composeTheme({}, { connectionDash: [6, 3] });
    expect(sameTheme(a, b)).toBe(true);
    expect(sameTheme(a, composeTheme({}, { connectionDash: [6, 4] }))).toBe(
      false,
    );
    expect(
      sameTheme(
        a,
        composeTheme(
          {},
          {
            connectionDash: [6, 3],
            nodeTypeOverrides: { x: { nodeFill: "#000000" } },
          },
        ),
      ),
    ).toBe(false);
    expect(
      sameTheme(
        a,
        composeTheme({}, { connectionDash: [6, 3], selectionColor: "#000000" }),
      ),
    ).toBe(false);
  });
});
