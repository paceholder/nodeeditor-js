/**
 * Hold driver: gives a gesture that waits for time to pass one `tick` per frame. DOM-free: an
 * injected frame clock, the router's `needsTicks()` and a callback.
 *
 * After every routed input the DOM adapter calls `update()`. While the active gesture needs
 * ticks, one animation frame is requested (never two); at any other time none is, so a drag
 * that holds no ports together costs no extra frames. A tick repaints nothing by itself.
 */
import type { FrameClock } from "../../platform/frame-scheduler.js";
import type { ToolInput } from "../tools/tool-types.js";

export interface HoldDriverDeps {
  readonly clock: FrameClock;
  readonly router: { needsTicks(): boolean };
  /** Route a tick and run its effects (without calling `update`). */
  readonly send: (input: ToolInput) => void;
}

export interface HoldDriver {
  /** Request or cancel the next frame for the gesture as it is now. */
  update(): void;
  /** Cancel any pending frame; later updates are ignored. */
  dispose(): void;
}

export function createHoldDriver(deps: HoldDriverDeps): HoldDriver {
  let handle: number | undefined;
  let disposed = false;

  function tick(now: number): void {
    handle = undefined;
    if (disposed || !deps.router.needsTicks()) return;
    deps.send({ type: "tick", time: now });
    update();
  }

  function update(): void {
    if (disposed) return;
    if (deps.router.needsTicks()) {
      handle ??= deps.clock.request(tick);
    } else if (handle !== undefined) {
      deps.clock.cancel(handle);
      handle = undefined;
    }
  }

  return {
    update,
    dispose() {
      disposed = true;
      if (handle !== undefined) deps.clock.cancel(handle);
      handle = undefined;
    },
  };
}
