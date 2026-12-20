import { describe, expect, it } from "vitest";
import { nodeId } from "../core/index.js";
import { buildModel, twoPortNode } from "../core/space/scene/scene-fixtures.js";
import { cleanupScope, frames, makeHost, pixelAt } from "./browser-support.js";
import { mountView } from "./mount-view.js";
import { boxNodePainter } from "./render/registries/fallback-painters.js";
import { createPainterRegistries } from "./render/registries/painters.js";

const cleanup = cleanupScope();

function moveNode(model: ReturnType<typeof buildModel>, id: string, x: number) {
  const planned = model.plan({
    kind: "moveNodes",
    moves: [{ node: nodeId(id), position: { x, y: 75 } }],
  });
  if (planned.kind !== "ready") throw new Error("move was not planned");
  model.submit(planned.patch);
}

function flatPainters() {
  const painters = createPainterRegistries();
  painters.nodes.replace("t", boxNodePainter);
  return painters;
}

/** Two views of one model, the second mounted on the first one's scene. */
function setup() {
  const model = buildModel([twoPortNode("a", 100, 75, { w: 60, h: 30 })]);
  const first = mountView(makeHost(220, 150), {
    model,
    painters: flatPainters(),
    theme: { nodeFill: "#ff0000" },
  });
  const second = mountView(makeHost(220, 150), {
    model,
    painters: flatPainters(),
    theme: { nodeFill: "#0000ff" },
    shareSceneWith: first,
  });
  cleanup(() => first.dispose());
  cleanup(() => second.dispose());
  return { model, first, second };
}

describe("two views on one geometry scene", () => {
  it("a model change is computed once and both views repaint it", async () => {
    const { model, first, second } = setup();
    await frames();
    const before = first.geometryStats();
    moveNode(model, "a", 120);
    await frames();
    const after = first.geometryStats();
    // One recompute of the node, however many views look at the scene.
    expect(after?.nodeRebuilds).toBe((before?.nodeRebuilds ?? 0) + 1);
    expect(second.geometryStats()).toEqual(after);
    expect(pixelAt(first.canvases.scene, 120, 75)).toEqual([255, 0, 0, 255]);
    expect(pixelAt(second.canvases.scene, 120, 75)).toEqual([0, 0, 255, 255]);
  });

  it("each view keeps its own theme, selection and viewport", async () => {
    const { first, second } = setup();
    await frames();
    first.selection.replace([{ kind: "node", id: nodeId("a") }]);
    first.viewport.set({ zoom: 2, panX: 0, panY: 0 });
    expect(first.selection.size).toBe(1);
    expect(second.selection.size).toBe(0);
    expect(second.viewport.get().zoom).toBe(1);
  });

  it("each view picks with its own selection order", async () => {
    const model = buildModel([
      twoPortNode("a", 100, 75, { w: 60, h: 30 }),
      twoPortNode("b", 110, 75, { w: 60, h: 30 }),
    ]);
    const first = mountView(makeHost(220, 150), { model });
    const second = mountView(makeHost(220, 150), {
      model,
      shareSceneWith: first,
    });
    cleanup(() => first.dispose());
    cleanup(() => second.dispose());
    await frames();
    first.selection.replace([{ kind: "node", id: nodeId("a") }]);
    second.selection.replace([{ kind: "node", id: nodeId("b") }]);
    const at = (v: typeof first) => {
      const r = v.element.getBoundingClientRect();
      return v.pick(r.left + 105, r.top + 75)[0];
    };
    expect(at(first)).toMatchObject({ nodeId: nodeId("a") });
    expect(at(second)).toMatchObject({ nodeId: nodeId("b") });
  });

  it("asking for registrations of its own, or another model, is rejected", () => {
    const { first, model } = setup();
    const host = makeHost(100, 100);
    expect(() =>
      mountView(host, { model, shareSceneWith: first, zOrder: ["node"] }),
    ).toThrow(/takes its geometry, routers and zOrder/);
    expect(() =>
      mountView(host, {
        model: buildModel([]),
        shareSceneWith: first,
      }),
    ).toThrow(/same model/);
  });

  it("the first view can go first: the second keeps painting and picking", async () => {
    const { model, first, second } = setup();
    await frames();
    first.dispose();
    moveNode(model, "a", 120);
    await frames();
    expect(pixelAt(second.canvases.scene, 120, 75)).toEqual([0, 0, 255, 255]);
    const r = second.element.getBoundingClientRect();
    expect(second.pick(r.left + 120, r.top + 75)[0]).toMatchObject({
      nodeId: nodeId("a"),
    });
  });

  it("the scene is released with the last view that uses it", async () => {
    const { model, first, second } = setup();
    await frames();
    const share = first.sceneShare;
    first.dispose();
    second.dispose();
    expect(share?.alive).toBe(false);
    expect(share?.acquire()).toBeUndefined();
    expect(() =>
      mountView(makeHost(50, 50), { model, shareSceneWith: first }),
    ).toThrow(/is disposed/);
  });
});
