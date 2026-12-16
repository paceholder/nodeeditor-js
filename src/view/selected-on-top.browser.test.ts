/// <reference types="@vitest/browser-playwright" />
import { describe, expect, it } from "vitest";
import { nodeId } from "../core/index.js";
import { buildModel, twoPortNode } from "../core/space/scene/scene-fixtures.js";
import { cleanupScope, frames, makeHost } from "./browser-support.js";
import { mouse } from "./interact/input/input-test-support.js";
import { mountView } from "./mount-view.js";

const cleanup = cleanupScope();

describe("selected nodes lie on top", () => {
  it("a node dragged under a later node stays picked on top until deselected, with no extra history", async () => {
    const model = buildModel([
      twoPortNode("first", 0, 0, { w: 100, h: 60 }),
      twoPortNode("later", 300, 0, { w: 100, h: 60 }),
    ]);
    const view = mountView(makeHost(400, 300), {
      model,
      initialViewport: { zoom: 1, panX: 50, panY: 150 },
    });
    cleanup(() => view.dispose());
    await frames();
    const box = view.element.getBoundingClientRect();
    // World (300, 0): the middle of `later`.
    const top = () => view.pick(box.left + 350, box.top + 150)[0];

    const before = model.reader.revision();
    // The mouse helper takes world coordinates.
    mouse(view).drag([0, 0], [280, 0]);
    await frames();
    expect(model.reader.getNode(nodeId("first"))?.position.x).toBe(280);
    expect(top()).toMatchObject({ kind: "node", nodeId: "first" });

    view.selection.clear();
    await frames();
    expect(top()).toMatchObject({ kind: "node", nodeId: "later" });

    // The move is the only change: raising wrote nothing to the document.
    expect(model.reader.revision()).toBe(before + 1);
  });
});
