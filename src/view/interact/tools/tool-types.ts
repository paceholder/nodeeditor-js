/**
 * Tool contract (D2). A tool is a pure transition function over a
 * discriminated-union state; it returns the next state plus effects that a runner
 * executes. Nothing in `tools/` touches DOM types, so tools run in Node tests.
 *
 * Unstable: the contract is public, from `view/advanced`, and may change before 1.0.
 */

import type {
  Availability,
  CapabilityAction,
  ChoiceAlternative,
  Command,
  ConnectionId,
  Endpoint,
  GeometryScene,
  GraphReader,
  GroupId,
  HitCandidate,
  NodeId,
  PlanResult,
  Point,
  Rejection,
  ResolvedSizeLimits,
  Viewport,
} from "../../../core/index.js";
import { deepFreeze } from "../../platform/deep-freeze.js";
import type {
  ConnectionEvaluation,
  ToolPreview,
} from "../../render/paint/previews/preview-types.js";
import type {
  RouteEditContext,
  RouteEditorRegistry,
} from "../../render/registries/route-editor-registry.js";
import type {
  ReadonlySelection,
  SelectionChange,
} from "../selection/selection-model.js";
import type { InteractionOptions } from "./interaction-options.js";

export type {
  CandidateState,
  ConnectCandidate,
  ConnectionEvaluation,
  NearbyPort,
  ToolPreview,
} from "../../render/paint/previews/preview-types.js";

export interface Modifiers {
  readonly shift: boolean;
  readonly alt: boolean;
  /** The platform primary modifier: Ctrl, or Cmd on macOS (resolved by the adapter). */
  readonly mod: boolean;
}

export const NO_MODIFIERS: Modifiers = deepFreeze({
  shift: false,
  alt: false,
  mod: false,
});

export type PointerType = "mouse" | "touch" | "pen";

interface PointerFields {
  readonly pointerId: number;
  /** The button that changed (0 primary, 1 middle, 2 secondary); 0 for plain moves. */
  readonly button: 0 | 1 | 2;
  /**
   * The buttons held, as a bit mask the way DOM pointer events report it: 1 primary,
   * 2 secondary, 4 middle. The DOM adapter always fills it; omitted means unknown, and
   * the router then cannot notice a release the browser never delivered.
   */
  readonly buttons?: number;
  readonly viewport: Point<"viewport">;
  readonly world: Point<"world">;
  readonly modifiers: Modifiers;
  /** Milliseconds; monotonic. */
  readonly time: number;
  readonly pointerType?: PointerType;
}

export type PointerDownInput = PointerFields & {
  readonly type: "pointer-down";
};
export type PointerMoveInput = PointerFields & {
  readonly type: "pointer-move";
};
export type PointerUpInput = PointerFields & { readonly type: "pointer-up" };
export type PointerInput = PointerDownInput | PointerMoveInput | PointerUpInput;

export type CancelReason =
  | "pointercancel"
  | "lost-capture"
  | "escape"
  | "blur"
  | "hidden"
  | "dispose"
  /** The whole document was replaced (a `reset` event). */
  | "reset"
  /** A context menu opened for a press that had not started dragging. */
  | "context-menu"
  /** An entity the gesture involves was removed from the model. */
  | "entity-removed"
  /** An external change touched an entity the gesture involves. */
  | "external-change"
  /** A local edit, undo or redo the gesture did not make touched an entity it involves. */
  | "entity-changed"
  /** The view was locked. */
  | "locked"
  /** A press started a new gesture while one waited for a validator verdict. */
  | "new-press"
  /**
   * A move arrived without the button that started the gesture: the browser never
   * delivered its release (a native menu took the mouse-up, for example).
   */
  | "button-released"
  /** A second touch went down: the two touches pinch-zoom instead. */
  | "pinch";

/** The reasons a gesture ends without the user asking. */
export type GestureCancelReason = Extract<
  CancelReason,
  "entity-removed" | "external-change" | "entity-changed" | "locked" | "reset"
>;

/** Why a gesture ended on its own and which entities caused it. */
export interface GestureCancellation {
  readonly reason: GestureCancelReason;
  /** The involved entities that were removed or changed; empty for a reset or a lock. */
  readonly ids: readonly string[];
}

export type ToolInput =
  | PointerInput
  | {
      readonly type: "wheel";
      readonly viewport: Point<"viewport">;
      /** Horizontal delta, normalized to CSS pixels; omitted: 0. */
      readonly deltaX?: number;
      /** Normalized to CSS pixels by the adapter. */
      readonly deltaY: number;
      /**
       * The Control key was held. Browsers report a trackpad pinch this way, on macOS even
       * with no key held, so it always means zoom. Omitted: false.
       */
      readonly pinch?: boolean;
      readonly modifiers: Modifiers;
    }
  | {
      readonly type: "key-down" | "key-up";
      readonly key: string;
      readonly modifiers: Modifiers;
      /** The event's time in ms, on the clock of the pointer inputs. */
      readonly time: number;
    }
  | { readonly type: "cancel"; readonly reason: CancelReason }
  /**
   * A validator verdict settled, or one a tool may have read went away: evaluations
   * are dropped and a gesture that shows or waits on a pending target re-reads it.
   */
  | { readonly type: "verdict" }
  /** A frame passed while the gesture waits for time (`needsTicks`); `time` as on pointers. */
  | { readonly type: "tick"; readonly time: number };

export type ViewportOp =
  | { readonly kind: "panBy"; readonly dx: number; readonly dy: number }
  | {
      readonly kind: "zoomAt";
      readonly anchor: Point<"viewport">;
      readonly factor: number;
    }
  | { readonly kind: "set"; readonly viewport: Viewport };

export type CursorKind =
  | "default"
  | "grab"
  | "grabbing"
  | "move"
  | "crosshair"
  /** Over or dragging a route handle. */
  | "ew-resize"
  | "ns-resize"
  /** Over or dragging the resize handle (always the screen bottom-right corner). */
  | "nwse-resize";

export type ToolEffect =
  | { readonly type: "capture" | "release"; readonly pointerId: number }
  | { readonly type: "preview"; readonly preview: ToolPreview | null }
  /** Exactly one per gesture. */
  | { readonly type: "commit"; readonly command: Command }
  | { readonly type: "select"; readonly change: SelectionChange }
  | { readonly type: "viewport"; readonly op: ViewportOp }
  | { readonly type: "cursor"; readonly cursor: CursorKind }
  /** Ask the app's chooser to pick a policy alternative; the preview stays. */
  | { readonly type: "choose"; readonly request: ChoiceRelease }
  /**
   * Start the connection validator for this pair if it has no verdict yet; evaluating never
   * does. Safe to repeat: a request in flight is joined.
   */
  | {
      readonly type: "request-verdict";
      readonly source: Endpoint;
      readonly target: Endpoint;
      /** The command whose plan awaits the verdict; omitted: connecting `source` to `target`. */
      readonly command?: Command;
    }
  /**
   * The same for every pair a gesture shows at once; it replaces the pairs asked about before.
   */
  | {
      readonly type: "request-verdicts";
      readonly pairs: readonly {
        readonly source: Endpoint;
        readonly target: Endpoint;
      }[];
    }
  /** The gesture now waits for this pair's verdict, and asks for it if none is on its way. */
  | {
      readonly type: "validate-wait";
      readonly source: Endpoint;
      readonly target: Endpoint;
      readonly command?: Command;
    }
  /** A connection was refused during the gesture; the app may show the reason. */
  | { readonly type: "reject"; readonly rejection: Rejection }
  /** Open the title editor of a group (a double-click on its title strip). */
  | { readonly type: "edit-group-title"; readonly group: GroupId };

/** What a release on a choice target hands to the choice controller. */
export interface ChoiceRelease {
  readonly source: Endpoint;
  readonly target: Endpoint;
  readonly alternatives: readonly ChoiceAlternative[];
  readonly at: Point<"world">;
}

/** Read-only facade tools query; they never mutate through it. */
export interface ToolContext {
  /**
   * Hit candidates at a world point, best first; tolerances are CSS pixels. `tolerancePx`
   * replaces the option `pickTolerancePx` for a tool that reaches farther.
   */
  pick(world: Point<"world">, tolerancePx?: number): HitCandidate[];
  readonly reader: GraphReader;
  readonly scene: Pick<
    GeometryScene,
    | "queryRect"
    | "node"
    | "connection"
    | "group"
    | "groups"
    | "groupMetrics"
    | "portCovered"
  >;
  readonly selection: ReadonlySelection;
  readonly viewport: Viewport;
  readonly zoom: number;
  /** Zoom range the view allows; wheel zoom stays inside it. */
  readonly zoomRange: { readonly min: number; readonly max: number };
  /** Ports are drawn at this zoom (not below the theme's `lodHidePortsBelow`). */
  readonly portsVisible: boolean;
  /** The theme's `portRadius` in CSS pixels. */
  readonly portRadiusPx: number;
  can(action: CapabilityAction, id: NodeId): Availability;
  /** What a command would do now; nothing is committed. */
  plan(command: Command): PlanResult;
  /** Size limits a resize of the node must respect; defaults when unknown. */
  sizeLimits(id: NodeId): ResolvedSizeLimits;
  /**
   * The connection policy's verdict for joining `first` to `second`, mapped to a presentation state.
   * Cached per candidate pair until the model revision changes.
   */
  evaluateConnection(first: Endpoint, second: Endpoint): ConnectionEvaluation;
  /**
   * The same for moving one `end` of `connection` onto `target`: the policy sees the
   * connection as replaced, so it does not count against occupancy or duplicates.
   * Cached per (connection, end, target) until the model revision changes.
   */
  evaluateReconnect(
    connection: ConnectionId,
    end: "first" | "second",
    target: Endpoint,
  ): ConnectionEvaluation;
  /**
   * Whether the connection can be detached from its ports, which the capability model and
   * a locked view may forbid; a refusal carries its reason. An endpoint grip needs it.
   */
  canDetach(connection: ConnectionId): Availability;
  readonly options: InteractionOptions;
  /** An app connection chooser is installed. */
  readonly chooserInstalled: boolean;
  /**
   * A connection validator can answer pending connections. Without one a pending
   * target is never waited for, since no verdict would ever arrive.
   */
  readonly verdictsInstalled: boolean;
  /** Route editor per connection kind. */
  readonly routeEditors: Pick<RouteEditorRegistry, "get">;
  /** Re-route a connection entry through other constraints; none: undefined. */
  reroute: RouteEditContext["reroute"];
}

export interface PressInfo {
  readonly input: PointerInput;
  /** Candidates under the press, best first. */
  readonly hits: readonly HitCandidate[];
  readonly spaceHeld: boolean;
}

export interface Transition<S> {
  readonly state: S;
  readonly effects: readonly ToolEffect[];
}

export interface Tool<S> {
  readonly id: string;
  readonly idle: S;
  /** The router consults this on pointer-down, in precedence order. */
  accepts(press: PressInfo, ctx: ToolContext): boolean;
  transition(state: S, input: ToolInput, ctx: ToolContext): Transition<S>;
  isIdle(state: S): boolean;
  /**
   * Whether this state drags something the view should auto-pan for near an edge.
   * Omitted: never. Pan tools never do.
   */
  autoPans?(state: S): boolean;
  /**
   * True while the gesture waits for time to pass: it then gets one `tick` per frame. Omitted:
   * never.
   */
  needsTicks?(state: S): boolean;
  /**
   * The IDs of the nodes, ports and connections a gesture in this state reads or will
   * write. The router cancels the gesture when one of them is removed, or changed
   * by an external change. Omitted: the gesture involves nothing (pan, marquee).
   */
  involved?(state: S): readonly string[];
  /**
   * True while the gesture waits for an answer with no pointer down. A press
   * then cancels it first and starts normally, and no pointer counts as active.
   */
  awaiting?(state: S): boolean;
}
