import { describe, expect, it } from "vitest";
import {
  createDefaultConnectionPolicy,
  type PortRecord,
} from "../../../core/index.js";
import { twoPortNode } from "../../../core/space/scene/scene-fixtures.js";
import { createToolHarness } from "../../test-support/tool-harness.js";
import { NEARBY_MAX, NEARBY_RADIUS_PX } from "./connect-nearby.js";
import type { ToolPreview } from "./tool-types.js";

const lastNearby = (previews: ReadonlyArray<ToolPreview | null>) => {
  const p = [...previews].reverse().find((x) => x?.kind === "connect");
  return p?.kind === "connect" ? (p.nearby ?? []) : [];
};

/**
 * A source node at the origin (right port at x 20) and a row of 20 x 20 nodes every 40 units
 * along y 100: their left ports at x 40k - 10. `compatible` says which ports pass.
 */
function row(
  count: number,
  compatible: (a: PortRecord, b: PortRecord) => true | string = () => true,
  hidePortsBelow?: number,
) {
  let calls = 0;
  const h = createToolHarness({
    nodes: [
      twoPortNode("s", 0, 0, { w: 40, h: 20 }),
      ...Array.from({ length: count }, (_, k) =>
        twoPortNode(`n${k}`, 40 * k, 100, { w: 20, h: 20 }),
      ),
    ],
    modelOptions: {
      connectionPolicy: createDefaultConnectionPolicy({
        compatible: (a, b) => {
          calls++;
          return compatible(a, b);
        },
      }),
    },
    ...(hidePortsBelow === undefined ? {} : { hidePortsBelow }),
  });
  return { h, calls: () => calls };
}

describe("Nearby ports answer while a wire is dragged", () => {
  it("only ports within 80 screen pixels of the pointer, nearest first, never the source", () => {
    const { h } = row(10);
    h.down({ x: 20, y: 0 });
    h.move({ x: 0, y: 60 });
    const nearby = lastNearby(h.log.previews);
    expect(nearby.length).toBeGreaterThan(0);
    for (const p of nearby)
      expect(p.distancePx).toBeLessThanOrEqual(NEARBY_RADIUS_PX);
    const d = nearby.map((p) => p.distancePx);
    expect(d).toEqual([...d].sort((a, b) => a - b));
    expect(nearby.some((p) => p.endpoint.port === "sR")).toBe(false);
  });

  it("a port the rules reject is marked as failing", () => {
    const { h } = row(3, (a, b) =>
      a.id === "n1L" || b.id === "n1L" ? "no" : true,
    );
    h.down({ x: 20, y: 0 });
    h.move({ x: 40, y: 80 });
    const nearby = lastNearby(h.log.previews);
    expect(nearby.find((p) => p.endpoint.port === "n1L")?.passes).toBe(false);
    expect(nearby.find((p) => p.endpoint.port === "n0L")?.passes).toBe(true);
  });

  it("at most the nearest 32, and each pair is checked once per gesture however often the pointer moves", () => {
    const { h, calls } = row(200);
    h.down({ x: 20, y: 0 });
    // A dense spot: the row is 40 apart, but each node has two ports.
    h.move({ x: 400, y: 100 });
    h.move({ x: 401, y: 100 });
    h.move({ x: 402, y: 100 });
    const nearby = lastNearby(h.log.previews);
    expect(nearby.length).toBeLessThanOrEqual(NEARBY_MAX);
    // The first move checks every port it lists; the next two find them cached.
    expect(calls()).toBeLessThanOrEqual(NEARBY_MAX + 2);
  });

  it("nothing is marked below the zoom where ports are hidden", () => {
    const { h } = row(3, undefined, 0.8);
    h.down({ x: 20, y: 0 });
    h.move({ x: 40, y: 80 });
    expect(lastNearby(h.log.previews).length).toBeGreaterThan(0);
    // Zoomed out during the gesture, past the zoom that hides ports.
    h.applyViewport({ kind: "set", viewport: { zoom: 0.5, panX: 0, panY: 0 } });
    h.move({ x: 41, y: 80 });
    expect(lastNearby(h.log.previews)).toEqual([]);
  });
});
