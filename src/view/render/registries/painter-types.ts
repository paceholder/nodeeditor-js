/**
 * Painter contracts. Each is registered on its own, separate from
 * geometry and from the others. Painters are pure functions of their input: they write
 * pixels only, never model state, and keep no state between calls.
 *
 * Canvas state on entry: the context transform is already set for the space named on
 * each input. Node and connection painters are saved/restored around each call by the
 * scene layer. Port glyphs are not (there are many of them): the layer sets `fillStyle`,
 * `strokeStyle` and `lineWidth` before each glyph, and a glyph painter that changes any
 * other state (transform, alpha, dash, clip) must restore it itself.
 */
import type {
  ConnectionRecord,
  GroupRecord,
  NodeRecord,
  PathGeometry,
  Point,
  PortRecord,
  Rect,
  RouteOutcome,
} from "../../../core/index.js";
import type { AssetDrawer } from "../assets/asset-types.js";
import type { DetailPolicy } from "../paint/level-of-detail.js";
import type { PaintFrame } from "../primitives/frame.js";
import type {
  ResolvedGroupStyle,
  ResolvedStyle,
  ResolvedTheme,
} from "../theme/resolve-style.js";

export interface NodePaintInput {
  readonly node: NodeRecord;
  /** Body box in node-local space (origin at the body center). */
  readonly bounds: Rect<"local">;
  readonly style: ResolvedStyle;
  readonly detail: DetailPolicy;
  /** Local units per CSS pixel when line widths are screen-space, else 1. */
  readonly unit: number;
  /** Draws app-resolved images; painters never load images themselves. */
  readonly assets: AssetDrawer;
  readonly state: {
    readonly selected: boolean;
    readonly hovered: boolean;
    /**
     * An edit of the node still awaits an external authority's answer. The built-in
     * painters ignore it; the look is the app's.
     */
    readonly unconfirmed: boolean;
    /**
     * The node is selected but the current drag cannot move it. The scene layer draws a
     * padlock inside its top-right corner after the painter; a painter may add its own look.
     */
    readonly blocked: boolean;
  };
}

/** Context transform: node-local space. */
export interface NodePainter {
  paint(ctx: CanvasRenderingContext2D, input: NodePaintInput): void;
  /**
   * The painter draws `state.hovered`, so the scene must repaint when a node it paints
   * enters or leaves hover. Omitted: hover changes do not repaint the scene (the card preset
   * sets it for its brighter hover border; other hover feedback can go on the interaction layer).
   */
  readonly repaintOnHover?: boolean;
  /**
   * The colour of its nodes at the `overview` level, where no painter is called. `"icon"`:
   * for a painter that draws only an icon, the block is outlined in the icon colour
   * (`style.iconTint`) and filled with it lightly, so it weighs about as much as a card.
   * Omitted: `nodeFill` and `nodeStroke`. A wrapper keeps the value of the painter it wraps.
   */
  readonly overviewColor?: "icon";
}

export interface PortGlyphInput {
  readonly port: PortRecord;
  readonly position: Point<"world">;
  /** Outward unit normal in world space. */
  readonly normal: Point<"world">;
  readonly style: ResolvedStyle;
  readonly detail: DetailPolicy;
  readonly unit: number;
  /** An edit of the port still awaits an external authority's answer. */
  readonly unconfirmed: boolean;
  /** The port has at least one connection: the built-in glyph is filled, else a ring. */
  readonly connected: boolean;
  /** The pointer is on the port. */
  readonly hovered: boolean;
  /**
   * The unit direction the node's own text runs in on screen (its local x axis, never reading
   * right to left): a label laid along it turns with a rotated node, as its title does.
   */
  readonly textDirection: Point<"world">;
}

/** Context transform: world space. No `save`/`restore` around the call (see above). */
export interface PortGlyphPainter {
  paint(ctx: CanvasRenderingContext2D, input: PortGlyphInput): void;
  /**
   * The glyph draws the port under the pointer itself, from `input.hovered`, so the view does
   * not scale it by 1.4: set it when a glyph draws more than its mark (a label) that should
   * not grow. Omitted: the view grows the whole glyph about its anchor.
   */
  readonly drawsHover?: boolean;
}

export interface ConnectionPaintInput {
  readonly connection: ConnectionRecord;
  readonly path: PathGeometry;
  /** How the route turned out; a painter may mark an unroutable route. */
  readonly route: RouteOutcome;
  readonly style: ResolvedStyle;
  readonly detail: DetailPolicy;
  readonly unit: number;
  readonly selected: boolean;
  /** An edit of the connection still awaits an external authority's answer. */
  readonly unconfirmed: boolean;
}

/** Context transform: world space. */
export interface ConnectionPainter {
  paint(ctx: CanvasRenderingContext2D, input: ConnectionPaintInput): void;
}

export interface GroupFramePaintInput {
  readonly group: GroupRecord;
  /** The frame: the members and the wires between them, plus the padding. */
  readonly frame: Rect<"world">;
  /** A band centred on the frame's top edge, half of it outside the frame. */
  readonly titleStrip: Rect<"world">;
  /** Where the lock icon goes: a square of constant screen size on the top edge, at the right. */
  readonly lockBox: Rect<"world">;
  /** The pin icon's box, left of the lock's. */
  readonly pinBox: Rect<"world">;
  /** The group's colors: theme defaults, then the named style its `style` key selects. */
  readonly style: ResolvedGroupStyle;
  readonly theme: ResolvedTheme;
  /** At the `overview` level a frame is drawn without its title. */
  readonly detail: DetailPolicy;
  /**
   * Whether the pin and the padlock are shown at this zoom. They hide with the ports, and
   * while they are hidden the view does not pick them, so a painter draws neither.
   */
  readonly icons: boolean;
  /** World units per theme unit: the frame's border width follows the zoom with it. */
  readonly unit: number;
  /** World units per CSS pixel: icons and the title keep their size on screen with it. */
  readonly px: number;
  readonly state: {
    readonly selected: boolean;
    readonly hovered: boolean;
    /** A dragged node will join this group when it is dropped. */
    readonly joinTarget: boolean;
    /** An edit of the group still awaits an external authority's answer. */
    readonly unconfirmed: boolean;
    /** The title is being edited in place: the editor shows it, so leave it out. */
    readonly editing: boolean;
  };
}

/**
 * Paints one group frame beneath connections and nodes. Its own registration: replacing
 * it touches no node, port or connection painter. Context transform: world space; the
 * layer saves and restores around each call.
 */
export interface GroupFramePainter {
  paint(ctx: CanvasRenderingContext2D, input: GroupFramePaintInput): void;
  /**
   * Paints the frame's title and icons above the connections and beneath the nodes, so a
   * wire that leaves the group through its top edge passes under the title. Optional: a
   * painter without it draws everything in `paint`.
   */
  paintLegend?(
    ctx: CanvasRenderingContext2D,
    input: GroupFramePaintInput,
  ): void;
}

/** Fills the whole layer; the context starts in CSS-pixel (viewport) space. */
export type BackgroundPainter = (
  ctx: CanvasRenderingContext2D,
  frame: PaintFrame,
) => void;
