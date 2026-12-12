/// <reference types="@vitest/browser-playwright" />
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { nodeId } from "../core/index.js";
import { buildModel, twoPortNode } from "../core/space/scene/scene-fixtures.js";
import { cleanupScope, frames, makeHost, selNode } from "./browser-support.js";
import { mouse } from "./interact/input/input-test-support.js";
import type { OverlayAnchor } from "./interact/overlay/overlay-host.js";
import { mountView } from "./mount-view.js";

const cleanup = cleanupScope();

function setup() {
  const model = buildModel([
    twoPortNode("a", 60, 60, { w: 120, h: 80 }),
    twoPortNode("b", 260, 60, { w: 120, h: 80 }),
  ]);
  const view = mountView(makeHost(500, 300), { model });
  cleanup(() => view.dispose());
  return { model, view };
}

/** Content with a button in one corner and padding around it, attached to a node. */
function content(
  view: ReturnType<typeof setup>["view"],
  anchor: OverlayAnchor,
): { box: HTMLElement; button: HTMLButtonElement } {
  const box = document.createElement("div");
  box.style.cssText = "width:100px;height:60px;";
  const button = document.createElement("button");
  button.textContent = "On";
  button.style.cssText = "width:40px;height:20px;";
  box.append(button);
  view.overlay.attach(box, anchor);
  return { box, button };
}

/** The world point under the middle of an element's right half (clear of the button). */
function worldOf(
  view: ReturnType<typeof setup>["view"],
  el: HTMLElement,
  fx = 0.75,
  fy = 0.75,
): [number, number] {
  const r = el.getBoundingClientRect();
  const host = view.element.getBoundingClientRect();
  const vp = view.viewport.get();
  return [
    (r.left + r.width * fx - host.left - vp.panX) / vp.zoom,
    (r.top + r.height * fy - host.top - vp.panY) / vp.zoom,
  ];
}

const positionOf = (m: ReturnType<typeof setup>["model"], id: string) =>
  m.reader.getNode(nodeId(id))?.position;

describe("overlay pointer modes", () => {
  it("a press on node content that misses its controls drags the node", async () => {
    const { model, view } = setup();
    const { box } = content(view, { kind: "node", node: nodeId("a") });
    await frames();
    const before = positionOf(model, "a");
    const [x, y] = worldOf(view, box);
    mouse(view, box).drag([x, y], [x + 40, y + 30]);
    await frames();
    expect(positionOf(model, "a")).toEqual({
      x: (before?.x ?? 0) + 40,
      y: (before?.y ?? 0) + 30,
    });
  });

  it("a control in node content keeps its press: the node stays", async () => {
    const { model, view } = setup();
    const { button } = content(view, { kind: "node", node: nodeId("a") });
    await frames();
    const before = positionOf(model, "a");
    const [x, y] = worldOf(view, button, 0.5, 0.5);
    mouse(view, button).drag([x, y], [x + 40, y + 30]);
    await frames();
    expect(positionOf(model, "a")).toEqual(before);
    expect(view.selection.nodes()).toEqual([]);
  });

  it("node content attached with pointer all keeps every press", async () => {
    const { model, view } = setup();
    const { box } = content(view, {
      kind: "node",
      node: nodeId("a"),
      pointer: "all",
    });
    await frames();
    const before = positionOf(model, "a");
    const [x, y] = worldOf(view, box);
    mouse(view, box).drag([x, y], [x + 40, y + 30]);
    await frames();
    expect(positionOf(model, "a")).toEqual(before);
  });

  it("a menu at a viewport point keeps every press, even over a node", async () => {
    const { view } = setup();
    const a = view.nodeRect(nodeId("a"));
    const host = view.element.getBoundingClientRect();
    const menu = document.createElement("div");
    menu.style.cssText = "width:80px;height:40px;";
    view.overlay.attach(menu, {
      kind: "viewport",
      point: {
        x: (a?.left ?? 0) - host.left + 10,
        y: (a?.top ?? 0) - host.top + 10,
      } as never,
    });
    await frames();
    const [x, y] = worldOf(view, menu);
    mouse(view, menu).down(x, y);
    mouse(view, menu).up(x, y);
    await frames();
    expect(view.selection.nodes()).toEqual([]);
  });

  it("the pointer over node content hovers the node beneath", async () => {
    const { view } = setup();
    const { box } = content(view, { kind: "node", node: nodeId("b") });
    await frames();
    const [x, y] = worldOf(view, box);
    mouse(view, box).move(x, y);
    await frames();
    expect(view.hover.get()).toEqual({ kind: "node", node: "b" });
  });

  it("after a click on a checkbox in the page, a press on the canvas gives the editor focus", async () => {
    const { view } = setup();
    const box = document.createElement("input");
    box.type = "checkbox";
    document.body.append(box);
    cleanup(() => box.remove());
    box.focus();
    await frames();
    mouse(view).down(420, 250);
    mouse(view).up(420, 250);
    expect(document.activeElement).toBe(view.element);
  });
});

describe("keys typed into a field on a node", () => {
  it("letters and Delete go to the field: the selected node is not rotated, mirrored or deleted", async () => {
    const { model, view } = setup();
    const field = document.createElement("input");
    view.overlay.attach(field, { kind: "node", node: nodeId("a") });
    view.selection.replace([selNode("a")]);
    await frames();
    field.focus();
    await userEvent.keyboard("rm{Delete}");
    expect(field.value).toBe("rm");
    const node = model.reader.getNode(nodeId("a"));
    expect(model.reader.nodes()).toHaveLength(2);
    expect(node?.rotation ?? 0).toBe(0);
    expect(node?.mirrored ?? false).toBe(false);
  });
});

describe("focus in a field on a node", () => {
  it("stays in the field when the model, the viewport or the selection change elsewhere", async () => {
    const { model, view } = setup();
    const field = document.createElement("input");
    view.overlay.attach(field, { kind: "node", node: nodeId("a") });
    await frames();
    field.focus();
    expect(document.activeElement).toBe(field);
    model.moveNodes([{ node: nodeId("b"), position: { x: 300, y: 90 } }]);
    view.viewport.panBy(10, 5);
    view.selection.replace([selNode("b")]);
    await frames();
    expect(document.activeElement).toBe(field);
  });
});
