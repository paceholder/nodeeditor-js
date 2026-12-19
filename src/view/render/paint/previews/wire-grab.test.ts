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
  first: { position: { x: 0, y: 0 }, normal: { x: 1, y: 0 }, body: undefined },
  second: {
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

function cueAt(t: number): WireGrabCue {
  return {
    path,
    connection: "c1",
    kind: "default",
    end: "first",
    at: pathPointAt(path, t) as Point<"world">,
    t,
  };
}

interface Seen {
  readonly arcs: { x: number; y: number; r: number }[];
  readonly strokes: {
    color: unknown;
    dash: unknown;
    arcs: number;
    width: unknown;
  }[];
  /** The points the faded part is traced through. */
  readonly traced: { x: number; y: number }[];
  readonly fills: unknown[];
}

function paint(cue: WireGrabCue | undefined, themed: ThemeTokens = theme) {
  const seen: Seen = { arcs: [], strokes: [], traced: [], fills: [] };
  let dash: unknown = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get: (t, k) => {
      if (k === "arc")
        return (x: number, y: number, r: number) => seen.arcs.push({ x, y, r });
      if (k === "moveTo" || k === "lineTo")
        return (x: number, y: number) => seen.traced.push({ x, y });
      if (k === "fill") return () => seen.fills.push(t.fillStyle);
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
            width: t.lineWidth,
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

describe("the grab point of a wire that can be pulled off", () => {
  it("the point is on the path nearest the pointer, drawn like a port", () => {
    for (const t of [0.05, 0.2]) {
      const seen = paint(cueAt(t));
      const where = pathPointAt(path, t);
      // The port's cut-out first, then the point.
      expect(seen.arcs).toHaveLength(2);
      expect(seen.arcs[1]?.x).toBeCloseTo(where.x, 6);
      expect(seen.arcs[1]?.y).toBeCloseTo(where.y, 6);
      expect(seen.arcs[1]?.r).toBe(theme.portRadius);
      // A solid disc of the port's colour (the node's border colour by default), no ring.
      expect(seen.fills).toEqual([theme.portFill ?? theme.nodeStroke]);
    }
  });

  it("the wire is faded right up to the port's edge, with the port itself cut out", () => {
    const seen = paint(cueAt(0.2));
    const where = pathPointAt(path, 0.2);
    const port = pathPointAt(path, 0);
    // The cut-out is the port's disc; the faded stroke starts inside it, so no gap is left.
    expect(seen.arcs[0]).toEqual({ x: port.x, y: port.y, r: theme.portRadius });
    const start = seen.traced[0];
    expect(
      Math.hypot((start?.x ?? 0) - port.x, (start?.y ?? 0) - port.y),
    ).toBeLessThan(theme.portRadius);
    expect(seen.traced.at(-1)?.x).toBeCloseTo(where.x, 6);
  });

  it("the fade is wide enough to cover a selected wire's outline", () => {
    const fade = paint(cueAt(0.2)).strokes[0];
    expect(fade?.color).toBe(theme.backgroundColor);
    expect(fade?.width).toBeGreaterThan(
      theme.connectionWidth + 2 * theme.selectionWidth,
    );
  });

  it("the point is solid when the theme draws wires dashed", () => {
    const dashed = { ...theme, connectionDash: [8, 4] } as ThemeTokens;
    expect(paint(cueAt(0.2), dashed).strokes.at(-1)?.dash).toEqual([]);
  });

  it("the point is as wide as the wire at least", () => {
    const wide = paint(cueAt(0.2), { ...theme, connectionWidth: 6 });
    expect(wide.arcs.at(-1)?.r).toBe(6);
  });

  it("nothing is drawn when the cue is gone", () => {
    const seen = paint(undefined);
    expect(seen.arcs).toHaveLength(0);
    expect(seen.strokes).toHaveLength(0);
  });
});
