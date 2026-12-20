/**
 * Optional controls panel: zoom in, zoom out, fit to content and a lock toggle.
 * A thin renderer of the view's controls controller (`createControlsController`): buttons,
 * names, availability, the lock state and what a press does all come from there, the same
 * as for the plain DOM panel. Plain buttons with stable class names and inline SVG icons, in
 * the view's theme by default (`applyControlsLook`; app CSS wins), placed in a corner of the view (bottom-left by default). Apps restyle
 * it, move it, drop single buttons, replace the icons, add buttons of their own as children,
 * or render their own controls with the hooks instead.
 */

import {
  type CSSProperties,
  createElement,
  type ReactNode,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import {
  applyControlsLook,
  CONTROLS_ICON_PATHS,
  type ControlsState,
  createControlsController,
} from "../view/advanced.js";
import type {
  ControlsButtonName,
  ControlsCorner,
  ControlsIcon,
} from "../view/index.js";
import { useEditor } from "./editor-context.js";

function icon(which: ControlsIcon): ReactNode {
  return createElement(
    "svg",
    {
      width: 16,
      height: 16,
      viewBox: "0 0 16 16",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.5,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": true,
      focusable: false,
    },
    ...CONTROLS_ICON_PATHS[which].map((d) =>
      createElement("path", { key: d, d }),
    ),
  );
}

export interface ViewControlsProps {
  /** Corner of the view, or `"none"` for no panel. Default `"bottom-left"`. */
  readonly corner?: ControlsCorner | "none";
  /** Set a button to `false` to leave it out. All four show by default. */
  readonly buttons?: Partial<Readonly<Record<ControlsButtonName, boolean>>>;
  /** Zoom factor of one press of the zoom buttons. Default 1.4. */
  readonly zoomFactor?: number;
  /** Accessible names and tooltips, for localization. */
  readonly labels?: Partial<Readonly<Record<ControlsButtonName, string>>>;
  /** Replacement icons (any element, such as your icon set's), by button and state. */
  readonly icons?: Partial<Readonly<Record<ControlsIcon, ReactNode>>>;
  readonly className?: string;
  readonly style?: CSSProperties;
  /** Buttons of your own, after the built-in ones: use `ControlsButton`. */
  readonly children?: ReactNode;
}

export interface ControlsButtonProps {
  /** Accessible name; also the tooltip unless `title` is given. */
  readonly label: string;
  readonly onClick: () => void;
  readonly disabled?: boolean;
  /** Tooltip. Defaults to `label`; a disabled button might explain why. */
  readonly title?: string;
  /** Set for a toggle: the button then reports `aria-pressed`. */
  readonly pressed?: boolean;
  readonly className?: string;
  readonly children?: ReactNode;
}

/** One button of the panel. Use it as a child of `ViewControls` to add your own. */
export function ControlsButton(props: ControlsButtonProps): ReactNode {
  return createElement(
    "button",
    {
      type: "button",
      className: ["nodeeditor-controls__button", props.className]
        .filter(Boolean)
        .join(" "),
      "aria-label": props.label,
      title: props.title ?? props.label,
      disabled: props.disabled === true,
      ...(props.pressed === undefined ? {} : { "aria-pressed": props.pressed }),
      onClick: props.onClick,
    },
    props.children,
  );
}

const CORNER_STYLE: Readonly<Record<ControlsCorner, CSSProperties>> = {
  "bottom-left": { left: 8, bottom: 8 },
  "bottom-right": { right: 8, bottom: 8 },
  "top-left": { left: 8, top: 8 },
  "top-right": { right: 8, top: 8 },
};

const NO_STATE: ControlsState = { corner: "none", buttons: [] };
const NEVER = (): (() => void) => () => {};

export function ViewControls(props: ViewControlsProps): ReactNode {
  const view = useEditor();
  // The controller holds no listener until subscribed, so making one here leaks nothing.
  const controller = useMemo(
    () => (view ? createControlsController(view) : undefined),
    [view],
  );
  // The props are the options, applied as this renders: a button or label dropped from
  // the props is dropped here too.
  controller?.configure({
    corner: props.corner ?? "bottom-left",
    ...(props.zoomFactor === undefined ? {} : { zoomStep: props.zoomFactor }),
    buttons: { ...props.buttons },
    labels: { ...props.labels },
  });
  // The theme's look for the buttons; the app's CSS on the class names still wins.
  useEffect(() => (view ? applyControlsLook(view) : undefined), [view]);
  const state = useSyncExternalStore(
    controller ? controller.subscribe : NEVER,
    () => controller?.state() ?? NO_STATE,
    () => NO_STATE,
  );
  if (!view || !controller || state.corner === "none") return null;
  const panel = createElement(
    "div",
    {
      className: ["nodeeditor-controls", props.className]
        .filter(Boolean)
        .join(" "),
      style: {
        position: "absolute",
        display: "flex",
        flexDirection: "column",
        gap: 4,
        pointerEvents: "auto",
        ...CORNER_STYLE[state.corner],
        ...props.style,
      },
    },
    ...state.buttons.map((b) =>
      createElement(
        ControlsButton,
        {
          key: b.name,
          label: b.label,
          className: b.className,
          disabled: !b.enabled,
          ...(b.reason ? { title: b.reason } : {}),
          ...(b.pressed === undefined ? {} : { pressed: b.pressed }),
          onClick: () => controller.press(b.name),
        },
        props.icons?.[b.icon] ?? icon(b.icon),
      ),
    ),
    props.children,
  );
  // In the overlay layer, so a press or a wheel turn on the panel is not the canvas's.
  return createPortal(panel, view.overlayElement);
}
