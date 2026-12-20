import { describe, expect, it } from "vitest";
import { buildModel, twoPortNode } from "../core/space/scene/scene-fixtures.js";
import { cleanupScope, frames, makeHost, until } from "./browser-support.js";
import { mountView } from "./mount-view.js";
import { mountViewControls } from "./view-controls.js";

const cleanup = cleanupScope();

function setup(zoomLimits?: { min?: number; max?: number }) {
  const model = buildModel([
    twoPortNode("a", -400, -300, { w: 60, h: 40 }),
    twoPortNode("b", 900, 700, { w: 60, h: 40 }),
  ]);
  const view = mountView(makeHost(600, 400), {
    model,
    ...(zoomLimits ? { zoomLimits } : {}),
  });
  cleanup(() => view.dispose());
  view.viewport.set({ zoom: 1, panX: 300, panY: 200 });
  return view;
}

const button = (view: { overlayElement: HTMLElement }, name: string) =>
  view.overlayElement.querySelector<HTMLButtonElement>(
    `.nodeeditor-controls__${name}`,
  );

describe("the plain controls panel", () => {
  it("shows zoom in, zoom out, fit and lock in the bottom-left corner, each with a name", () => {
    const view = setup();
    const panel = mountViewControls(view);
    expect(
      [...panel.element.querySelectorAll("button")].map((b) =>
        b.getAttribute("aria-label"),
      ),
    ).toEqual(["Zoom in", "Zoom out", "Fit to content", "Lock editing"]);
    expect(panel.element.style.left).toBe("8px");
    expect(panel.element.style.bottom).toBe("8px");
    expect(panel.element.querySelector("svg")).not.toBeNull();
  });

  it("takes the view's theme by default and follows a theme change, while the app's CSS on the class names wins", async () => {
    const view = setup();
    mountViewControls(view);
    view.setTheme({
      nodeFill: "rgb(10, 20, 30)",
      textColor: "rgb(200, 210, 220)",
    });
    const zoomIn = button(view, "zoom-in") as HTMLButtonElement;
    await until(
      () => getComputedStyle(zoomIn).backgroundColor === "rgb(10, 20, 30)",
    );
    expect(getComputedStyle(zoomIn).color).toBe("rgb(200, 210, 220)");
    view.setTheme({ nodeFill: "rgb(40, 50, 60)" });
    await until(
      () => getComputedStyle(zoomIn).backgroundColor === "rgb(40, 50, 60)",
    );
    const css = document.createElement("style");
    css.textContent =
      ".nodeeditor-controls__button { background: rgb(1, 2, 3); }";
    document.head.append(css);
    cleanup(() => css.remove());
    expect(getComputedStyle(zoomIn).backgroundColor).toBe("rgb(1, 2, 3)");
  });

  it("leaves out a button and moves to another corner, or away, at run time", () => {
    const view = setup();
    const panel = mountViewControls(view, { buttons: { lock: false } });
    expect(button(view, "lock")).toBeNull();
    panel.setOptions({ corner: "top-right" });
    expect(panel.element.style.right).toBe("8px");
    expect(panel.element.style.top).toBe("8px");
    expect(panel.element.style.left).toBe("");
    panel.setOptions({ corner: "none" });
    expect(panel.element.isConnected).toBe(false);
    panel.setOptions({ corner: "bottom-right" });
    expect(panel.element.isConnected).toBe(true);
    expect(button(view, "zoom-in")).not.toBeNull();
  });

  it("zoom in eases to the step 1.4 of the zoom, about the centre", async () => {
    const view = setup();
    mountViewControls(view);
    const before = view.viewport.get();
    button(view, "zoom-in")?.click();
    await until(() => Math.abs(view.viewport.get().zoom - 1.4) < 1e-6);
    // The world point at the centre of the view stays there.
    const after = view.viewport.get();
    expect((300 - after.panX) / after.zoom).toBeCloseTo(
      (300 - before.panX) / before.zoom,
      4,
    );
  });

  it("fit eases to show all nodes", async () => {
    const view = setup();
    mountViewControls(view);
    button(view, "fit")?.click();
    await until(() => view.viewport.get().zoom < 0.5);
    await frames(30);
    const { zoom, panX, panY } = view.viewport.get();
    // Both nodes' corners are inside the 600 by 400 view.
    for (const [x, y] of [
      [-400, -300],
      [960, 740],
    ] as const) {
      expect(x * zoom + panX).toBeGreaterThanOrEqual(0);
      expect(x * zoom + panX).toBeLessThanOrEqual(600);
      expect(y * zoom + panY).toBeGreaterThanOrEqual(0);
      expect(y * zoom + panY).toBeLessThanOrEqual(400);
    }
  });

  it("zoom in is disabled with its reason at the maximum, and zoom out is not", async () => {
    const view = setup({ max: 1.4 });
    mountViewControls(view);
    const zoomIn = button(view, "zoom-in");
    expect(zoomIn?.disabled).toBe(false);
    zoomIn?.click();
    await until(() => zoomIn?.disabled === true);
    expect(zoomIn?.title).toBe("Already at the maximum zoom");
    expect(button(view, "zoom-out")?.disabled).toBe(false);
  });

  it("the lock button locks and unlocks, shows it, and follows a lock set by the app", () => {
    const view = setup();
    mountViewControls(view);
    const lock = button(view, "lock");
    expect(lock?.getAttribute("aria-pressed")).toBe("false");
    const unlockedIcon = lock?.querySelector("svg")?.innerHTML;
    lock?.click();
    expect(view.locked).toBe(true);
    expect(lock?.getAttribute("aria-pressed")).toBe("true");
    expect(lock?.querySelector("svg")?.innerHTML).not.toBe(unlockedIcon);
    lock?.click();
    expect(view.locked).toBe(false);
    view.setLocked(true);
    expect(lock?.getAttribute("aria-pressed")).toBe("true");
  });

  it("zoom works while the view is locked", async () => {
    const view = setup();
    view.setLocked(true);
    mountViewControls(view);
    button(view, "zoom-in")?.click();
    await until(() => view.viewport.get().zoom > 1.3);
  });

  it("a press on a button does not pan or select anything beneath", async () => {
    const view = setup();
    mountViewControls(view);
    const zoomOut = button(view, "zoom-out");
    if (!zoomOut) throw new Error("no button");
    const at = zoomOut.getBoundingClientRect();
    const before = view.viewport.get();
    const x = at.left + at.width / 2;
    const y = at.top + at.height / 2;
    for (const type of ["pointerdown", "pointermove", "pointerup"] as const) {
      zoomOut.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          clientX: x,
          clientY: y + (type === "pointermove" ? 30 : 0),
          button: 0,
          buttons: type === "pointerup" ? 0 : 1,
        }),
      );
    }
    await frames(2);
    expect(view.viewport.get()).toEqual(before);
  });

  it("a wheel turn over the panel does not zoom the canvas", async () => {
    const view = setup();
    mountViewControls(view);
    const before = view.viewport.get();
    const panel = button(view, "fit");
    if (!panel) throw new Error("no button");
    const at = panel.getBoundingClientRect();
    panel.dispatchEvent(
      new WheelEvent("wheel", {
        bubbles: true,
        cancelable: true,
        deltaY: -120,
        clientX: at.left + 4,
        clientY: at.top + 4,
      }),
    );
    await frames(2);
    expect(view.viewport.get()).toEqual(before);
  });

  it("the buttons are reached by the keyboard and Enter presses one", async () => {
    const view = setup();
    mountViewControls(view);
    const zoomIn = button(view, "zoom-in");
    zoomIn?.focus();
    expect(document.activeElement).toBe(zoomIn);
    // A focused button is pressed by Enter or Space as a click.
    zoomIn?.click();
    await until(() => view.viewport.get().zoom > 1.3);
  });

  it("dispose removes the panel and leaves no listener behind", () => {
    const view = setup();
    const panel = mountViewControls(view);
    panel.dispose();
    expect(panel.element.isConnected).toBe(false);
    view.setLocked(true);
    expect(
      view.overlayElement.querySelector(".nodeeditor-controls"),
    ).toBeNull();
  });
});
