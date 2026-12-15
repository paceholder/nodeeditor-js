import { describe, expect, it } from "vitest";
import {
  createBezierRouter,
  type PathGeometry,
  type Point,
  pathPointAt,
} from "../../../../core/index.js";
import { createPaintFrame } from "../../primitives/frame.js";
import { DEFAULT_THEME, type ThemeTokens } from "../../theme/tokens.js";
import { EMPTY_VIEW_STATE } from "../scene-layer.js";
import { createWireGrabPainter, type WireGrabCue } from "./wire-grab.js";

const path: PathGeometry = createBezierRouter().route({
  from: { position: { x: 0, y: 0 }, normal: { x: 1, y: 0 }, body: undefined },
  to: {
    position: { x: 400, y: 0 },
    normal: { x: -1, y: 0 },
    body: undefined,
  },
  constraints: [],
}).path;

const theme: ThemeTokens = {
  ...DEFAULT_THEME,
  connectionColor: "#334455",
  backgroundColor: "#ffffff",
};

function cueAt(until: number, atT = until / 2): WireGrabCue {
  return {
    path,
    connection: "c1",
    kind: "default",
    end: "from",
    until,
    at: pathPointAt(path, atT) as Point<"world">,
  };
}

interface Seen {
  readonly arcs: { x: number; y: number; r: number }[];
  readonly strokes: { color: unknown; dash: unknown; arcs: number }[];
}

function paint(cue: WireGrabCue | undefined, themed: ThemeTokens = theme) {
  const seen: Seen = { arcs: [], strokes: [] };
  let dash: unknown = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get: (t, k) => {
      if (k === "arc")
        return (x: number, y: number, r: number) => seen.arcs.push({ x, y, r });
      if (k === "setLineDash")
        return (d: unknown) => {
          dash = d;
        };
      if (k === "stroke")
        return () =>
          seen.strokes.push({
            color: t.strokeStyle,
            dash,
            arcs: seen.arcs.length,
          });
      if (typeof k === "string" && !(k in t)) return () => undefined;
      return t[k as string];
    },
    set: (t, k, v) => {
      t[k as string] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  const frame = createPaintFrame(
    { width: 500, height: 100, dpr: 1 },
    { zoom: 1, panX: 0, panY: 0 },
    themed,
  );
  createWireGrabPainter({ cue: () => cue, preview: () => null }).paint(
    ctx,
    frame,
    EMPTY_VIEW_STATE,
  );
  return seen;
}

describe("the ring at the end of the solid part of a wire that can be pulled off", () => {
  it("the ring is at the path point where the faded zone stops, in the wire's colour", () => {
    const seen = paint(cueAt(0.25));
    const where = pathPointAt(path, 0.25);
    // Arcs: grab point background, grab point, ring background, ring.
    const ring = seen.arcs[3];
    expect(ring?.x).toBeCloseTo(where.x, 6);
    expect(ring?.y).toBeCloseTo(where.y, 6);
    expect(seen.strokes.at(-1)?.color).toBe("#334455");
  });

  it("the ring does not move while the pointer moves inside the zone", () => {
    const a = paint(cueAt(0.25, 0.05)).arcs[3];
    const b = paint(cueAt(0.25, 0.2)).arcs[3];
    expect(a?.x).toBe(b?.x);
    expect(a?.y).toBe(b?.y);
  });

  it("the ring is solid when the theme draws wires dashed", () => {
    const dashed = { ...theme, connectionDash: [8, 4] } as ThemeTokens;
    expect(paint(cueAt(0.25), dashed).strokes.at(-1)?.dash).toEqual([]);
  });

  it("the ring is as large as the grab point at least, and grows with a wide line", () => {
    const thin = paint(cueAt(0.25)).arcs[3]?.r ?? 0;
    const wide = paint(cueAt(0.25), { ...theme, connectionWidth: 6 }).arcs[3]
      ?.r;
    expect(thin).toBeGreaterThanOrEqual(4);
    expect(wide).toBeGreaterThan(thin);
  });

  it("no ring is drawn when the solid part is shorter than the ring", () => {
    const seen = paint(cueAt(0.995));
    expect(seen.arcs).toHaveLength(2);
  });

  it("nothing is drawn when the cue is gone", () => {
    const seen = paint(undefined);
    expect(seen.arcs).toHaveLength(0);
    expect(seen.strokes).toHaveLength(0);
  });
});
