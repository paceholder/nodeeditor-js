import { describe, expect, it } from "vitest";
import { isFinitePath, pathBounds } from "../geometry/path-geometry.js";
import { createBezierRouter, createStraightRouter } from "./basic-routers.js";
import { createOrthogonalRouter } from "./orthogonal-router.js";
import type { ConnectionRouter, RouteEnd } from "./route-types.js";
import { box, DOWN, end, LEFT, RIGHT, UP, w } from "./test-kit.js";

const routers: ReadonlyArray<readonly [string, ConnectionRouter]> = [
  ["straight", createStraightRouter()],
  ["bezier", createBezierRouter()],
  ["orthogonal", createOrthogonalRouter()],
];

/** Pairs a port snap can produce: levelled or coinciding ports whose normals need not face. */
const pairs: ReadonlyArray<readonly [string, RouteEnd, RouteEnd]> = [
  [
    "facing, levelled",
    end(w(100, 50), RIGHT, box(0, 20, 100, 60)),
    end(w(200, 50), LEFT, box(200, 20, 100, 60)),
  ],
  [
    "same direction, levelled",
    end(w(100, 50), RIGHT, box(0, 20, 100, 60)),
    end(w(300, 50), RIGHT, box(200, 20, 100, 60)),
  ],
  [
    "perpendicular, levelled",
    end(w(100, 50), RIGHT, box(0, 20, 100, 60)),
    end(w(250, 50), UP, box(200, 50, 100, 60)),
  ],
  [
    "facing, coinciding",
    end(w(100, 50), RIGHT, box(0, 20, 100, 60)),
    end(w(100, 50), LEFT, box(100, 20, 100, 60)),
  ],
  [
    "same direction, coinciding",
    end(w(100, 50), RIGHT, box(0, 20, 100, 60)),
    end(w(100, 50), RIGHT, box(100, 20, 100, 60)),
  ],
  [
    "opposite, coinciding, vertical",
    end(w(100, 50), DOWN, box(50, 0, 100, 50)),
    end(w(100, 50), UP, box(50, 50, 100, 50)),
  ],
];

describe("routes between ports that levelling and port snapping bring together (port levelling rule, port snapping rule)", () => {
  for (const [kind, router] of routers) {
    for (const [name, from, to] of pairs) {
      it(`${kind} router: ${name} gives a finite path`, () => {
        const route = router.route({
          first: from,
          second: to,
          constraints: [],
        });
        expect(isFinitePath(route.path)).toBe(true);
      });
    }
  }

  it("an orthogonal route between facing, levelled ports is one straight segment", () => {
    const [, from, to] = pairs[0] as (typeof pairs)[number];
    const route = createOrthogonalRouter().route({
      first: from,
      second: to,
      constraints: [],
    });
    expect(route.path.kind).toBe("polyline");
    if (route.path.kind === "polyline") expect(route.path.via).toEqual([]);
  });

  it("an orthogonal route between levelled ports that do not face detours instead of overlapping", () => {
    const [, from, to] = pairs[1] as (typeof pairs)[number];
    const route = createOrthogonalRouter().route({
      first: from,
      second: to,
      constraints: [],
    });
    expect(route.outcome.status).toBe("complete");
    if (route.path.kind === "polyline")
      expect(route.path.via.length).toBeGreaterThan(0);
  });

  it("coinciding facing ports: straight and orthogonal paths have no extent, the Bezier path doubles back along the line", () => {
    const [, from, to] = pairs[3] as (typeof pairs)[number];
    for (const [kind, router] of routers) {
      const b = pathBounds(
        router.route({ first: from, second: to, constraints: [] }).path,
      );
      expect(b.h, kind).toBeCloseTo(0, 9);
      if (kind === "bezier") expect(b.w).toBeGreaterThan(1);
      else expect(b.w, kind).toBe(0);
    }
  });
});
