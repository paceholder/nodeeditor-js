import { describe, expect, it } from "vitest";
import type { Rect } from "../../../../core/index.js";
import { lockMarkerBox } from "./move-preview-painter.js";

const body: Rect<"world"> = { x: 100, y: 50, w: 140, h: 64 } as Rect<"world">;

describe("lock marker of a node that stays in place during a move", () => {
  it("sits inside the top-right corner of the node's body", () => {
    for (const zoom of [0.6, 1, 2.5]) {
      const box = lockMarkerBox(body, zoom);
      expect(box.x).toBeGreaterThanOrEqual(body.x);
      expect(box.y).toBeGreaterThanOrEqual(body.y);
      expect(box.x + box.size).toBeLessThanOrEqual(body.x + body.w);
      expect(box.y + box.size).toBeLessThanOrEqual(body.y + body.h);
      expect(box.x + box.size / 2).toBeGreaterThan(body.x + body.w / 2);
      expect(box.y + box.size / 2).toBeLessThan(body.y + body.h / 2);
    }
  });

  it("keeps a constant size and gap on screen at any zoom", () => {
    for (const zoom of [0.5, 1, 3]) {
      const box = lockMarkerBox(body, zoom);
      expect(box.size * zoom).toBeCloseTo(12);
      expect((box.y - body.y) * zoom).toBeCloseTo(4);
      expect((body.x + body.w - box.x - box.size) * zoom).toBeCloseTo(4);
    }
  });
});
