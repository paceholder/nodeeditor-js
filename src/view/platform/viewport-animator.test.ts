import { describe, expect, it } from "vitest";
import type { Viewport } from "../../core/index.js";
import { ok } from "../../core/index.js";
import type { FrameClock } from "./frame-scheduler.js";
import { createViewportAnimator } from "./viewport-animator.js";

/** A frame clock that runs one frame per `step`, 16 ms apart. */
function fakeClock() {
  let next = 1;
  let time = 0;
  const pending = new Map<number, (t: number) => void>();
  const clock: FrameClock = {
    request(cb) {
      const id = next++;
      pending.set(id, cb);
      return id;
    },
    cancel(id) {
      pending.delete(id);
    },
  };
  return {
    clock,
    step() {
      time += 16;
      const frame = [...pending];
      pending.clear();
      for (const [, cb] of frame) cb(time);
    },
    pending: () => pending.size,
  };
}

function setup(reduced = false, limits = { min: 0.001, max: 1000 }) {
  let viewport: Viewport = { zoom: 1, panX: 0, panY: 0 };
  const sets: Viewport[] = [];
  const fake = fakeClock();
  const animator = createViewportAnimator({
    viewport: {
      get: () => viewport,
      set(v) {
        viewport = {
          zoom: Math.min(limits.max, Math.max(limits.min, v.zoom)),
          panX: v.panX,
          panY: v.panY,
        };
        sets.push(viewport);
        return ok(viewport);
      },
    },
    size: () => ({ width: 400, height: 200 }),
    clock: fake.clock,
    reducedMotion: () => reduced,
  });
  const run = (frames = 200) => {
    for (let i = 0; i < frames && fake.pending() > 0; i++) fake.step();
  };
  return {
    animator,
    fake,
    sets,
    run,
    get: () => viewport,
    setOutside: (v: Viewport) => {
      viewport = v;
    },
  };
}

describe("the viewport animator eases to a target", () => {
  it("moves over several frames and ends exactly on the target", () => {
    const s = setup();
    const target = { zoom: 2, panX: -300, panY: 40 };
    s.animator.animateTo(target);
    s.run();
    expect(s.sets.length).toBeGreaterThan(5);
    expect(s.get()).toEqual(target);
    expect(s.fake.pending()).toBe(0);
    expect(s.animator.target()).toBeUndefined();
  });

  it("keeps the world point at the centre of the view on a straight path", () => {
    const s = setup();
    // The same centre point before and after: a zoom about the centre.
    const from = s.get();
    const centre = { x: 200, y: 100 };
    const worldCentre = {
      x: (centre.x - from.panX) / from.zoom,
      y: (centre.y - from.panY) / from.zoom,
    };
    const zoom = 3;
    s.animator.animateTo({
      zoom,
      panX: centre.x - worldCentre.x * zoom,
      panY: centre.y - worldCentre.y * zoom,
    });
    for (let i = 0; i < 6; i++) {
      s.fake.step();
      const v = s.get();
      expect((centre.x - v.panX) / v.zoom).toBeCloseTo(worldCentre.x, 6);
      expect((centre.y - v.panY) / v.zoom).toBeCloseTo(worldCentre.y, 6);
    }
  });

  it("covers a larger share of what is left at the start than near the end", () => {
    const s = setup();
    s.animator.animateTo({ zoom: 4, panX: 0, panY: 0 });
    s.run(3);
    const early = Math.log(s.get().zoom);
    s.run(200);
    expect(early).toBeGreaterThan(0.2 * Math.log(4));
  });

  it("is cancelled by a change of the viewport it did not make", () => {
    const s = setup();
    s.animator.animateTo({ zoom: 4, panX: 0, panY: 0 });
    s.run(3);
    const person = { zoom: 1.5, panX: 10, panY: 10 };
    s.setOutside(person);
    s.run();
    expect(s.get()).toEqual(person);
    expect(s.animator.target()).toBeUndefined();
    expect(s.fake.pending()).toBe(0);
  });

  it("a new target takes over from where the viewport is, without a jump", () => {
    const s = setup();
    s.animator.animateTo({ zoom: 4, panX: 0, panY: 0 });
    s.run(4);
    const mid = s.get().zoom;
    s.animator.animateTo({ zoom: 8, panX: 0, panY: 0 });
    s.fake.step();
    s.fake.step();
    expect(s.get().zoom).toBeGreaterThanOrEqual(mid);
    s.run();
    expect(s.get().zoom).toBe(8);
  });

  it("stops at the zoom limit when the target is out of reach", () => {
    const s = setup(false, { min: 0.1, max: 2 });
    s.animator.animateTo({ zoom: 50, panX: 0, panY: 0 });
    s.run();
    expect(s.get().zoom).toBe(2);
    expect(s.fake.pending()).toBe(0);
  });

  it("applies the target at once with reduced motion", () => {
    const s = setup(true);
    const target = { zoom: 2, panX: 5, panY: 5 };
    s.animator.animateTo(target);
    expect(s.get()).toEqual(target);
    expect(s.sets).toHaveLength(1);
    expect(s.fake.pending()).toBe(0);
  });

  it("makes no frame request once disposed", () => {
    const s = setup();
    s.animator.animateTo({ zoom: 4, panX: 0, panY: 0 });
    s.animator.dispose();
    expect(s.fake.pending()).toBe(0);
  });
});
