/**
 * Pointer input of the minimap's box: dragging the frame, and pressing elsewhere to centre the
 * main view there and carry on as a drag of the frame. It only reads the minimap's picture and
 * sets the main view's viewport; it never touches the model, the selection or the history.
 *
 * The main view's input listens on the view's root element, which holds the box, so the box
 * stops every event type the root listens to before it bubbles, and the wheel is prevented so
 * the page does not scroll under it. Browser APIs are only touched by `attachMinimapInput`.
 */
import type { Viewport } from "../../../core/index.js";
import type { MinimapFit } from "../minimap-fit.js";

export interface MinimapInputDeps {
  readonly element: HTMLElement;
  /** The picture as it is now ; undefined without one. */
  readonly fit: () => MinimapFit | undefined;
  /** A drag starts or ends: the picture's fit is held still in between. */
  readonly hold: (held: boolean) => void;
  readonly viewport: {
    get(): Viewport;
    set(v: Viewport): unknown;
  };
  /** CSS size of the main view. */
  readonly size: () => { readonly width: number; readonly height: number };
  /** Ease the main view to a viewport (jumps with reduced motion). */
  readonly ease: (target: Viewport) => void;
}

const STOPPED = [
  "pointerdown",
  "pointermove",
  "pointerup",
  "pointercancel",
  "lostpointercapture",
  "contextmenu",
] as const;

export function attachMinimapInput(deps: MinimapInputDeps): () => void {
  const { element } = deps;
  let drag: { pointer: number; dx: number; dy: number } | undefined;

  /** A point of the box in the picture's own pixels, clamped to the picture. */
  const local = (
    e: PointerEvent,
    fit: MinimapFit,
  ): { x: number; y: number } => {
    const r = element.getBoundingClientRect();
    const sx = element.clientWidth > 0 ? fit.width / element.clientWidth : 1;
    const sy = element.clientHeight > 0 ? fit.height / element.clientHeight : 1;
    const x = (e.clientX - r.left - element.clientLeft) * sx;
    const y = (e.clientY - r.top - element.clientTop) * sy;
    return {
      x: Math.min(Math.max(x, 0), fit.width),
      y: Math.min(Math.max(y, 0), fit.height),
    };
  };
  /** The viewport with the world point `(wx, wy)` at the centre of the main view. */
  const centredOn = (wx: number, wy: number): Viewport => {
    const { zoom } = deps.viewport.get();
    const { width, height } = deps.size();
    return { zoom, panX: width / 2 - wx * zoom, panY: height / 2 - wy * zoom };
  };
  const cursor = (value: string): void => {
    element.style.cursor = value;
  };
  const overFrame = (fit: MinimapFit, x: number, y: number): boolean =>
    x >= fit.frame.x &&
    x <= fit.frame.x + fit.frame.w &&
    y >= fit.frame.y &&
    y <= fit.frame.y + fit.frame.h;

  const end = (e: PointerEvent): void => {
    if (!drag || e.pointerId !== drag.pointer) return;
    drag = undefined;
    deps.hold(false);
    if (element.hasPointerCapture?.(e.pointerId)) {
      element.releasePointerCapture(e.pointerId);
    }
    cursor("");
  };

  const onDown = (e: PointerEvent): void => {
    if (e.button !== 0 || drag) return;
    const fit = deps.fit();
    if (!fit) return;
    e.preventDefault();
    const at = local(e, fit);
    deps.hold(true);
    if (overFrame(fit, at.x, at.y)) {
      drag = {
        pointer: e.pointerId,
        dx: at.x - (fit.frame.x + fit.frame.w / 2),
        dy: at.y - (fit.frame.y + fit.frame.h / 2),
      };
    } else {
      const world = fit.toWorld(at.x, at.y);
      deps.ease(centredOn(world.x, world.y));
      drag = { pointer: e.pointerId, dx: 0, dy: 0 };
    }
    try {
      element.setPointerCapture?.(e.pointerId);
    } catch {
      // A pointer that is no longer active (a synthetic one) cannot be captured.
    }
    cursor("grabbing");
  };

  const onMove = (e: PointerEvent): void => {
    const fit = deps.fit();
    if (!fit) return;
    const at = local(e, fit);
    if (!drag) {
      cursor(overFrame(fit, at.x, at.y) ? "grab" : "pointer");
      return;
    }
    if (e.pointerId !== drag.pointer) return;
    const world = fit.toWorld(at.x - drag.dx, at.y - drag.dy);
    deps.viewport.set(centredOn(world.x, world.y));
  };

  const stop = (e: Event): void => e.stopPropagation();
  const onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    e.stopPropagation();
  };
  const handlers: Array<[string, (e: PointerEvent) => void]> = [
    ["pointerdown", onDown],
    ["pointermove", onMove],
    ["pointerup", end],
    ["pointercancel", end],
    ["lostpointercapture", end],
  ];
  for (const [type, fn] of handlers) {
    element.addEventListener(type, fn as EventListener);
  }
  for (const type of STOPPED) element.addEventListener(type, stop);
  element.addEventListener("wheel", onWheel, { passive: false });
  const onLeave = (): void => {
    if (!drag) cursor("");
  };
  element.addEventListener("pointerleave", onLeave);

  return () => {
    for (const [type, fn] of handlers) {
      element.removeEventListener(type, fn as EventListener);
    }
    for (const type of STOPPED) element.removeEventListener(type, stop);
    element.removeEventListener("wheel", onWheel);
    element.removeEventListener("pointerleave", onLeave);
    if (drag) deps.hold(false);
    drag = undefined;
  };
}
