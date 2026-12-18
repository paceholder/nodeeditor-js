/**
 * The controls panel's behaviour, written once: which buttons there are, their names, whether
 * each can be pressed and why not, whether the lock is on, and what a press does. A rendering
 * (the plain DOM panel, a React component, an app's own) draws `state()` and calls `press`;
 * none of them decides behaviour. Zoom and fit run the view's commands, eased, so a button is
 * unavailable exactly when its command is and they work while the view is locked.
 *
 * The controller holds no listener until something subscribes, so one can be made freely
 * (in a React render, for example) and needs no disposal until it is subscribed to.
 */
import type { Availability } from "../../../core/index.js";
import { deepFreeze } from "../../platform/deep-freeze.js";
import { COMMAND_IDS } from "../commands/builtin-commands.js";

export type ControlsCorner =
  | "bottom-left"
  | "bottom-right"
  | "top-left"
  | "top-right";

/** The four built-in buttons. */
export type ControlsButtonName = "zoomIn" | "zoomOut" | "fit" | "lock";

/** The icons of the buttons; the lock button shows `locked` or `unlocked` by state. */
export type ControlsIcon = "zoomIn" | "zoomOut" | "fit" | "locked" | "unlocked";

/** Zoom factor of one press of a zoom button. */
export const DEFAULT_CONTROLS_ZOOM_STEP = 1.4;

export const DEFAULT_CONTROLS_LABELS: Readonly<
  Record<ControlsButtonName, string>
> = deepFreeze({
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  fit: "Fit to content",
  lock: "Lock editing",
});

/** SVG path data of each icon on a 16 by 16 grid, drawn with a 1.5 stroke and round ends. */
export const CONTROLS_ICON_PATHS: Readonly<
  Record<ControlsIcon, readonly string[]>
> = deepFreeze({
  zoomIn: ["M8 3v10M3 8h10"],
  zoomOut: ["M3 8h10"],
  fit: ["M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3"],
  locked: ["M4 7.5h8v6H4z", "M5.5 7.5V5.5a2.5 2.5 0 0 1 5 0v2"],
  unlocked: ["M4 7.5h8v6H4z", "M5.5 7.5V5.5a2.5 2.5 0 0 1 4.9-.7"],
});

export interface ControlsOptions {
  /** Corner of the view, or `"none"` for no panel. Default `"bottom-left"`. */
  readonly corner?: ControlsCorner | "none";
  /** Set a button to `false` to leave it out. All four show by default. */
  readonly buttons?: Partial<Readonly<Record<ControlsButtonName, boolean>>>;
  /** Zoom factor of one press of the zoom buttons. Default 1.4. */
  readonly zoomStep?: number;
  /** Accessible names and tooltips, for localization. */
  readonly labels?: Partial<Readonly<Record<ControlsButtonName, string>>>;
}

export interface ControlsButtonState {
  readonly name: ControlsButtonName;
  readonly icon: ControlsIcon;
  /** Accessible name; also the tooltip while the button can be pressed. */
  readonly label: string;
  /** Stable class name, `nodeeditor-controls__zoom-in` and so on. */
  readonly className: string;
  readonly enabled: boolean;
  /** Why the button cannot be pressed; for a tooltip. Undefined while it can. */
  readonly reason: string | undefined;
  /** Set for the lock toggle only: whether the view is locked. */
  readonly pressed: boolean | undefined;
}

export interface ControlsState {
  readonly corner: ControlsCorner | "none";
  readonly buttons: readonly ControlsButtonState[];
}

/** What the controller needs of a view: a `ViewHandle` fits. */
export interface ControlsTarget {
  readonly commands: {
    run(id: string, args?: unknown): unknown;
    availability(id: string, args?: unknown): Availability;
  };
  readonly locked: boolean;
  setLocked(locked: boolean): void;
  on(
    event: "viewport" | "lock" | "availability",
    listener: () => void,
  ): () => void;
}

export interface ControlsController {
  /** The current state; the same object while nothing it shows has changed. */
  state(): ControlsState;
  /** Called after every change of the state; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Press a button, as a click would. A button that is left out or unavailable does nothing. */
  press(name: ControlsButtonName): void;
  /** Change options at run time; omitted fields keep their value. */
  setOptions(patch: ControlsOptions): void;
  /**
   * Replace all options without telling subscribers. For a renderer that applies its
   * props while it renders: it draws the new state itself, so there is no one to tell.
   */
  configure(next: ControlsOptions): void;
}

const ORDER: readonly ControlsButtonName[] = [
  "zoomIn",
  "zoomOut",
  "fit",
  "lock",
];
const CLASS: Readonly<Record<ControlsButtonName, string>> = {
  zoomIn: "zoom-in",
  zoomOut: "zoom-out",
  fit: "fit",
  lock: "lock",
};

export function createControlsController(
  view: ControlsTarget,
  initial: ControlsOptions = {},
): ControlsController {
  let options: ControlsOptions = initial;
  const listeners = new Set<() => void>();
  let detach: (() => void) | undefined;
  let last: { key: string; state: ControlsState } | undefined;

  const step = (): number => options.zoomStep ?? DEFAULT_CONTROLS_ZOOM_STEP;
  const zoomArgs = (): { factor: number; smooth: true } => ({
    factor: step(),
    smooth: true,
  });
  const argsOf = (name: ControlsButtonName): unknown =>
    name === "zoomIn" || name === "zoomOut"
      ? zoomArgs()
      : name === "fit"
        ? { smooth: true }
        : undefined;
  const commandOf = (name: ControlsButtonName): string | undefined =>
    name === "zoomIn"
      ? COMMAND_IDS.zoomIn
      : name === "zoomOut"
        ? COMMAND_IDS.zoomOut
        : name === "fit"
          ? COMMAND_IDS.fitAll
          : undefined;

  function buttonState(name: ControlsButtonName): ControlsButtonState {
    const label = options.labels?.[name] ?? DEFAULT_CONTROLS_LABELS[name];
    const className = `nodeeditor-controls__${CLASS[name]}`;
    if (name === "lock") {
      const locked = view.locked;
      return {
        name,
        icon: locked ? "locked" : "unlocked",
        label,
        className,
        enabled: true,
        reason: undefined,
        pressed: locked,
      };
    }
    const command = commandOf(name) as string;
    const answer = view.commands.availability(command, argsOf(name));
    return {
      name,
      icon: name,
      label,
      className,
      enabled: answer.available,
      reason: answer.available ? undefined : answer.rejection.message,
      pressed: undefined,
    };
  }

  function compute(): ControlsState {
    const buttons = ORDER.filter((n) => options.buttons?.[n] !== false).map(
      buttonState,
    );
    return { corner: options.corner ?? "bottom-left", buttons };
  }

  function state(): ControlsState {
    const next = compute();
    const key = JSON.stringify(next);
    if (last?.key !== key) last = { key, state: next };
    return last.state;
  }

  const notify = (): void => {
    const before = last?.state;
    if (state() === before) return;
    for (const listener of [...listeners]) listener();
  };

  return {
    state,
    subscribe(listener) {
      if (listeners.size === 0) {
        const offs = (["viewport", "lock", "availability"] as const).map((e) =>
          view.on(e, notify),
        );
        detach = () => {
          for (const off of offs) off();
        };
        // Read now, so the first change after subscribing is seen as a change.
        state();
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          detach?.();
          detach = undefined;
        }
      };
    },
    press(name) {
      const button = state().buttons.find((b) => b.name === name);
      if (!button?.enabled) return;
      if (name === "lock") {
        view.setLocked(!view.locked);
        return;
      }
      view.commands.run(commandOf(name) as string, argsOf(name));
    },
    configure(next) {
      options = next;
    },
    setOptions(patch) {
      options = {
        ...options,
        ...patch,
        // Maps merge by key so one change does not drop the others.
        buttons: { ...options.buttons, ...patch.buttons },
        labels: { ...options.labels, ...patch.labels },
      };
      notify();
    },
  };
}
