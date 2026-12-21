import { describe, expect, it } from "vitest";
import { createDecorationsCard, createDecorationsGraph } from "./graph.js";

describe("decorations demo graph", () => {
  it("leaves as much room under the last row as above the first, a bottom port's label taking a row, on every node", () => {
    const { model } = createDecorationsGraph();
    const card = createDecorationsCard();
    for (const node of model.reader.nodes()) {
      const ports = model.reader.portsOf(node.id);
      const view = { node, ports };
      const body = card.bodyBounds(view);
      const anchors = card.anchors(view);
      const sideYs = anchors
        .filter((a) => a.normal.x !== 0)
        .map((a) => a.position.y - body.y);
      const labelRows = anchors.some((a) => a.normal.y > 0) ? 1 : 0;
      expect(sideYs.length, node.title).toBeGreaterThan(0);
      // 28 of title bar plus 18 down to the first row's centre.
      expect(Math.min(...sideYs), node.title).toBe(28 + 18);
      expect(body.h - Math.max(...sideYs), node.title).toBe(
        18 + 24 * labelRows,
      );
    }
  });
});
