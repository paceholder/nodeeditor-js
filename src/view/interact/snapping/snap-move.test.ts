import { describe, expect, it } from "vitest";
import { nodeId, type Point } from "../../../core/index.js";
import {
  cornerNode,
  createToolHarness,
} from "../../test-support/tool-harness.js";
import {
  type PortSnapContext,
  type SnapMoveInput,
  snapMove,
} from "./snap-move.js";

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

describe("snapping priority", () => {
  const h = createToolHarness({
    nodes: [cornerNode("m", 0, 0), cornerNode("t", 200, 100)],
  });
  // "m" has its right port at (40, 10) and "t" its left port at (200, 110).
  const mAnchor = { position: { x: 20, y: 10 }, corner: { x: -20, y: -10 } };
  const ports = (over: Partial<PortSnapContext> = {}): PortSnapContext => ({
    scene: h.scene,
    moved: [nodeId("m")],
    zoom: 1,
    portsVisible: true,
    portRadiusPx: 4,
    memory: {},
    ...over,
  });
  const run = (
    dx: number,
    dy: number,
    options: SnapMoveInput["options"],
    over: Partial<SnapMoveInput> = {},
  ) =>
    snapMove({
      start: world(20, 10),
      current: world(20 + dx, 10 + dy),
      anchor: mAnchor,
      options,
      suppress: false,
      ports: ports(),
      ...over,
    });
  const align = {
    snapMode: "alignment",
    gridStep: 20,
    alignmentReach: 2,
  } as const;

  it("alignment levels y and leaves x free", () => {
    const r = run(100, 95, align);
    expect(r.offset).toEqual({ x: 100, y: 100 });
    expect(r.guides).toHaveLength(1);
    expect(r.guides[0]?.axis).toBe("y");
  });

  it("alignment gives no grid snap", () => {
    expect(run(103, 93, align).offset).toEqual({ x: 103, y: 100 });
  });

  it("suppression gives the raw offset", () => {
    const r = run(100, 95, align, { suppress: true });
    expect(r.offset).toEqual({ x: 100, y: 95 });
    expect(r.guides).toEqual([]);
  });

  it("below the zoom where ports are hidden nothing aligns", () => {
    const r = run(100, 95, align, { ports: ports({ portsVisible: false }) });
    expect(r.offset).toEqual({ x: 100, y: 95 });
  });
});
