import { describe, expect, it } from "vitest";
import type { ConnectionRouter } from "../../../../core/index.js";
import {
  createBezierRouter,
  createGeometryScene,
  nodeId,
  portId,
} from "../../../../core/index.js";
import {
  buildModel,
  twoPortNode,
} from "../../../../core/space/scene/scene-fixtures.js";
import { createPaintFrame } from "../../primitives/frame.js";
import { DEFAULT_THEME, type ThemeTokens } from "../../theme/tokens.js";
import {
  type MovedConnection,
  paintConnectPreview,
} from "./connect-preview-painter.js";
import type { ConnectCandidate, NearbyPort } from "./preview-types.js";

const theme: ThemeTokens = {
  ...DEFAULT_THEME,
  connectionColor: "#111111",
  connectionKindOverrides: { signal: { connectionColor: "#ff0000" } },
  connectionOverrides: { c9: { connectionColor: "#00ff00" } },
};

const source = { node: nodeId("a"), port: portId("aR") };
const target = { node: nodeId("b"), port: portId("bL") };

function candidate(connectionKind?: string): ConnectCandidate {
  return {
    endpoint: target,
    evaluation: {
      state: "compatible",
      occupiedMark: false,
      reason: undefined,
      code: undefined,
      ...(connectionKind === undefined ? {} : { connectionKind }),
    },
  };
}

/** The colour and the dash of the line, the first thing the painter strokes. */
function line(
  candidates: readonly ConnectCandidate[],
  hovered: boolean,
  moved?: MovedConnection,
) {
  const model = buildModel([
    twoPortNode("a", 40, 50),
    twoPortNode("b", 160, 50),
  ]);
  const scene = createGeometryScene(model);
  const strokes: unknown[] = [];
  const dashes: unknown[] = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get: (t, k) => {
      if (k === "stroke") return () => strokes.push(t.strokeStyle);
      if (k === "setLineDash")
        return (d: unknown) => {
          dashes.push(d);
        };
      if (typeof k === "string" && !(k in t)) return () => undefined;
      return t[k as string];
    },
    set: (t, k, v) => {
      t[k as string] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  const frame = createPaintFrame(
    { width: 220, height: 100, dpr: 1 },
    { zoom: 1, panX: 0, panY: 0 },
    theme,
  );
  paintConnectPreview(
    ctx,
    { reader: model.reader, scene },
    createBezierRouter(),
    frame,
    {
      kind: "connect",
      source,
      pointer: { x: 140, y: 50 },
      target: hovered ? target : undefined,
      candidates,
    },
    moved,
  );
  scene.dispose();
  return { color: strokes[0], dash: dashes[0] };
}

describe("the connection being drawn takes the colour of its kind", () => {
  it("a reconnect has the colour of its kind from the first frame", () => {
    expect(line([], false, { id: "c1", kind: "signal" }).color).toBe("#ff0000");
  });

  it("a reconnect takes the colour of its own overrides over its kind's", () => {
    expect(line([], false, { id: "c9", kind: "signal" }).color).toBe("#00ff00");
  });

  it("a new connection takes the colour of the kind once a candidate gives a plan", () => {
    expect(line([candidate("signal")], true).color).toBe("#ff0000");
  });

  it("a new connection has the general colour on empty space", () => {
    expect(line([], false).color).toBe("#111111");
  });

  it("a candidate without a plan leaves the general colour", () => {
    expect(line([candidate()], true).color).toBe("#111111");
  });

  it("a kind without a value gives the general colour", () => {
    expect(line([candidate("other")], true).color).toBe("#111111");
  });

  it("the line is still dashed", () => {
    const { dash } = line([candidate("signal")], true);
    expect(Array.isArray(dash) && dash.length > 0).toBe(true);
  });
});

describe("The loose end of a dragged wire turns towards the port it approaches", () => {
  /** The direction the loose end is routed with, the pointer at (120, 20). */
  function looseNormal(nearby?: readonly NearbyPort[]) {
    const model = buildModel([
      twoPortNode("a", 40, 50),
      twoPortNode("b", 160, 50),
    ]);
    const scene = createGeometryScene(model);
    let seen: { x: number; y: number } | undefined;
    const bezier = createBezierRouter();
    const router: ConnectionRouter = {
      ...bezier,
      route(request) {
        seen = request.second.normal;
        return bezier.route(request);
      },
    };
    const ctx = new Proxy(
      {},
      { get: () => () => undefined, set: () => true },
    ) as unknown as CanvasRenderingContext2D;
    paintConnectPreview(
      ctx,
      { reader: model.reader, scene },
      router,
      createPaintFrame(
        { width: 220, height: 100, dpr: 1 },
        { zoom: 1, panX: 0, panY: 0 },
        DEFAULT_THEME,
      ),
      {
        kind: "connect",
        source,
        pointer: { x: 120, y: 20 },
        target: undefined,
        candidates: [],
        ...(nearby ? { nearby } : {}),
      },
    );
    scene.dispose();
    return seen;
  }
  // b's left port faces left; the source a's right port lies at (60, 50).
  const back = {
    x: (60 - 120) / Math.hypot(60, 30),
    y: 30 / Math.hypot(60, 30),
  };

  it("far from every port it points back to the source", () => {
    const n = looseNormal();
    expect(n?.x).toBeCloseTo(back.x);
    expect(n?.y).toBeCloseTo(back.y);
  });

  it("near a port that takes the wire it turns part way, and on it takes the port's direction", () => {
    const half = looseNormal([
      { endpoint: target, distancePx: 20, passes: true },
    ]);
    // Halfway between pointing back (down-left) and the port's left: more to the left.
    expect(half?.x ?? 0).toBeLessThan(back.x);
    expect(Math.hypot(half?.x ?? 0, half?.y ?? 0)).toBeCloseTo(1);
    const on = looseNormal([{ endpoint: target, distancePx: 0, passes: true }]);
    expect(on?.x).toBeCloseTo(-1);
    expect(on?.y).toBeCloseTo(0);
  });

  it("a port that would not take the wire does not turn it", () => {
    const n = looseNormal([{ endpoint: target, distancePx: 0, passes: false }]);
    expect(n?.x).toBeCloseTo(back.x);
  });
});
