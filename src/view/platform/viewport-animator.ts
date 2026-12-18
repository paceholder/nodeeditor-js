/**
 * Eases the viewport from where it is to a target, one frame at a time: the zoom and the
 * point of the world at the centre of the view move together (the zoom on a logarithmic
 * scale, so equal steps feel equal), which makes a zoom about the centre and a fit to a far
 * place the same kind of movement. Each frame covers a share of what is left, so it starts
 * fast and settles, and a new target takes over from wherever the viewport is.
 *
 * Any change of the viewport that this animator did not make (the person panning, the wheel,
 * an app call, a non-smooth command) cancels the movement, so a gesture never fights it.
 * With reduced motion the target is applied at once. It owns no viewport state: it reads and
 * sets through the view's viewport, so limits and notifications work as for any change.
 */
import type { Rejection, Result, Viewport } from "../../core/index.js";
import type { FrameClock } from "./frame-scheduler.js";

export interface ViewportAnimatorDeps {
  readonly viewport: {
    get(): Viewport;
    set(v: Viewport): Result<Viewport, Rejection>;
  };
  /** CSS size of the view; the world point at its centre is what moves. */
  readonly size: () => { readonly width: number; readonly height: number };
  readonly clock: FrameClock;
  /** Asked when a movement is requested: true applies the target at once. */
  readonly reducedMotion: () => boolean;
  /** Time constant of the easing in milliseconds: smaller is quicker. Default 80. */
  readonly settleMs?: number;
}

export interface ViewportAnimator {
  /** Ease to `target`; replaces any movement in progress. */
  animateTo(target: Viewport): void;
  /** Where the movement in progress ends; undefined when there is none. */
  target(): Viewport | undefined;
  /** Stop where the viewport is. */
  cancel(): void;
  dispose(): void;
}

const DEFAULT_SETTLE_MS = 80;
/** A frame longer than this counts as this long, so a stall does not jump the movement. */
const MAX_FRAME_MS = 50;
const ZOOM_DONE = 1e-4;
const CENTRE_DONE_PX = 0.05;

interface Pose {
  readonly logZoom: number;
  readonly cx: number;
  readonly cy: number;
}

export function createViewportAnimator(
  deps: ViewportAnimatorDeps,
): ViewportAnimator {
  const settle = deps.settleMs ?? DEFAULT_SETTLE_MS;
  let goal: Viewport | undefined;
  let handle: number | undefined;
  let lastTime = 0;
  // What the animator set last: a viewport that differs was changed by someone else.
  let lastSet: Viewport | undefined;

  const poseOf = (v: Viewport): Pose => {
    const { width, height } = deps.size();
    return {
      logZoom: Math.log(v.zoom),
      cx: (width / 2 - v.panX) / v.zoom,
      cy: (height / 2 - v.panY) / v.zoom,
    };
  };
  const viewportOf = (p: Pose): Viewport => {
    const { width, height } = deps.size();
    const zoom = Math.exp(p.logZoom);
    return {
      zoom,
      panX: width / 2 - p.cx * zoom,
      panY: height / 2 - p.cy * zoom,
    };
  };
  const same = (a: Viewport, b: Viewport): boolean =>
    a.zoom === b.zoom && a.panX === b.panX && a.panY === b.panY;

  function stop(): void {
    if (handle !== undefined) deps.clock.cancel(handle);
    handle = undefined;
    goal = undefined;
    lastSet = undefined;
  }

  function tick(time: number): void {
    handle = undefined;
    if (!goal || !lastSet) return;
    const now = deps.viewport.get();
    if (!same(now, lastSet)) {
      stop();
      return;
    }
    const dt = Math.min(Math.max(time - lastTime, 0), MAX_FRAME_MS);
    lastTime = time;
    const share = 1 - Math.exp(-dt / settle);
    const from = poseOf(now);
    const to = poseOf(goal);
    const zoomLeft = to.logZoom - from.logZoom;
    const centreLeft = Math.hypot(to.cx - from.cx, to.cy - from.cy) * now.zoom;
    const done = Math.abs(zoomLeft) < ZOOM_DONE && centreLeft < CENTRE_DONE_PX;
    const next = done
      ? goal
      : viewportOf({
          logZoom: from.logZoom + zoomLeft * share,
          cx: from.cx + (to.cx - from.cx) * share,
          cy: from.cy + (to.cy - from.cy) * share,
        });
    const set = deps.viewport.set(next);
    if (!set.ok) {
      stop();
      return;
    }
    const after = deps.viewport.get();
    if (done || same(after, now)) {
      stop();
      return;
    }
    // The viewport held the zoom at a limit: the goal's zoom is out of reach, so aim for the
    // same centre at the zoom that is reachable.
    if (!done && after.zoom !== next.zoom) {
      goal = viewportOf({
        logZoom: Math.log(after.zoom),
        cx: to.cx,
        cy: to.cy,
      });
    }
    lastSet = after;
    handle = deps.clock.request(tick);
  }

  return {
    animateTo(target) {
      if (deps.reducedMotion()) {
        stop();
        deps.viewport.set(target);
        return;
      }
      const { width, height } = deps.size();
      if (!(width > 0) || !(height > 0)) {
        stop();
        deps.viewport.set(target);
        return;
      }
      goal = target;
      lastSet = deps.viewport.get();
      if (handle === undefined) {
        lastTime = Number.NaN;
        handle = deps.clock.request((time) => {
          // The first frame only starts the clock: there is no previous frame to measure.
          lastTime = time;
          handle = deps.clock.request(tick);
        });
      }
    },
    target: () => goal,
    cancel: stop,
    dispose: stop,
  };
}
