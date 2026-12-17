import { describe, expect, it } from "vitest";
import { createPaintFrame } from "../../primitives/frame.js";
import { DEFAULT_THEME } from "../../theme/tokens.js";
import type { ToolPreview } from "./preview-types.js";
import { paintSnapMarks } from "./snap-marks.js";

type MovePreview = Extract<ToolPreview, { kind: "move" }>;

const base: MovePreview = {
  kind: "move",
  offset: { x: 0, y: 0 },
  moving: [],
  locked: [],
};

/** Records the path calls and the colour and width of each stroke. */
function record(preview: MovePreview, zoom = 1) {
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
    DEFAULT_THEME,
  );
  paintSnapMarks(ctx, frame, preview);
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
      { color: DEFAULT_THEME.alignmentGuideColor, width: 1 },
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
        { x: 10, y: 10 },
        { x: 10, y: 30 },
      ],
    });
    expect(r.calls.filter((c) => c.startsWith("arc"))).toHaveLength(2);
    expect(r.strokes).toEqual([
      {
        color: DEFAULT_THEME.selectionColor,
        width: DEFAULT_THEME.selectionWidth,
      },
    ]);
  });

  it("a ring is larger than the port circle", () => {
    const r = record({ ...base, snaps: [{ x: 10, y: 10 }] });
    const arc = r.calls.find((c) => c.startsWith("arc")) ?? "";
    const radius = Number(arc.split(",")[2]);
    expect(radius).toBeGreaterThan(DEFAULT_THEME.portRadius);
  });
});
