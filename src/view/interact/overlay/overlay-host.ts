/**
 * DOM overlay slot.
 *
 * Host elements (inline editors, menus, node bodies in DOM) live in a div stacked over the
 * canvases. The slot itself ignores pointer input; an attached element takes input only
 * while it is visible, and its pointer mode says which parts of it keep a press (the input
 * layer reads it from the element's `data-nodeeditor-pointer` attribute). Each element is positioned by a transform computed from its anchor
 * and the current viewport, one pass per frame and only when elements exist.
 */
import {
  type GeometryScene,
  type NodeId,
  type Point,
  type Vec2,
  type Viewport,
  worldToViewport,
} from "../../../core/index.js";
import {
  atLeastDetail,
  type DetailLevel,
} from "../../render/paint/level-of-detail.js";
import { POINTER_MODE_ATTRIBUTE } from "../input/input-scope.js";
import { type OverlayPlacement, placeAtNode } from "./placement.js";

/**
 * Which parts of an overlay element take pointer input. `"controls"`: only controls in it
 * (form fields, buttons, links, editable text, elements marked `data-nodeeditor-control`);
 * a press, wheel or hover anywhere else acts on the canvas underneath. `"all"`: the whole
 * element, as a menu or a popover needs.
 */
export type OverlayPointerMode = "controls" | "all";

export type OverlayAnchor =
  | {
      readonly kind: "world";
      readonly point: Point<"world">;
      /** Scale the element with zoom (origin top-left). Default: constant size. */
      readonly scale?: boolean;
      /** Default `"all"`. */
      readonly pointer?: OverlayPointerMode;
      /** Shown at this level of detail and above. Default `"overview"`: at every zoom. */
      readonly minDetail?: DetailLevel;
    }
  | {
      /** A spot on the node's body bounds; hidden while the node is absent. */
      readonly kind: "node";
      readonly node: NodeId;
      readonly scale?: boolean;
      /** Where the element sits relative to the body bounds. Default `"top-left"`. */
      readonly placement?: OverlayPlacement;
      /**
       * Gap in CSS pixels between the body and the element for the edge placements
       * ("top", "bottom", "left", "right"). Constant at any zoom; default 0.
       */
      readonly offset?: number;
      /** Default `"controls"`: presses that miss a control reach the node. */
      readonly pointer?: OverlayPointerMode;
      /**
       * Shown at this level of detail and above. Default `"full"`: zoomed out, content on a
       * node goes away with the painters' text. `"overview"` shows it at every zoom.
       */
      readonly minDetail?: DetailLevel;
    }
  | {
      /** A fixed point of the view (a context menu): it stays put while the view pans and zooms. */
      readonly kind: "viewport";
      readonly point: Point<"viewport">;
      /** Default `"all"`. */
      readonly pointer?: OverlayPointerMode;
      /** Shown at this level of detail and above. Default `"overview"`: at every zoom. */
      readonly minDetail?: DetailLevel;
    };

export interface OverlayHandle {
  setAnchor(anchor: OverlayAnchor): void;
  /** A hidden element is `display: none`, so it cannot block input. */
  setVisible(visible: boolean): void;
  /** Remove the element from the overlay. Safe to call twice. */
  dispose(): void;
}

export interface OverlayHost {
  attach(element: HTMLElement, anchor: OverlayAnchor): OverlayHandle;
  /** Reposition every attached element for the current viewport and scene. */
  layout(): void;
  readonly count: number;
  /**
   * The nodes that carry a visible element anchored to them: HTML content that an image
   * export cannot draw. Each node once, in no particular order.
   */
  nodesWithContent(): readonly NodeId[];
  dispose(): void;
}

export interface OverlayDeps {
  readonly layer: HTMLElement;
  readonly viewport: () => Viewport;
  readonly scene: () => GeometryScene | undefined;
  /** The level of detail the painters draw at now. */
  readonly detail: () => DetailLevel;
  /** Where a node is drawn now, relative to the scene: the drag offset of a previewed move. */
  readonly nodeOffset?: (node: NodeId) => Vec2 | undefined;
}

interface Slot {
  readonly element: HTMLElement;
  readonly display: string;
  anchor: OverlayAnchor;
  visible: boolean;
}

export function createOverlayHost(deps: OverlayDeps): OverlayHost {
  const slots = new Set<Slot>();

  /** Viewport point of the anchor plus the shift (CSS) back by a share of the element. */
  function resolve(
    anchor: OverlayAnchor,
    v: Viewport,
  ): { at: Point<"viewport">; shift: string } | undefined {
    if (anchor.kind === "viewport") return { at: anchor.point, shift: "" };
    if (anchor.kind === "world") {
      return { at: worldToViewport(v, anchor.point), shift: "" };
    }
    const still = deps.scene()?.node(anchor.node)?.bodyBounds;
    if (!still) return undefined;
    const by = deps.nodeOffset?.(anchor.node);
    const body = by
      ? { ...still, x: still.x + by.x, y: still.y + by.y }
      : still;
    const placed = placeAtNode(body, v, anchor.placement, anchor.offset);
    const moved = placed.shiftX !== 0 || placed.shiftY !== 0;
    return {
      at: placed.at,
      shift: moved
        ? ` translate(${placed.shiftX * 100}%, ${placed.shiftY * 100}%)`
        : "",
    };
  }

  function place(slot: Slot): void {
    const { style } = slot.element;
    const { anchor } = slot;
    const v = deps.viewport();
    const spot =
      slot.visible && atLeastDetail(deps.detail(), minDetailOf(anchor))
        ? resolve(anchor, v)
        : undefined;
    if (!spot) {
      style.display = "none";
      return;
    }
    style.display = slot.display;
    // The shift comes last so its percentages refer to the element's scaled size.
    style.transform =
      anchor.kind !== "viewport" && anchor.scale
        ? `translate(${spot.at.x}px, ${spot.at.y}px) scale(${v.zoom})${spot.shift}`
        : `translate(${spot.at.x}px, ${spot.at.y}px)${spot.shift}`;
  }

  const host: OverlayHost = {
    attach(element, anchor) {
      const slot: Slot = {
        element,
        display: element.style.display,
        anchor,
        visible: true,
      };
      slots.add(slot);
      element.style.position = "absolute";
      element.style.left = "0";
      element.style.top = "0";
      element.style.transformOrigin = "0 0";
      element.style.pointerEvents = "auto";
      element.setAttribute(POINTER_MODE_ATTRIBUTE, pointerModeOf(anchor));
      deps.layer.append(element);
      place(slot);
      return {
        setAnchor(next) {
          slot.anchor = next;
          element.setAttribute(POINTER_MODE_ATTRIBUTE, pointerModeOf(next));
          place(slot);
        },
        setVisible(visible) {
          slot.visible = visible;
          place(slot);
        },
        dispose() {
          if (!slots.delete(slot)) return;
          element.remove();
        },
      };
    },
    layout() {
      for (const slot of slots) place(slot);
    },
    get count() {
      return slots.size;
    },
    nodesWithContent() {
      const nodes = new Set<NodeId>();
      for (const { anchor, visible } of slots) {
        if (visible && anchor.kind === "node") nodes.add(anchor.node);
      }
      return [...nodes];
    },
    dispose() {
      for (const slot of slots) slot.element.remove();
      slots.clear();
    },
  };
  return host;
}

/** Content on a node is part of the node; menus and popovers keep every press. */
export function pointerModeOf(anchor: OverlayAnchor): OverlayPointerMode {
  return anchor.pointer ?? (anchor.kind === "node" ? "controls" : "all");
}

/** Content on a node shows at full detail by default; other anchors at every zoom. */
export function minDetailOf(anchor: OverlayAnchor): DetailLevel {
  return anchor.minDetail ?? (anchor.kind === "node" ? "full" : "overview");
}
