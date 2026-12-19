/**
 * The padlock of a node a drag cannot move, in a real view: drawn by the scene layer inside
 * the node's top-right corner while the drag lasts, turning with the node, and gone when the
 * drag ends.
 */
import { describe, expect, it } from "vitest";
import {
  applyPoint,
  createGeometryScene,
  createGraphModel,
  type NodeId,
  type Point,
} from "../../../core/index.js";
import { DEFAULT_GROUP_FRAME_METRICS } from "../../../core/space/geometry/group-frame.js";
import {
  cleanupScope,
  frames,
  makeHost,
  pixelAt,
  selNode,
} from "../../browser-support.js";
import { mouse } from "../../interact/input/input-test-support.js";
import { mountView } from "../../mount-view.js";
import { INSET_PX } from "../decorations/decoration-layout.js";

const cleanup = cleanupScope();

// Pure colours so no other drawing is mistaken for the padlock.
const WARNING = [0, 255, 0] as const;

async function setup(rotate: boolean) {
  const model = createGraphModel({
    capabilityPolicy: {
      decide: (action, node) =>
        action === "move" && node.type === "fixed" ? false : undefined,
    },
  });
  for (const type of ["free", "fixed"])
    model.registry.register({
      type,
      label: type,
      defaultSize: { width: 100, height: 60 },
    });
  model.createNode("free", { x: 200, y: 150 });
  model.createNode("fixed", { x: 450, y: 150 });
  const [free, fixed] = model.reader.nodes().map((n) => n.id) as NodeId[];
  if (!free || !fixed) throw new Error("nodes missing");
  if (rotate) model.rotateNodes([fixed], 1);
  const view = mountView(makeHost(700, 400), {
    model,
    input: { platform: "other" },
    theme: {
      warningColor: "#00ff00",
      selectionColor: "#0000ff",
      backgroundColor: "#000000",
      textColor: "#ffffff",
      nodeFill: "#808080",
    },
  });
  cleanup(() => view.dispose());
  const scene = createGeometryScene(model);
  cleanup(() => scene.dispose());
  view.selection.replace([selNode(free), selNode(fixed)]);
  await frames(3);
  const entry = scene.node(fixed);
  if (!entry) throw new Error("no entry");
  // The padlock's box sits inside the body's top-right corner, inset, in the node's own space.
  const side = DEFAULT_GROUP_FRAME_METRICS.lockSizePx;
  const local = { x: 50 - INSET_PX - side / 2, y: -30 + INSET_PX + side / 2 };
  const at = (dx: number, dy: number): Point<"world"> =>
    applyPoint(entry.toWorld, {
      x: local.x + dx,
      y: local.y + dy,
    } as Point<"local">);
  const rgb = (p: Point<"world">) =>
    pixelAt(view.canvases.scene, p.x, p.y).slice(0, 3);
  return { view, rgb, at };
}

describe("Padlock inside the title area", () => {
  for (const rotate of [false, true]) {
    it(`a blocked node shows a padlock inside its ${rotate ? "rotated " : ""}body's top-right corner during the drag, and none after`, async () => {
      const { view, rgb, at } = await setup(rotate);
      // The middle of the padlock's filled body, below the shackle.
      const side = DEFAULT_GROUP_FRAME_METRICS.lockSizePx;
      const lock = at(0, 0.19 * side);
      expect(rgb(lock)).not.toEqual([...WARNING]);

      const m = mouse(view);
      m.down(200, 150);
      for (let i = 1; i <= 5; i++) m.move(200 + i * 8, 150);
      await frames(3);
      expect(rgb(lock)).toEqual([...WARNING]);
      // Nothing else marks the node: the interaction layer is empty along its left edge.
      const edge = at(-100, 30);
      expect(pixelAt(view.canvases.interaction, edge.x, edge.y)[3]).toBe(0);
      m.up(240, 150);
      await frames(3);
      expect(rgb(lock)).not.toEqual([...WARNING]);
    });
  }
});
