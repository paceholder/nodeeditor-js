import { describe, expect, it } from "vitest";
import { fallbackConnectionPainter } from "../registries/fallback-painters.js";
import type { ConnectionPainter } from "../registries/painter-types.js";
import { resolveConnectionStyle } from "../theme/resolve-style.js";
import type { ThemeInput } from "../theme/tokens.js";
import { DEFAULT_THEME, mergeTheme } from "../theme/tokens.js";
import { createConnectionPainter } from "./connection-painter.js";

/** What the painter asked the canvas to do with the dash, in order. */
function dashesOf(
  painter: ConnectionPainter,
  theme: ThemeInput,
  kind: string,
  unit = 1,
) {
  const calls: (readonly number[])[] = [];
  const ctx = new Proxy(
    { setLineDash: (d: number[]) => calls.push(d) },
    { get: (t, k) => (k in t ? Reflect.get(t, k) : () => undefined) },
  ) as unknown as CanvasRenderingContext2D;
  const style = resolveConnectionStyle(mergeTheme(DEFAULT_THEME, theme), {
    kind,
    id: "c1",
  });
  painter.paint(ctx, {
    path: { kind: "line", p0: { x: 0, y: 0 }, p1: { x: 100, y: 0 } },
    style,
    unit,
  } as never);
  return calls;
}

describe("the theme's dash pattern for connections", () => {
  for (const [name, painter] of [
    ["connection preset", createConnectionPainter()],
    ["fallback painter", fallbackConnectionPainter],
  ] as const) {
    it(`the ${name} draws the default pattern in world units and then restores solid`, () => {
      expect(dashesOf(painter, { connectionDash: [6, 3] }, "wire")).toEqual([
        [6, 3],
        [],
      ]);
    });

    it(`the ${name} draws solid when the pattern is absent or empty`, () => {
      expect(dashesOf(painter, {}, "wire").every((d) => d.length === 0)).toBe(
        true,
      );
      expect(
        dashesOf(painter, { connectionDash: [] }, "wire").every(
          (d) => d.length === 0,
        ),
      ).toBe(true);
    });

    it(`the ${name} ignores a pattern with a negative, non-finite or all-zero value`, () => {
      for (const bad of [[4, -1], [Number.NaN, 2], [0, 0], [Infinity]]) {
        expect(
          dashesOf(painter, { connectionDash: bad }, "wire").every(
            (d) => d.length === 0,
          ),
        ).toBe(true);
      }
    });
  }

  it("the pattern stays in world units at any zoom: the line width follows the unit, the dash does not", () => {
    // unit is 1 / zoom while line widths are in screen pixels; the context is in world space.
    expect(
      dashesOf(
        createConnectionPainter(),
        { connectionDash: [6, 3] },
        "wire",
        0.5,
      ),
    ).toEqual([[6, 3], []]);
  });

  it("a pattern for one connection kind leaves other kinds solid", () => {
    const theme = {
      connectionKindOverrides: { signal: { connectionDash: [2, 2] } },
    };
    const painter = createConnectionPainter();
    expect(dashesOf(painter, theme, "signal")).toEqual([[2, 2], []]);
    expect(dashesOf(painter, theme, "power").every((d) => d.length === 0)).toBe(
      true,
    );
  });

  it("an empty pattern in an override turns the default off for that kind", () => {
    const theme = {
      connectionDash: [6, 3],
      connectionKindOverrides: { power: { connectionDash: [] } },
    };
    const painter = createConnectionPainter();
    expect(dashesOf(painter, theme, "power").every((d) => d.length === 0)).toBe(
      true,
    );
    expect(dashesOf(painter, theme, "signal")).toEqual([[6, 3], []]);
  });

  it("the painter's own dash option, in line widths, wins over the theme", () => {
    const painter = createConnectionPainter({ dash: [4, 2] });
    expect(dashesOf(painter, { connectionDash: [9, 9] }, "wire")[0]).toEqual([
      8, 4,
    ]);
  });
});

describe("no dots at connection ends", () => {
  for (const [name, painter] of [
    ["connection preset", createConnectionPainter()],
    ["fallback painter", fallbackConnectionPainter],
  ] as const) {
    it(`the ${name} strokes one line and fills nothing`, () => {
      const calls: string[] = [];
      const ctx = new Proxy({} as Record<string | symbol, unknown>, {
        get: (_t, k) => () => void calls.push(String(k)),
        set: () => true,
      });
      painter.paint(
        ctx as never,
        {
          path: { kind: "line", p0: { x: 0, y: 0 }, p1: { x: 100, y: 0 } },
          style: DEFAULT_THEME,
          unit: 1,
        } as never,
      );
      expect(calls.filter((c) => c === "stroke")).toHaveLength(1);
      expect(calls).not.toContain("arc");
      expect(calls).not.toContain("fill");
    });
  }
});
