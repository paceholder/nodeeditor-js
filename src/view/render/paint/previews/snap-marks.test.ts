import { describe, expect, it } from "vitest";
import { portId } from "../../../../core/index.js";
import {
  buildModel,
  twoPortNode,
} from "../../../../core/space/scene/scene-fixtures.js";
import { createPaintFrame } from "../../primitives/frame.js";
import { DEFAULT_THEME, mergeTheme } from "../../theme/tokens.js";
import type { ToolPreview } from "./preview-types.js";
import { paintSnapMarks } from "./snap-marks.js";

const { reader } = buildModel([
  twoPortNode("a", 0, 0),
  twoPortNode("b", 40, 0),
]);
const square = { portShape: "square", portRadius: 8 } as const;
/** `bL` is square and twice as large as the theme's ports. */
const SQUARE = mergeTheme(DEFAULT_THEME, { portOverrides: { bL: square } });

type MovePreview = Extract<ToolPreview, { kind: "move" }>;

const base: MovePreview = {
  kind: "move",
  offset: { x: 0, y: 0 },
  moving: [],
  locked: [],
};

/** Records the path calls and the colour and width of each stroke. */
function record(preview: MovePreview, zoom = 1, theme = DEFAULT_THEME) {
  const calls: string[] = [];
  const strokes: { color: unknown; width: unknown }[] = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get: (t, k) => {
      if (k === "stroke")
        return () => strokes.push({ color: t.strokeStyle, width: t.lineWidth });
      if (typeof k === "string" && !(k in t))
        return (...a: unknown[]) => calls.push(`${k}(${a.join(",")})`);
      return t[k as string];
    },
    set: (t, k, v) => {
      t[k as string] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  const frame = createPaintFrame(
    { width: 400, height: 300, dpr: 1 },
    { zoom, panX: 0, panY: 0 },
    theme,
  );
  paintSnapMarks(ctx, reader, frame, preview);
  return { calls, strokes };
}

describe("alignment guides", () => {
  it("draws nothing when there are no guides and no coinciding ports", () => {
    const r = record(base);
    expect(r.calls).toEqual([]);
    expect(r.strokes).toEqual([]);
  });

  it("draws one line between two levelled ports in the guide colour, one device pixel wide", () => {
    const r = record({
      ...base,
      guides: [{ axis: "y", from: { x: 40, y: 110 }, to: { x: 200, y: 110 } }],
    });
    expect(r.calls).toContain("moveTo(40,110)");
    expect(r.calls).toContain("lineTo(200,110)");
    expect(r.strokes).toEqual([
      { color: DEFAULT_THEME.selectionColor, width: 1 },
    ]);
  });

  it("keeps the line one screen pixel wide at any zoom", () => {
    const r = record(
      {
        ...base,
        guides: [{ axis: "x", from: { x: 5, y: 0 }, to: { x: 5, y: 90 } }],
      },
      4,
    );
    expect(r.strokes[0]?.width).toBe(0.25);
  });

  it("draws one line per axis and no more", () => {
    const r = record({
      ...base,
      guides: [
        { axis: "x", from: { x: 5, y: 0 }, to: { x: 5, y: 90 } },
        { axis: "y", from: { x: 0, y: 7 }, to: { x: 90, y: 7 } },
      ],
    });
    expect(r.calls.filter((c) => c.startsWith("lineTo"))).toHaveLength(2);
  });
});

describe("several coinciding pairs", () => {
  it("rings every coinciding point in the selection colour", () => {
    const r = record({
      ...base,
      snaps: [
        { x: 10, y: 10, moving: portId("aR"), target: portId("bL") },
        { x: 10, y: 30, moving: portId("aL"), target: portId("bR") },
      ],
    });
    expect(r.calls.filter((c) => c.startsWith("arc"))).toHaveLength(2);
    const stroke = {
      color: DEFAULT_THEME.selectionColor,
      width: DEFAULT_THEME.selectionWidth,
    };
    expect(r.strokes).toEqual([stroke, stroke]);
  });

  it("a ring is larger than the port circle", () => {
    const r = record({
      ...base,
      snaps: [{ x: 10, y: 10, moving: portId("aR"), target: portId("bL") }],
    });
    const arc = r.calls.find((c) => c.startsWith("arc")) ?? "";
    const radius = Number(arc.split(",")[2]);
    expect(radius).toBeGreaterThan(DEFAULT_THEME.portRadius);
  });

  const on = (theme: typeof DEFAULT_THEME, zoom = 1) =>
    record(
      {
        ...base,
        snaps: [{ x: 10, y: 10, moving: portId("aR"), target: portId("bL") }],
      },
      zoom,
      theme,
    ).calls;
  const radiusOf = (calls: readonly string[]) =>
    Number(calls.find((c) => c.startsWith("arc"))?.split(",")[2]);

  it("has the shape and the size of the port snapped to", () => {
    const calls = on(SQUARE);
    expect(calls.filter((c) => c.startsWith("arc"))).toEqual([]);
    // 8 to the port's edge and 3 around it.
    expect(calls).toContain("roundRect(-1,-1,22,22,5.5)");
  });

  it("has them when the moved port is the larger one", () => {
    const theme = mergeTheme(DEFAULT_THEME, { portOverrides: { aR: square } });
    expect(on(theme)).toContain("roundRect(-1,-1,22,22,5.5)");
  });

  it("is the square of the port's type at any zoom", () => {
    const type = reader.getPort(portId("bL"))?.type ?? "";
    const theme = mergeTheme(DEFAULT_THEME, {
      portTypeOverrides: { [type]: square },
    });
    // At zoom 4 the 3 CSS pixels are 0.75 units: 8.75 to each side.
    expect(on(theme, 4)).toContain("roundRect(1.25,1.25,17.5,17.5,4.375)");
  });

  it("a larger round port is ringed wide enough for the corners of a square one", () => {
    const theme = mergeTheme(DEFAULT_THEME, {
      portOverrides: { aR: { portRadius: 8.5 }, bL: square },
    });
    expect(radiusOf(on(theme))).toBeCloseTo((8 * (1 + Math.SQRT2)) / 2 + 3);
  });

  it("stays outside the port when zoomed in", () => {
    const snaps = [
      { x: 10, y: 10, moving: portId("aR"), target: portId("bL") },
    ];
    const arc = record({ ...base, snaps }, 4).calls.find((c) =>
      c.startsWith("arc"),
    );
    expect(Number(arc?.split(",")[2])).toBe(DEFAULT_THEME.portRadius + 3 / 4);
  });
});
