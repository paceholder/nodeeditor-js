/// <reference types="@vitest/browser-playwright" />
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { buildModel, twoPortNode } from "../core/space/scene/scene-fixtures.js";
import { frames, selNode } from "../view/browser-support.js";
import type { MinimapOptions, ViewHandle } from "../view/index.js";
import { NodeEditor } from "./index.js";
import { type Rendered, renderReact } from "./test-support/render-harness.js";

const rendered: Rendered[] = [];
afterEach(async () => {
  for (const r of rendered.splice(0)) await r.unmount();
});

const model = buildModel([twoPortNode("a", 200, 100, { w: 60, h: 30 })]);

async function mount(
  minimap: MinimapOptions | false | undefined,
  strict = false,
) {
  const seen: { view: ViewHandle | null } = { view: null };
  const element = (value: MinimapOptions | false | undefined) =>
    createElement(NodeEditor, {
      model,
      ...(value === undefined ? {} : { minimap: value }),
      ref: (view: ViewHandle | null) => {
        seen.view = view;
      },
    });
  const r = await renderReact(element(minimap), { strict });
  rendered.push(r);
  await frames();
  return { r, seen, element };
}

const box = (r: Rendered) =>
  r.container.querySelector<HTMLElement>('div[data-layer="minimap"]');

describe("the minimap prop", () => {
  it("shows the minimap in the corner asked for, and none without the prop", async () => {
    const withMap = await mount({ placement: "top-left", width: 100 });
    const rect = box(withMap.r)?.getBoundingClientRect();
    const host = withMap.r.container.getBoundingClientRect();
    expect(rect?.left).toBe(host.left + 12);
    expect(rect?.top).toBe(host.top + 12);
    const without = await mount(undefined);
    expect(box(without.r)).toBeNull();
  });

  it("moves, appears and goes away with the prop and never remounts the view", async () => {
    const { r, seen, element } = await mount({ placement: "top-left" });
    const first = seen.view;
    await r.rerender(element({ placement: "bottom-right" }));
    await frames();
    expect(seen.view?.minimap.placement()).toBe("bottom-right");
    await r.rerender(element(false));
    await frames();
    expect(seen.view?.minimap.visible()).toBe(false);
    await r.rerender(element({ placement: "top-right" }));
    await frames();
    expect(seen.view?.minimap.placement()).toBe("top-right");
    expect(seen.view?.minimap.visible()).toBe(true);
    expect(seen.view).toBe(first);
    expect(first?.disposed).toBe(false);
  });

  it("a new width, inset and theme apply without a remount, and a dropped field returns to its default", async () => {
    const { r, seen, element } = await mount({
      placement: "top-left",
      width: 100,
    });
    const first = seen.view;
    await r.rerender(
      element({
        placement: "top-left",
        width: 150,
        inset: 30,
        theme: { nodeFill: "#0f0" },
      }),
    );
    await frames();
    const host = r.container.getBoundingClientRect();
    const rect = box(r)?.getBoundingClientRect();
    expect(rect?.width).toBe(150);
    expect((rect?.left ?? 0) - host.left).toBe(30);
    await r.rerender(element({ placement: "top-left" }));
    await frames();
    expect(box(r)?.getBoundingClientRect().width).toBe(200);
    expect(seen.view).toBe(first);
    expect(first?.disposed).toBe(false);
  });

  it("keeps the viewport and the selection when the prop changes", async () => {
    const { r, seen, element } = await mount({ placement: "top-left" });
    const view = seen.view;
    view?.viewport.set({ zoom: 1.5, panX: -40, panY: 25 });
    view?.selection.replace([selNode("a")]);
    await r.rerender(element({ placement: "bottom-left", width: 120 }));
    await frames();
    expect(seen.view?.viewport.get()).toEqual({
      zoom: 1.5,
      panX: -40,
      panY: 25,
    });
    expect(seen.view?.selection.has(selNode("a"))).toBe(true);
    expect(box(r)?.getBoundingClientRect().width).toBe(120);
    // The frame follows the kept viewport.
    expect(r.container.querySelector("[data-minimap-frame]")).not.toBeNull();
  });

  it("under Strict Mode leaves one minimap box in the page", async () => {
    const { r } = await mount({ placement: "bottom-left" }, true);
    expect(
      r.container.querySelectorAll('div[data-layer="minimap"]'),
    ).toHaveLength(1);
  });
});
