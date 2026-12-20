/**
 * Interaction options: how a view behaves under the pointer, in one object with one set of
 * defaults. What a view looks like is its theme, and what is allowed is the model's policy.
 * Every distance here is in CSS pixels of viewport space and does not change with zoom or
 * device pixel ratio.
 */
import { deepFreeze } from "../../platform/deep-freeze.js";
import {
  DEFAULT_PORT_SNAPPING,
  type PortSnappingOptions,
  type SnapMode,
} from "../snapping/snap-mode.js";
import { type AutoPanOptions, DEFAULT_AUTO_PAN } from "./auto-pan.js";
import {
  DEFAULT_HOLD_TO_CONNECT,
  type HoldToConnectOptions,
} from "./hold-to-connect.js";

/** How group frames respond to the pointer. */
export interface GroupOptions {
  /**
   * Dropping a dragged free node on a group adds it, and dropping a member clear of the
   * other members removes it. Off: a drag never changes membership.
   */
  readonly dragMembership: boolean;
  /**
   * Double-click on a title and F2 open the built-in text editor. Off: the view raises
   * the `group-title-edit` event instead, for an app editor.
   */
  readonly titleEditor: boolean;
}

export const DEFAULT_GROUP_OPTIONS: GroupOptions = deepFreeze({
  dragMembership: true,
  titleEditor: true,
});

/** Endpoint reconnection: dragging a connection near an end moves that end to another port. */
export interface ReconnectOptions {
  /** What releasing on empty space does: keep the connection, or delete it. */
  readonly onEmptyDrop: "cancel" | "delete";
}

export const DEFAULT_RECONNECT_OPTIONS: ReconnectOptions = deepFreeze({
  onEmptyDrop: "cancel",
});

export interface InteractionOptions {
  /** Movement before a press becomes a drag. */
  readonly dragThresholdPx: { readonly mouse: number; readonly touch: number };
  /** Connection pick tolerance. */
  readonly pickTolerancePx: number;
  /**
   * Which snapping the pointer gestures use, one at a time. `grid` snaps node moves, resizes and
   * the placement of a dragged-in item to `gridStep`; `alignment` levels a moved node's ports
   * with other nodes' ports; `free` follows the pointer.
   */
  readonly snapMode: SnapMode;
  /**
   * How far from the moved node, as a multiple of its larger side, `alignment` looks for ports
   * to level with. Meant to be between 1 and 2.
   */
  readonly alignmentReach: number;
  /**
   * Port snapping: a moved port is pulled onto a port of another node that comes within the
   * radius, whatever `snapMode` is. Off by default; an object turns it on, and a partial one
   * keeps the defaults of the fields it omits.
   */
  readonly portSnapping: PortSnappingOptions | false;
  /**
   * Hold to connect: ports that port snapping has put together are joined once they have been
   * held for `holdMs` and the connection policy accepts all of them. The release connects
   * them, also when the node has been pulled away since. Does nothing without `portSnapping`.
   * Off by default; an empty object turns it on with the defaults.
   */
  readonly holdToConnect: HoldToConnectOptions | false;
  /**
   * Grid step in world units; `undefined` means no grid. It is also the step of keyboard
   * nudging, whatever the snapping mode.
   */
  readonly gridStep: number | undefined;
  /**
   * Primary-button drag on empty canvas: `pan` scrolls the view and the marquee needs
   * Shift or the primary modifier; `marquee` selects and panning needs Space or the
   * middle button. A rectangle starts a new selection unless the primary modifier is held.
   */
  readonly emptyDrag: "pan" | "marquee";
  /** `direction`: left-to-right contains, right-to-left intersects (D5). */
  readonly marquee: "direction" | "contain" | "intersect";
  /**
   * What a plain wheel does. `zoom` zooms at the cursor. `scroll-page-unless-modifier`
   * leaves it to the page and zooms only with the primary modifier. `pan` pans the view by
   * both deltas (two-finger trackpad scrolling) and zooms with the primary modifier. A
   * pinch (Control-wheel) zooms in every mode.
   */
  readonly wheel: "zoom" | "scroll-page-unless-modifier" | "pan";
  /** Wheel zoom exponent: `factor = exp(-deltaY * wheelSensitivity)`. */
  readonly wheelSensitivity: number;
  /**
   * Pinch (Control-wheel) zoom exponent per CSS pixel of delta, applied to a delta clamped
   * to ±10 per event. Pinch deltas are small, so it is larger than `wheelSensitivity`.
   */
  readonly pinchSensitivity: number;
  /**
   * Pan the view while a node, connection, marquee or resize drag is near an edge;
   * `false` turns it off.
   */
  readonly autoPan: AutoPanOptions | false;
  /**
   * How long a still touch is held before it raises the context-menu event, in ms;
   * `false` turns long-press off. Armed only while a listener exists.
   */
  readonly longPressMs: number | false;
  /**
   * Largest gap between two presses on a route handle that count as a double-click, in
   * ms. The second press must also stay within the drag threshold.
   */
  readonly doubleClickMs: number;
  /**
   * Group frame interaction; `false` leaves frames painted but not interactive (no
   * selection, drag, lock click or title editing by pointer).
   */
  readonly groups: GroupOptions | false;
  /**
   * Endpoint reconnection: dragging a connection near one of its ends (away from the port)
   * pulls that end off, to be dropped on another port; hovering shows what comes loose. Off by
   * default, since it gives a drag on a connection a meaning; an empty object turns it on
   * with the defaults.
   */
  readonly reconnect: ReconnectOptions | false;
}

export const DEFAULT_INTERACTION_OPTIONS: InteractionOptions = deepFreeze({
  dragThresholdPx: { mouse: 3, touch: 6 },
  pickTolerancePx: 4,
  snapMode: "grid",
  alignmentReach: 1,
  portSnapping: false,
  holdToConnect: false,
  gridStep: undefined,
  emptyDrag: "pan",
  marquee: "direction",
  wheel: "zoom",
  wheelSensitivity: 0.0015,
  pinchSensitivity: 0.01,
  autoPan: DEFAULT_AUTO_PAN,
  longPressMs: 500,
  doubleClickMs: 500,
  groups: DEFAULT_GROUP_OPTIONS,
  reconnect: false,
});

/** `InteractionOptions` as app code gives them: nested options may be partial. */
export type InteractionOptionsInput = Partial<
  Omit<
    InteractionOptions,
    "groups" | "reconnect" | "portSnapping" | "holdToConnect"
  >
> & {
  readonly groups?: Partial<GroupOptions> | false;
  readonly reconnect?: Partial<ReconnectOptions> | false;
  readonly portSnapping?: Partial<PortSnappingOptions> | false;
  readonly holdToConnect?: Partial<HoldToConnectOptions> | false;
};

/**
 * Fill in the defaults. Throws a `RangeError` for a `portSnapping.minAngle` that is not a
 * finite number from 0 to 180 and a `holdToConnect.holdMs` that is not a finite number of 0
 * or more (programmer misuse, like unusable zoom limits).
 */
export function resolveInteractionOptions(
  over: InteractionOptionsInput = {},
): InteractionOptions {
  const { groups, reconnect, portSnapping, holdToConnect, ...rest } = over;
  const minAngle = portSnapping ? portSnapping.minAngle : undefined;
  if (
    minAngle !== undefined &&
    !(Number.isFinite(minAngle) && minAngle >= 0 && minAngle <= 180)
  ) {
    throw new RangeError(
      `Invalid portSnapping.minAngle: ${minAngle} (a number from 0 to 180)`,
    );
  }
  const holdMs = holdToConnect ? holdToConnect.holdMs : undefined;
  if (holdMs !== undefined && !(Number.isFinite(holdMs) && holdMs >= 0)) {
    throw new RangeError(
      `Invalid holdToConnect.holdMs: ${holdMs} (a number of 0 or more)`,
    );
  }
  return {
    ...DEFAULT_INTERACTION_OPTIONS,
    ...rest,
    groups: groups === false ? false : { ...DEFAULT_GROUP_OPTIONS, ...groups },
    reconnect:
      reconnect === undefined || reconnect === false
        ? false
        : { ...DEFAULT_RECONNECT_OPTIONS, ...reconnect },
    portSnapping:
      portSnapping === undefined || portSnapping === false
        ? false
        : { ...DEFAULT_PORT_SNAPPING, ...portSnapping },
    holdToConnect:
      holdToConnect === undefined || holdToConnect === false
        ? false
        : { ...DEFAULT_HOLD_TO_CONNECT, ...holdToConnect },
  };
}

export function dragThreshold(
  options: InteractionOptions,
  pointerType: "mouse" | "touch" | "pen" | undefined,
): number {
  return pointerType === "touch" || pointerType === "pen"
    ? options.dragThresholdPx.touch
    : options.dragThresholdPx.mouse;
}

/** Viewport-space distance between two points. */
export function distancePx(
  a: { readonly x: number; readonly y: number },
  b: { readonly x: number; readonly y: number },
): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
