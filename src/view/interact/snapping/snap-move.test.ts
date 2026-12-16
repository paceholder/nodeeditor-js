import { describe, expect, it } from "vitest";
import type { Point } from "../../../core/index.js";
import { snapMove } from "./snap-move.js";

const world = (x: number, y: number): Point<"world"> =>
  ({ x, y }) as Point<"world">;

/** A 60 by 40 node whose displayed top-left is (3, 7), centred at (33, 27). */
const anchor = { position: { x: 33, y: 27 }, corner: { x: -30, y: -20 } };
const grid20 = { snapMode: "grid", gridStep: 20 } as const;

function offsetOf(
  to: Point<"world">,
  over: Partial<Parameters<typeof snapMove>[0]> = {},
) {
  return snapMove({
    start: world(33, 27),
    current: to,
    anchor,
    options: grid20,
    suppress: false,
    ...over,
  }).offset;
}

describe("snapping the node's corner", () => {
  it("puts the displayed top-left of the anchor on the grid", () => {
    // Raw offset (100, 51) puts the corner at (103, 58): it lands on (100, 60).
    expect(offsetOf(world(133, 78))).toEqual({ x: 97, y: 53 });
  });

  it("returns the raw drag offset when the suppression modifier is held", () => {
    expect(offsetOf(world(133, 78), { suppress: true })).toEqual({
      x: 100,
      y: 51,
    });
  });

  it("returns the raw drag offset when no grid step is set", () => {
    expect(
      offsetOf(world(133, 78), {
        options: { snapMode: "grid", gridStep: undefined },
      }),
    ).toEqual({ x: 100, y: 51 });
  });

  it("returns the raw drag offset in off mode even with a grid step", () => {
    expect(
      offsetOf(world(133, 78), {
        options: { snapMode: "off", gridStep: 20 },
      }),
    ).toEqual({ x: 100, y: 51 });
  });

  it("returns the raw drag offset when there is no anchor node", () => {
    expect(offsetOf(world(133, 78), { anchor: undefined })).toEqual({
      x: 100,
      y: 51,
    });
  });
});
