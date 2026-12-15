/**
 * The padlock badge of a node a drag cannot move, in a real view: drawn by the scene layer
 * on the node's top-right corner while the drag lasts, turning with the node, and gone when
 * the drag ends.
 */
import { describe, expect, it } from "vitest";
import {
  applyPoint,
  createGeometryScene,
  createGraphModel,
  type NodeId,
  type Point,
} from "../../../core/index.js";
import {
  cleanupScope,
  frames,
  makeHost,
  pixelAt,
  selNode,
} from "../../browser-support.js";
import { mouse } from "../../interact/input/input-test-support.js";
import { mountView } from "../../mount-view.js";

const cleanup = cleanupScope();

// Pure colours so no other drawing is mistaken for the badge.
const WARNING = [0, 255, 0] as const;
const INK = [0, 0, 0] as const;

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
  // The badge is centred on the top-right corner of the body in the node's own space.
  const local = { x: 50, y: -30 };
  const at = (dx: number, dy: number): Point<"world"> =>
    applyPoint(entry.toWorld, {
      x: local.x + dx,
      y: local.y + dy,
    } as Point<"local">);
  const rgb = (p: Point<"world">) =>
    pixelAt(view.canvases.scene, p.x, p.y).slice(0, 3);
  return { view, rgb, at };
}

describe("a node a drag cannot move shows a padlock badge for the duration of the gesture", () => {
  for (const rotate of [false, true]) {
    it(`draws the badge on the ${rotate ? "rotated " : ""}body's top-right corner during the drag and removes it at the end`, async () => {
      const { view, rgb, at } = await setup(rotate);
      // A point on the badge's disc beside the shackle, and the middle of the padlock body.
      const disc = at(-8, -2);
      const icon = at(0, 1);
      expect(rgb(disc)).not.toEqual([...WARNING]);

      const m = mouse(view);
      m.down(200, 150);
      for (let i = 1; i <= 5; i++) m.move(200 + i * 8, 150);
      await frames(3);
      expect(rgb(disc)).toEqual([...WARNING]);
      expect(rgb(icon)).toEqual([...INK]);
      // Nothing else marks the node: the interaction layer is empty along its left edge.
      const edge = at(-100, 30);
      expect(pixelAt(view.canvases.interaction, edge.x, edge.y)[3]).toBe(0);
      m.up(240, 150);
      await frames(3);
      expect(rgb(disc)).not.toEqual([...WARNING]);
    });
  }
});
