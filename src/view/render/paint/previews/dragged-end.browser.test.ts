/** The point at the loose end of a wire being drawn, in a real view, and its removal. */
import { describe, expect, it } from "vitest";
import {
  buildModel,
  twoPortNode,
} from "../../../../core/space/scene/scene-fixtures.js";
import {
  cleanupScope,
  frames,
  makeHost,
  pixelAt,
} from "../../../browser-support.js";
import { mouse } from "../../../interact/input/input-test-support.js";
import { mountView } from "../../../mount-view.js";

const cleanup = cleanupScope();
const POINT = [255, 0, 255] as const;

describe("A dragged wire end shows a point", () => {
  it("a point in the port colours follows the pointer while a connection is drawn, and is gone when the gesture ends", async () => {
    const model = buildModel([twoPortNode("a", 150, 150, { w: 120, h: 80 })]);
    const view = mountView(makeHost(500, 300), {
      model,
      input: { platform: "other" },
      theme: { portFill: "#ff00ff", portStroke: "#ff00ff" },
    });
    cleanup(() => view.dispose());
    await frames(3);
    const layer = view.canvases.interaction;
    const m = mouse(view);
    // From the right port of "a" (210, 150) out to empty canvas.
    m.down(210, 150);
    for (let i = 1; i <= 6; i++) m.move(210 + i * 20, 150 + i * 10);
    await frames(3);
    expect(pixelAt(layer, 330, 210).slice(0, 3)).toEqual([...POINT]);
    m.up(330, 210);
    await frames(3);
    expect(pixelAt(layer, 330, 210)[3]).toBe(0);
  });
});
