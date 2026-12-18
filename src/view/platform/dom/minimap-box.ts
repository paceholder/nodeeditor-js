/**
 * The DOM of the minimap: a positioned box over a corner of the view that holds the
 * minimap's canvas and the frame element that marks the area the main view shows. The box
 * takes pointer input (see `minimap-input.ts`); the canvas and the frame take none, so every
 * press lands on the box. It is hidden from assistive technology like the other canvases.
 * Browser APIs are only touched when `createMinimapBox` is called.
 */

export type MinimapCorner =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

export interface FrameRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface MinimapBox {
  readonly element: HTMLDivElement;
  readonly canvas: HTMLCanvasElement;
  place(corner: MinimapCorner, inset: number): void;
  /** CSS size of the box, and the backing store of its canvas in device pixels. */
  resize(cssWidth: number, cssHeight: number, dpr: number): void;
  /** Background and border colours, from the theme. */
  paintBox(fill: string, stroke: string): void;
  /** Fill and border colours of the frame, from the theme. */
  paintFrame(fill: string, stroke: string): void;
  /**
   * Place the frame, given in pixels of a picture `width` by `height`. It is placed in
   * percent, so it stays on the canvas, which fills the box's inner area, whatever the
   * border takes.
   */
  setFrame(frame: FrameRect, width: number, height: number): void;
  destroy(): void;
}

export function createMinimapBox(
  parent: HTMLElement,
  canvas: HTMLCanvasElement,
): MinimapBox {
  const doc = parent.ownerDocument;
  const element = doc.createElement("div");
  element.dataset.layer = "minimap";
  element.setAttribute("aria-hidden", "true");
  element.style.cssText =
    "position:absolute;overflow:hidden;box-sizing:border-box;pointer-events:auto;touch-action:none;" +
    "border-width:1px;border-style:solid;border-radius:4px;";
  canvas.style.cssText =
    "position:absolute;left:0;top:0;width:100%;height:100%;display:block;pointer-events:none;";
  const frame = doc.createElement("div");
  frame.dataset.minimapFrame = "";
  frame.style.cssText =
    "position:absolute;left:0;top:0;box-sizing:border-box;pointer-events:none;" +
    "border-width:1px;border-style:solid;";
  element.append(canvas, frame);
  parent.append(element);
  return {
    element,
    canvas,
    place(corner, inset) {
      const px = `${inset}px`;
      const style = element.style;
      style.left = corner.endsWith("left") ? px : "";
      style.right = corner.endsWith("right") ? px : "";
      style.top = corner.startsWith("top") ? px : "";
      style.bottom = corner.startsWith("bottom") ? px : "";
    },
    resize(cssWidth, cssHeight, dpr) {
      element.style.width = `${cssWidth}px`;
      element.style.height = `${cssHeight}px`;
      // The border sits outside the canvas area: the canvas is the content box.
      const w = Math.max(1, Math.round(cssWidth * dpr));
      const h = Math.max(1, Math.round(cssHeight * dpr));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
    },
    paintBox(fill, stroke) {
      element.style.background = fill;
      element.style.borderColor = stroke;
    },
    paintFrame(fill, stroke) {
      frame.style.background = fill;
      frame.style.borderColor = stroke;
    },
    setFrame(r, width, height) {
      const pct = (v: number, of: number): string => `${(100 * v) / of}%`;
      frame.style.left = pct(r.x, width);
      frame.style.top = pct(r.y, height);
      frame.style.width = pct(Math.max(0, r.w), width);
      frame.style.height = pct(Math.max(0, r.h), height);
    },
    destroy() {
      canvas.width = 0;
      canvas.height = 0;
      element.remove();
    },
  };
}
