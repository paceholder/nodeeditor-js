import { describe, expect, it } from "vitest";
import type { FrameClock } from "../../platform/frame-scheduler.js";
import {
  cornerNode,
  createToolHarness,
} from "../../test-support/tool-harness.js";
import type { ToolInput } from "../tools/tool-types.js";
import { createHoldDriver } from "./hold-driver.js";

/** A frame clock driven by hand that counts the frames asked for. */
function fakeClock() {
  const pending = new Map<number, (t: number) => void>();
  let requests = 0;
  const clock: FrameClock = {
    request(cb) {
      pending.set(++requests, cb);
      return requests;
    },
    cancel: (id) => void pending.delete(id),
  };
  return {
    clock,
    pending: () => pending.size,
    requests: () => requests,
    frame(now: number) {
      const due = [...pending.values()];
      pending.clear();
      for (const cb of due) cb(now);
    },
  };
}

/** A drag of `a` (right port at x = 40) towards `b` (left port at x = 200). */
function setup() {
  const h = createToolHarness({
    nodes: [cornerNode("a", 0, 0), cornerNode("b", 200, 0)],
    options: { snapMode: "free", portSnapping: {}, holdToConnect: {} },
  });
  const time = fakeClock();
  const sent: ToolInput[] = [];
  const driver = createHoldDriver({
    clock: time.clock,
    router: h.router,
    send(input) {
      sent.push(input);
      h.send(input);
    },
  });
  const move = (x: number, at: number) => {
    h.move({ x, y: 10 }, { time: at });
    driver.update();
  };
  h.down({ x: 20, y: 10 }, { time: 0 });
  driver.update();
  return { h, time, sent, driver, move };
}

describe("frames for a hold", () => {
  it("asks for none while no ports are held together", () => {
    const s = setup();
    for (let i = 1; i <= 20; i++) s.move(20 + i * 5, i);
    expect(s.time.requests()).toBe(0);
  });

  it("sends one tick per frame while the hold waits and stops once it is confirmed", () => {
    const s = setup();
    s.move(176, 100);
    s.move(177, 110);
    expect(s.time.pending()).toBe(1);
    s.time.frame(300);
    expect(s.sent).toEqual([{ type: "tick", time: 300 }]);
    expect(s.time.pending()).toBe(1);
    s.time.frame(600);
    expect(s.sent).toHaveLength(2);
    const p = s.h.log.previews.at(-1);
    expect(p?.kind === "move" && p.joined?.length).toBe(1);
    expect(s.time.pending()).toBe(0);
  });

  it("leaving the ports cancels the frame asked for", () => {
    const s = setup();
    s.move(176, 100);
    s.move(100, 110);
    expect(s.time.pending()).toBe(0);
  });

  it("stops on dispose", () => {
    const s = setup();
    s.move(176, 100);
    s.driver.dispose();
    expect(s.time.pending()).toBe(0);
    s.driver.update();
    expect(s.time.pending()).toBe(0);
  });
});
