/**
 * Context-menu event payload (D2): plain data by stable IDs, no DOM event, so the
 * app builds and places its own menu the same way for mouse, pen, touch and keyboard.
 */
import type {
  ConnectionId,
  GroupId,
  HitCandidate,
  NodeId,
  Point,
  PortId,
  Rejection,
  Viewport,
} from "../../../core/index.js";
import type { LayerName } from "../../platform/frame-scheduler.js";
import type { ViewRect } from "../../platform/view-rect.js";
import type { ThemeTokens } from "../../render/theme/tokens.js";
import type { DropEvent } from "../drop-target/drop-types.js";
import type { HoverEvent } from "../hover/hover-types.js";
import type { SelectionState } from "../selection/view-selection.js";
import type { GestureCancellation, Modifiers } from "../tools/tool-types.js";

/** What the menu was opened on: the topmost hit, or the canvas. */
export type ContextMenuTarget =
  | { readonly kind: "node"; readonly node: NodeId }
  | { readonly kind: "port"; readonly node: NodeId; readonly port: PortId }
  | {
      readonly kind: "connection";
      readonly connection: ConnectionId;
      readonly member?: string;
    }
  /** A group frame, opened on its title strip or border. */
  | { readonly kind: "group"; readonly group: GroupId }
  | { readonly kind: "canvas" };

export type ContextMenuInvocation = "mouse" | "pen" | "touch" | "keyboard";

export interface ContextMenuEvent {
  readonly target: ContextMenuTarget;
  /** The ordered hits under the point, topmost first; empty for keyboard. */
  readonly hits: readonly HitCandidate[];
  /** The selection after the select-on-open rule, in selection order. */
  readonly selection: {
    readonly nodes: readonly NodeId[];
    readonly connections: readonly ConnectionId[];
    readonly groups: readonly GroupId[];
  };
  readonly invocation: ContextMenuInvocation;
  readonly modifiers: Modifiers;
  /** Positions for placing a menu: page DOM, a `viewport` overlay anchor, or the world. */
  readonly client: { readonly x: number; readonly y: number };
  readonly viewport: Point<"viewport">;
  readonly world: Point<"world">;
}

/** Events the view handle raises through `view.on`. */
export interface ViewEventMap {
  readonly "context-menu": ContextMenuEvent;
  /** The hovered entity changed. */
  readonly hover: HoverEvent;
  /** The view lock changed. */
  readonly lock: { readonly locked: boolean };
  /**
   * The viewport changed: at most once per animation frame, after painting, and
   * not when it ended the frame where it started.
   */
  readonly viewport: Viewport;
  /** The selection changed, or only which entity is primary. */
  readonly selection: SelectionState;
  /**
   * What a command can do may have changed for a reason no other event reports:
   * a command was registered or removed, the clipboard buffer was filled, or the zoom
   * limits moved. A toolbar re-reads command availability on it.
   */
  readonly availability: AvailabilityEvent;
  /**
   * A connection was refused by a verdict, by the policy or at commit: during a
   * pointer gesture, or from a view command. The model is unchanged.
   */
  readonly "connection-rejected": ConnectionRejectedEvent;
  /**
   * Content that the app dragged in from outside was released over the view at an accepted
   * position. The app answers with the ordinary create command.
   */
  readonly drop: DropEvent;
  /**
   * The theme the view paints with changed: the app called `setTheme`, or the page's custom
   * properties changed. An app that keeps per-type colours in code follows a light/dark
   * switch with this.
   */
  readonly theme: ThemeTokens;
  /** A gesture ended because of a change to what it involves, or a lock. */
  readonly "gesture-cancelled": GestureCancelledEvent;
  /**
   * A painter threw while a layer was painted: the first error of that layer's paint. The
   * rest of the frame was painted. Without a listener the error is rethrown asynchronously.
   */
  readonly "paint-error": PaintErrorEvent;
  /**
   * The user asked to edit a group's title (double-click on the title strip, or F2) while
   * the built-in editor is turned off: the app opens its own editor and commits with the
   * `group.rename` command.
   */
  readonly "group-title-edit": GroupTitleEditEvent;
}

export interface GroupTitleEditEvent {
  readonly group: GroupId;
  readonly title: string;
  /** The title strip in client pixels; absent while the view cannot be measured. */
  readonly rect?: ViewRect;
}

export interface PaintErrorEvent {
  readonly layer: LayerName;
  readonly error: unknown;
}

export interface ConnectionRejectedEvent {
  readonly rejection: Rejection;
  /** `gesture`: a pointer gesture; `command`: the result of a view command. */
  readonly source: "gesture" | "command";
}

/** Why a gesture was cancelled and the involved entities that caused it. */
export type GestureCancelledEvent = GestureCancellation;

export interface AvailabilityEvent {
  readonly cause: "commands" | "clipboard" | "zoom-limits";
}
