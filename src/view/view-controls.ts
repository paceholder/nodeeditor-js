/**
 * The controls panel as plain DOM: zoom in, zoom out, fit and a lock toggle in a corner of
 * the view. It draws the state of the shared controller (`createControlsController`) and
 * forwards presses to it, so it behaves exactly like the React component. Plain buttons with
 * stable class names and inline SVG icons, in the view's theme by default (controls-look.ts):
 * apps restyle it with CSS, which always wins over that look.
 * It sits in the view's overlay layer, so a press or a wheel turn on it is not the canvas's.
 */
import {
  CONTROLS_ICON_PATHS,
  type ControlsButtonName,
  type ControlsCorner,
  type ControlsOptions,
  type ControlsState,
  createControlsController,
} from "./interact/controls/controls-controller.js";
import { applyControlsLook } from "./interact/controls/controls-look.js";
import type { ViewHandle } from "./view-types.js";

const SVG = "http://www.w3.org/2000/svg";

const CORNER_STYLE: Readonly<Record<ControlsCorner, Record<string, string>>> = {
  "bottom-left": { left: "8px", bottom: "8px" },
  "bottom-right": { right: "8px", bottom: "8px" },
  "top-left": { left: "8px", top: "8px" },
  "top-right": { right: "8px", top: "8px" },
};

export interface ViewControlsHandle {
  /** The panel element (not attached while the corner is `"none"`). */
  readonly element: HTMLElement;
  /** Change options at run time: the corner, buttons, names or zoom step. */
  setOptions(patch: ControlsOptions): void;
  /** Remove the panel and its listeners. Disposing the view removes the panel with it. */
  dispose(): void;
}

function icon(doc: Document, paths: readonly string[]): SVGElement {
  const svg = doc.createElementNS(SVG, "svg");
  for (const [k, v] of Object.entries({
    width: "16",
    height: "16",
    viewBox: "0 0 16 16",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.5",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    focusable: "false",
  }))
    svg.setAttribute(k, v);
  for (const d of paths) {
    const path = doc.createElementNS(SVG, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

/** Mount the panel over `view`. Returns a handle to change options and to remove it. */
export function mountViewControls(
  view: ViewHandle,
  options: ControlsOptions = {},
): ViewControlsHandle {
  const parent = view.overlayElement;
  const doc = parent.ownerDocument;
  const controller = createControlsController(view, options);
  const offLook = applyControlsLook(view);
  const panel = doc.createElement("div");
  panel.className = "nodeeditor-controls";
  Object.assign(panel.style, {
    position: "absolute",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    pointerEvents: "auto",
  });
  const buttons = new Map<ControlsButtonName, HTMLButtonElement>();

  function render(state: ControlsState): void {
    for (const key of ["left", "right", "top", "bottom"] as const)
      panel.style[key] = "";
    if (state.corner === "none") {
      panel.remove();
      return;
    }
    Object.assign(panel.style, CORNER_STYLE[state.corner]);
    if (!panel.isConnected) parent.append(panel);
    const wanted = new Set(state.buttons.map((b) => b.name));
    for (const [name, el] of buttons) {
      if (!wanted.has(name)) {
        el.remove();
        buttons.delete(name);
      }
    }
    for (const b of state.buttons) {
      let el = buttons.get(b.name);
      if (!el) {
        el = doc.createElement("button");
        el.type = "button";
        const name = b.name;
        el.addEventListener("click", () => controller.press(name));
        buttons.set(b.name, el);
      }
      el.className = `nodeeditor-controls__button ${b.className}`;
      el.setAttribute("aria-label", b.label);
      el.title = b.reason ?? b.label;
      el.disabled = !b.enabled;
      if (b.pressed === undefined) el.removeAttribute("aria-pressed");
      else el.setAttribute("aria-pressed", String(b.pressed));
      // The icon changes only with its name, so the focus stays on the button across renders.
      if (el.dataset.icon !== b.icon) {
        el.dataset.icon = b.icon;
        el.replaceChildren(icon(doc, CONTROLS_ICON_PATHS[b.icon]));
      }
    }
    // Keep the buttons in the controller's order.
    panel.append(...state.buttons.flatMap((b) => buttons.get(b.name) ?? []));
  }

  const off = controller.subscribe(() => render(controller.state()));
  render(controller.state());
  let disposed = false;
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    off();
    offLook();
    panel.remove();
  };
  return {
    element: panel,
    setOptions: (patch) => controller.setOptions(patch),
    dispose,
  };
}
