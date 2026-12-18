import { afterEach, describe, expect, it, vi } from "vitest";
import { nodeId } from "../core/index.js";
import { buildModel, twoPortNode } from "../core/space/scene/scene-fixtures.js";
import { cleanupScope, frames, makeHost, selNode } from "./browser-support.js";
import { mountView } from "./mount-view.js";

const cleanup = cleanupScope();
afterEach(() => vi.restoreAllMocks());

/** Two nodes far apart: the main view shows only the first. The second is tall, so a main
 * view panned over it lies inside the document. */
function setup(options: { locked?: boolean } = {}) {
  const model = buildModel([
    twoPortNode("a", 200, 100, { w: 60, h: 30 }),
    twoPortNode("b", 1800, 100, { w: 60, h: 600 }),
  ]);
  const host = makeHost(400, 200);
  const view = mountView(host, {
    model,
    minimap: { width: 100, placement: "bottom-right" },
    ...options,
  });
  cleanup(() => view.dispose());
  const box = view.element.querySelector<HTMLElement>(
    '[data-layer="minimap"]',
  ) as HTMLElement;
  const frame = view.element.querySelector<HTMLElement>(
    "[data-minimap-frame]",
  ) as HTMLElement;
  return { model, view, box, frame };
}

type Setup = ReturnType<typeof setup>;

/** The pointer on the box at a point of its picture (CSS pixels from the picture's corner). */
function pointerAt(s: Setup, type: string, x: number, y: number): PointerEvent {
  const r = s.box.getBoundingClientRect();
  const event = new PointerEvent(type, {
    pointerId: 7,
    pointerType: "mouse",
    isPrimary: true,
    button: 0,
    buttons: type === "pointerup" ? 0 : 1,
    clientX: r.left + s.box.clientLeft + x,
    clientY: r.top + s.box.clientTop + y,
    bubbles: true,
    cancelable: true,
  });
  s.box.dispatchEvent(event);
  return event;
}
/** The frame's centre in picture pixels. */
function frameCentre(s: Setup): { x: number; y: number } {
  const f = s.frame.getBoundingClientRect();
  const r = s.box.getBoundingClientRect();
  return {
    x: f.left + f.width / 2 - r.left - s.box.clientLeft,
    y: f.top + f.height / 2 - r.top - s.box.clientTop,
  };
}
const reduceMotion = (): void => {
  const real = window.matchMedia.bind(window);
  vi.spyOn(window, "matchMedia").mockImplementation((q) =>
    q.includes("prefers-reduced-motion")
      ? ({ ...real(q), matches: true } as MediaQueryList)
      : real(q),
  );
};
const idle = async (s: Setup): Promise<void> => {
  s.view.viewport.set({ zoom: 1, panX: -500, panY: 0 });
  await frames();
};

describe("dragging the minimap's frame pans the main view", () => {
  it("moves the viewport by the matching amount, keeps the frame under the pointer and changes nothing in the model", async () => {
    const s = setup();
    await idle(s);
    const history = s.model.historyState();
    const revision = s.model.reader.revision;
    const before = s.view.viewport.get();
    const c = frameCentre(s);
    pointerAt(s, "pointerdown", c.x, c.y);
    pointerAt(s, "pointermove", c.x + 20, c.y);
    await frames();
    const after = s.view.viewport.get();
    expect(after.zoom).toBe(before.zoom);
    // The main view moved to the right: its pan is smaller, by more than the minimap pixels.
    expect(after.panX).toBeLessThan(before.panX - 20);
    expect(frameCentre(s).x).toBeCloseTo(c.x + 20, 0);
    pointerAt(s, "pointerup", c.x + 20, c.y);
    expect(s.model.historyState()).toEqual(history);
    expect(s.model.reader.revision).toBe(revision);
  });

  it("holds the picture still during a drag and fits it again after the release", async () => {
    const s = setup();
    await idle(s);
    const picture = s.view.canvases.minimap.toDataURL();
    const c = frameCentre(s);
    pointerAt(s, "pointerdown", c.x, c.y);
    // Far beyond the picture's edge: the pointer stays clamped to the box.
    pointerAt(s, "pointermove", c.x + 400, c.y);
    await frames();
    expect(s.view.canvases.minimap.toDataURL()).toBe(picture);
    const b = s.box.getBoundingClientRect();
    // The pointer stops at the picture's edge, so the frame's centre does too.
    expect(frameCentre(s).x).toBeLessThanOrEqual(b.width);
    pointerAt(s, "pointerup", c.x + 400, c.y);
    await frames();
    const g = s.frame.getBoundingClientRect();
    expect(g.left).toBeGreaterThanOrEqual(b.left);
    expect(g.right).toBeLessThanOrEqual(b.right + 1);
  });

  it("works while the view is locked", async () => {
    const s = setup({ locked: true });
    await idle(s);
    const before = s.view.viewport.get();
    const c = frameCentre(s);
    pointerAt(s, "pointerdown", c.x, c.y);
    pointerAt(s, "pointermove", c.x + 10, c.y);
    pointerAt(s, "pointerup", c.x + 10, c.y);
    expect(s.view.viewport.get().panX).toBeLessThan(before.panX);
  });

  it("stops following the pointer after a cancel", async () => {
    const s = setup();
    await idle(s);
    const c = frameCentre(s);
    pointerAt(s, "pointerdown", c.x, c.y);
    pointerAt(s, "pointercancel", c.x, c.y);
    const before = s.view.viewport.get();
    pointerAt(s, "pointermove", c.x + 15, c.y);
    expect(s.view.viewport.get()).toEqual(before);
  });

  it("shows a grab cursor over the frame, a pointer elsewhere and grabbing while dragging", async () => {
    const s = setup();
    await idle(s);
    const c = frameCentre(s);
    pointerAt(s, "pointermove", c.x, c.y);
    expect(s.box.style.cursor).toBe("grab");
    pointerAt(s, "pointermove", 2, 2);
    expect(s.box.style.cursor).toBe("pointer");
    pointerAt(s, "pointerdown", c.x, c.y);
    expect(s.box.style.cursor).toBe("grabbing");
    pointerAt(s, "pointerup", c.x, c.y);
    expect(s.box.style.cursor).toBe("");
  });
});

describe("pressing the picture outside the frame centres the main view there", () => {
  it("jumps with reduced motion and continues as a drag of the frame", async () => {
    reduceMotion();
    const s = setup();
    await idle(s);
    const c = frameCentre(s);
    const target = { x: c.x + 25, y: c.y };
    pointerAt(s, "pointerdown", target.x, target.y);
    await frames();
    expect(frameCentre(s).x).toBeCloseTo(target.x, 0);
    pointerAt(s, "pointermove", target.x - 10, target.y);
    expect(frameCentre(s).x).toBeCloseTo(target.x - 10, 0);
    pointerAt(s, "pointerup", target.x - 10, target.y);
  });

  it("eases there without reduced motion", async () => {
    const s = setup();
    await idle(s);
    const c = frameCentre(s);
    const target = { x: c.x + 25, y: c.y };
    pointerAt(s, "pointerdown", target.x, target.y);
    await vi.waitFor(() => {
      expect(frameCentre(s).x).toBeCloseTo(target.x, 0);
    });
    pointerAt(s, "pointerup", target.x, target.y);
  });
});

describe("the minimap's events stay on the minimap", () => {
  it("starts no tool of the main view and leaves the selection alone", async () => {
    const s = setup();
    await idle(s);
    s.view.selection.replace([selNode("a")]);
    const moved = { x: 200, y: 100 };
    const c = frameCentre(s);
    // A press outside the frame would start a marquee in the main view if it leaked.
    pointerAt(s, "pointerdown", 3, 3);
    pointerAt(s, "pointermove", c.x + 8, c.y + 4);
    pointerAt(s, "pointerup", c.x + 8, c.y + 4);
    await frames();
    expect(s.view.selection.has(selNode("a"))).toBe(true);
    expect(s.model.reader.getNode(nodeId("a"))?.position).toEqual(moved);
  });

  it("does not zoom or pan the main view on the wheel, and prevents the page scroll", async () => {
    const s = setup();
    await idle(s);
    const before = s.view.viewport.get();
    const wheel = new WheelEvent("wheel", {
      deltaY: -120,
      clientX: s.box.getBoundingClientRect().left + 20,
      clientY: s.box.getBoundingClientRect().top + 20,
      bubbles: true,
      cancelable: true,
    });
    s.box.dispatchEvent(wheel);
    await frames();
    expect(wheel.defaultPrevented).toBe(true);
    expect(s.view.viewport.get()).toEqual(before);
  });
});
