import { describe, expect, it } from "vitest";
import type { Availability } from "../../../core/index.js";
import {
  type ControlsTarget,
  createControlsController,
} from "./controls-controller.js";

/** A view stand-in: zoom limits and a lock the test can move, and a log of what ran. */
function fakeView() {
  const listeners = new Map<string, Set<() => void>>();
  const log: { id: string; args: unknown }[] = [];
  const state = { zoom: 1, max: 4, min: 0.25, locked: false };
  const emit = (event: string) => {
    for (const l of [...(listeners.get(event) ?? [])]) l();
  };
  const view: ControlsTarget = {
    get locked() {
      return state.locked;
    },
    setLocked(next) {
      state.locked = next;
      emit("lock");
    },
    commands: {
      run(id, args) {
        log.push({ id, args });
        return undefined;
      },
      availability(id): Availability {
        if (id === "view.zoomIn" && state.zoom >= state.max) {
          return {
            available: false,
            rejection: {
              code: "out-of-range",
              message: "Already at the maximum zoom",
              entities: [],
            },
          };
        }
        return { available: true };
      },
    },
    on(event, listener) {
      const set = listeners.get(event) ?? new Set();
      listeners.set(event, set);
      set.add(listener);
      return () => set.delete(listener);
    },
  };
  return {
    view,
    log,
    state,
    emit,
    count: () => [...listeners.values()].reduce((n, s) => n + s.size, 0),
  };
}

describe("the controls controller", () => {
  it("lists zoom in, zoom out, fit and lock, with names and class names", () => {
    const { view } = fakeView();
    const s = createControlsController(view).state();
    expect(s.corner).toBe("bottom-left");
    expect(s.buttons.map((b) => b.name)).toEqual([
      "zoomIn",
      "zoomOut",
      "fit",
      "lock",
    ]);
    expect(s.buttons.map((b) => b.className)).toEqual([
      "nodeeditor-controls__zoom-in",
      "nodeeditor-controls__zoom-out",
      "nodeeditor-controls__fit",
      "nodeeditor-controls__lock",
    ]);
    expect(s.buttons.every((b) => b.label.length > 0)).toBe(true);
  });

  it("leaves out a button switched off and takes a given name", () => {
    const { view } = fakeView();
    const c = createControlsController(view, {
      buttons: { lock: false },
      labels: { fit: "Alles zeigen" },
    });
    const names = c.state().buttons.map((b) => b.name);
    expect(names).toEqual(["zoomIn", "zoomOut", "fit"]);
    expect(c.state().buttons[2]?.label).toBe("Alles zeigen");
  });

  it("zoom presses run the view's commands with the step 1.4, eased", () => {
    const { view, log } = fakeView();
    const c = createControlsController(view);
    c.press("zoomIn");
    c.press("zoomOut");
    c.press("fit");
    expect(log).toEqual([
      { id: "view.zoomIn", args: { factor: 1.4, smooth: true } },
      { id: "view.zoomOut", args: { factor: 1.4, smooth: true } },
      { id: "view.fitAll", args: { smooth: true } },
    ]);
  });

  it("a given step replaces 1.4", () => {
    const { view, log } = fakeView();
    createControlsController(view, { zoomStep: 2 }).press("zoomIn");
    expect(log[0]?.args).toEqual({ factor: 2, smooth: true });
  });

  it("zoom in is disabled with the command's reason at the maximum, and zoom out is not", () => {
    const { view, state, log } = fakeView();
    state.zoom = 4;
    const c = createControlsController(view);
    const [zoomIn, zoomOut] = c.state().buttons;
    expect(zoomIn?.enabled).toBe(false);
    expect(zoomIn?.reason).toBe("Already at the maximum zoom");
    expect(zoomOut?.enabled).toBe(true);
    c.press("zoomIn");
    expect(log).toEqual([]);
  });

  it("the lock button toggles the view's lock and shows it, also when the app sets it", () => {
    const { view } = fakeView();
    const c = createControlsController(view);
    const lock = () => c.state().buttons.find((b) => b.name === "lock");
    expect(lock()?.pressed).toBe(false);
    expect(lock()?.icon).toBe("unlocked");
    c.press("lock");
    expect(view.locked).toBe(true);
    expect(lock()?.pressed).toBe(true);
    expect(lock()?.icon).toBe("locked");
    c.press("lock");
    expect(view.locked).toBe(false);
    view.setLocked(true);
    expect(lock()?.pressed).toBe(true);
  });

  it("zoom keeps working while the view is locked", () => {
    const { view, log } = fakeView();
    view.setLocked(true);
    createControlsController(view).press("zoomIn");
    expect(log).toHaveLength(1);
  });

  it("tells subscribers about a change of state, and only then", () => {
    const { view, state, emit } = fakeView();
    const c = createControlsController(view);
    let calls = 0;
    c.subscribe(() => calls++);
    emit("viewport");
    expect(calls).toBe(0);
    state.zoom = 4;
    emit("viewport");
    expect(calls).toBe(1);
    const before = c.state();
    emit("viewport");
    expect(c.state()).toBe(before);
    c.setOptions({ corner: "top-right" });
    expect(calls).toBe(2);
    expect(c.state().corner).toBe("top-right");
  });

  it("a corner of none is reported, and one change of options keeps the others", () => {
    const { view } = fakeView();
    const c = createControlsController(view, { buttons: { fit: false } });
    c.setOptions({ corner: "none" });
    expect(c.state().corner).toBe("none");
    c.setOptions({ labels: { zoomIn: "More" } });
    expect(c.state().buttons.map((b) => b.name)).not.toContain("fit");
    expect(c.state().buttons[0]?.label).toBe("More");
  });

  it("holds no view listener until subscribed and none after the last unsubscribe", () => {
    const { view, count } = fakeView();
    const c = createControlsController(view);
    c.state();
    expect(count()).toBe(0);
    const a = c.subscribe(() => {});
    const b = c.subscribe(() => {});
    expect(count()).toBe(3);
    a();
    expect(count()).toBe(3);
    b();
    expect(count()).toBe(0);
  });
});
