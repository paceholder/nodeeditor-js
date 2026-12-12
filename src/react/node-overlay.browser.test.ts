/// <reference types="@vitest/browser-playwright" />
import {
  createContext,
  createElement,
  type ReactNode,
  useContext,
} from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type NodeId, nodeId } from "../core/index.js";
import { buildModel, twoPortNode } from "../core/space/scene/scene-fixtures.js";
import { frames, selNode } from "../view/browser-support.js";
import type { ViewHandle } from "../view/index.js";
import { key, mouse } from "../view/interact/input/input-test-support.js";
import {
  EditorProvider,
  NodeEditor,
  NodeOverlay,
  type NodeOverlayProps,
  useEditor,
} from "./index.js";
import { type Rendered, renderReact } from "./test-support/render-harness.js";

const rendered: Rendered[] = [];
afterEach(async () => {
  for (const r of rendered.splice(0)) await r.unmount();
});

const seen = { view: null as ViewHandle | null };
beforeEach(() => {
  seen.view = null;
});

function Grab(): null {
  seen.view = useEditor();
  return null;
}

const Theme = createContext("none");
function Label(): ReactNode {
  return createElement("span", { id: "label" }, useContext(Theme));
}

const KEYMAP = [
  { chord: "Delete", command: "edit.delete" },
  { chord: "x", command: "edit.delete" },
] as const;

async function mount(
  overlay: (Omit<NodeOverlayProps, "node"> & { node?: NodeId }) | null,
  content: ReactNode = createElement(Label),
) {
  const model = buildModel([
    twoPortNode("a", 100, 100, { w: 60, h: 40 }),
    twoPortNode("b", 300, 100, { w: 60, h: 40 }),
  ]);
  const tree = (o: typeof overlay): ReactNode =>
    createElement(
      EditorProvider,
      null,
      createElement(
        Theme.Provider,
        { value: "from-host" },
        createElement(NodeEditor, {
          model,
          input: { platform: "other", keymap: KEYMAP },
        }),
        createElement(Grab),
        o
          ? createElement(NodeOverlay, { node: nodeId("a"), ...o }, content)
          : null,
      ),
    );
  const r = await renderReact(tree(overlay));
  rendered.push(r);
  await frames();
  const view = seen.view;
  if (!view) throw new Error("editor did not mount");
  return {
    model,
    view,
    r,
    rerender: (o: typeof overlay) => r.rerender(tree(o)),
  };
}

describe("node overlay", () => {
  it("Context inside the overlay: content reads the host's context value", async () => {
    const { view } = await mount({});
    await frames();
    const label = view.overlayElement.querySelector("#label");
    expect(label?.textContent).toBe("from-host");
  });

  it.each([
    [undefined, "none"],
    ["overview" as const, ""],
  ])(
    "zoomed out, content with minDetail %s is displayed as %j",
    async (minDetail, display) => {
      const { view } = await mount(minDetail ? { minDetail } : {});
      view.viewport.set({ zoom: 0.4, panX: 30, panY: 20 });
      await frames();
      const element = view.overlayElement.firstElementChild as HTMLElement;
      expect(element.style.display).toBe(display);
    },
  );

  it("Overlay unmount: the element leaves the overlay layer", async () => {
    const { view, rerender } = await mount({});
    await frames();
    expect(view.overlayElement.childElementCount).toBe(1);
    await rerender(null);
    await frames();
    expect(view.overlayElement.childElementCount).toBe(0);
  });

  it("Overlay unmount: disposing the whole editor removes it too", async () => {
    const { view, r } = await mount({});
    await frames();
    await r.unmount();
    expect(view.disposed).toBe(true);
    expect(view.overlayElement.childElementCount).toBe(0);
  });

  it("Anchored node removed: hides, reports once, submits nothing", async () => {
    const gone: true[] = [];
    const { model, view } = await mount({
      onNodeGone: () => gone.push(true),
    });
    await frames();
    const slot = view.overlayElement.firstElementChild as HTMLElement;
    expect(slot.style.display).not.toBe("none");
    let changes = 0;
    model.on("change", () => {
      changes += 1;
    });
    model.deleteEntities({ nodes: [nodeId("a")] });
    await frames();
    expect(slot.style.display).toBe("none");
    expect(gone).toHaveLength(1);
    // Only the external delete reached the model; the overlay submitted nothing.
    expect(changes).toBe(1);
  });

  it("Overlay follows the node across pan, zoom and node move", async () => {
    const { model, view } = await mount({});
    await frames();
    const slot = view.overlayElement.firstElementChild as HTMLElement;
    const aligned = () => {
      const rect = view.nodeRect(nodeId("a"));
      const at = slot.getBoundingClientRect();
      expect(at.left).toBeCloseTo(rect?.x ?? Number.NaN, 1);
      expect(at.top).toBeCloseTo(rect?.y ?? Number.NaN, 1);
    };
    aligned();
    view.viewport.panBy(40, 25);
    await frames();
    aligned();
    view.viewport.zoomAt({ x: 150, y: 100 }, 1.5);
    await frames();
    aligned();
    model.moveNodes([{ node: nodeId("a"), position: { x: 180, y: 90 } }]);
    await frames();
    aligned();
  });

  it("Text field keeps its keys: Delete and a bound letter edit text only", async () => {
    const { model, view } = await mount(
      {},
      createElement("input", { id: "field", defaultValue: "abc" }),
    );
    view.selection.replace([selNode("a")]);
    await frames();
    const field = view.overlayElement.querySelector("#field") as HTMLElement;
    field.focus();
    const deleted = key(field, "Delete");
    const letter = key(field, "x");
    expect(deleted.defaultPrevented).toBe(false);
    expect(letter.defaultPrevented).toBe(false);
    expect(model.reader.getNode(nodeId("a"))).toBeDefined();
    expect(view.selection.size).toBe(1);
  });

  it("a pointer press on the content starts no gesture", async () => {
    const { model, view } = await mount(
      {},
      createElement("button", { id: "btn", type: "button" }, "go"),
    );
    await frames();
    const before = view.viewport.get();
    const btn = view.overlayElement.querySelector("#btn") as HTMLElement;
    const m = mouse(view, btn);
    m.down(110, 110);
    m.move(160, 150);
    m.up(160, 150);
    await frames();
    expect(view.viewport.get()).toEqual(before);
    expect(view.selection.size).toBe(0);
    expect(model.reader.getNode(nodeId("a"))?.position).toEqual(
      buildModel([twoPortNode("a", 100, 100, { w: 60, h: 40 })]).reader.getNode(
        nodeId("a"),
      )?.position,
    );
  });
});
