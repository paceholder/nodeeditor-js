/**
 * Decorations: looks an app chooses for nodes and connections, decided by a decoration policy
 * from an entity and its first neighbours, and drawn by decoration painters registered by key.
 * They are not stored in the model. Selection, the padlock, the fault mark, the reconnect cue
 * and hover are library mechanics, drawn whatever the policy returns.
 */
import type {
  ConnectionDirection,
  ConnectionRecord,
  NodeRecord,
  PathGeometry,
  Payload,
  Point,
  PortId,
  PortRecord,
  Shape,
} from "../../../core/index.js";
import type { ResolvedStyle, ResolvedTheme } from "../theme/resolve-style.js";

/** A corner or the middle of an edge, a few pixels inside the body. */
export type NodePoint =
  | "top-left"
  | "top"
  | "top-right"
  | "right"
  | "bottom-right"
  | "bottom"
  | "bottom-left"
  | "left";

/** Where a node decoration attaches: a point inside the body, the outline, or a port. */
export type NodeAnchor = NodePoint | "outline" | { readonly port: PortId };

/**
 * Where a connection decoration attaches: the end at a port, a point a fraction of the way
 * along the path (0 at the first end), or the whole path.
 */
export type ConnectionAnchor =
  | { readonly end: PortId }
  | { readonly along: number }
  | "path";

export interface Decoration<A> {
  /** The decoration painter that draws it. */
  readonly key: string;
  readonly anchor: A;
  /** Anything the painter reads, such as a colour or a count. */
  readonly data?: Payload;
}

export type NodeDecoration = Decoration<NodeAnchor>;
export type ConnectionDecoration = Decoration<ConnectionAnchor>;

/** A node and its first neighbours: its ports and the connections on them. */
export interface NodeDecorationInput {
  readonly node: NodeRecord;
  readonly ports: readonly PortRecord[];
  readonly connections: readonly ConnectionRecord[];
}

/** A connection and its first neighbours, in the order of its ends, and its direction. */
export interface ConnectionDecorationInput {
  readonly connection: Pick<ConnectionRecord, "kind" | "ends">;
  readonly ports: readonly [PortRecord, PortRecord];
  readonly nodes: readonly [NodeRecord, NodeRecord];
  /** From the model's connection direction policy; undefined for none. */
  readonly direction: ConnectionDirection | undefined;
}

/**
 * Decides an entity's decorations. Pure: the answer depends on its input only, or on app
 * state the app announces with `invalidateDecorations`. It is never given the zoom.
 */
export interface DecorationPolicy {
  node?(input: NodeDecorationInput): readonly NodeDecoration[];
  connection?(
    input: ConnectionDecorationInput,
  ): readonly ConnectionDecoration[];
}

/**
 * Which built-in element a decoration behaves like at low zoom, so it is shown exactly when
 * that element is: node icons (not at overview), port circles (above the port-hiding zoom),
 * titles, secondary text (port labels). `always`: at every level, for status.
 */
export type DecorationDetail =
  | "icon"
  | "port"
  | "title"
  | "secondary-text"
  | "always";

/** Sizes for one frame. */
export interface DecorationScale {
  /** Drawing units per CSS pixel (1 / zoom). */
  readonly px: number;
  /** The unit line widths use (1 / zoom with screen-space lines, else 1). */
  readonly unit: number;
  readonly theme: ResolvedTheme;
}

/** Where to draw, in the drawing space of the entity (node-local or world). */
export type DecorationPlace =
  /**
   * A slot in a stack at a point: `start` is where the slot begins, `center` its middle, and
   * `direction` the unit vector the stack grows in (inward from a node corner along the edge;
   * inward along the wire from an end, so a marker's tip sits at `start`).
   */
  | {
      readonly kind: "point";
      readonly start: Point<"local"> | Point<"world">;
      readonly center: Point<"local"> | Point<"world">;
      readonly direction: Point<"local"> | Point<"world">;
    }
  /**
   * The node's outline, in node-local space: the body with the node's rounded corners when
   * its hit shape is the body's rectangle, else the hit shape as declared.
   */
  | { readonly kind: "outline"; readonly shape: Shape }
  /** The connection's whole path, in world space. */
  | { readonly kind: "path"; readonly path: PathGeometry };

export interface DecorationPaintInput {
  readonly place: DecorationPlace;
  readonly data: Payload | undefined;
  /** The style of the entity it decorates (its node type or connection kind). */
  readonly style: ResolvedStyle;
  readonly scale: DecorationScale;
}

/**
 * Draws one kind of decoration. Canvas state on entry: the transform of the entity's space;
 * the layer saves and restores around each call.
 */
export interface DecorationPainter {
  readonly behavesLike: DecorationDetail;
  /** How far it draws beyond its anchor, in drawing units, for culling. */
  reach(scale: DecorationScale): number;
  /** The room it takes in a stack, in drawing units; 0 when omitted. */
  span?(input: Omit<DecorationPaintInput, "place">): number;
  paint(ctx: CanvasRenderingContext2D, input: DecorationPaintInput): void;
}
