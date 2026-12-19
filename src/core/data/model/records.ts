/**
 * Entity records (separated state categories: durable data and application payloads).
 *
 * Records are immutable: an update replaces the record object, so a kept reference keeps
 * showing the old state. They hold no ephemeral interaction state and no derived caches.
 */
import type {
  ConnectionId,
  GroupId,
  NodeId,
  PortId,
} from "../../base/ids/ids.js";
import type { NodeStatus } from "./node-status.js";
import type { QuarterTurns, Size, Vec2 } from "./values.js";

/** JSON-compatible, deep-readonly application data, opaque to the library. */
export type Payload =
  | null
  | boolean
  | number
  | string
  | readonly Payload[]
  | { readonly [key: string]: Payload };

/** Maximum simultaneous attachments for a port: an integer >= 0 or "unlimited". */
export type AttachmentLimit = number | "unlimited";

/** Actions whose permission a record may override (enforced by later changes). */
export type CapabilityAction =
  | "move"
  | "resize"
  | "rotate"
  | "mirror"
  | "edit"
  | "connect"
  | "disconnect"
  | "delete";

export type CapabilityOverrides = Readonly<
  Partial<Record<CapabilityAction, boolean>>
>;

export interface NodeRecord {
  readonly id: NodeId;
  readonly type: string;
  /** World units. */
  readonly position: Vec2;
  readonly size: Size;
  readonly rotation: QuarterTurns;
  readonly mirrored: boolean;
  /** Paint order key; ties are broken by insertion sequence. */
  readonly z: number;
  /** Presentation order of this node's ports. */
  readonly ports: readonly PortId[];
  readonly title?: string;
  /** Absent when the node is valid. */
  readonly status?: NodeStatus;
  readonly payload: Payload;
  readonly capabilities?: CapabilityOverrides;
  /** The group this node belongs to; absent for a free node. */
  readonly group?: GroupId;
}

/**
 * A flat visual group. It stores no rectangle and no member list: membership is the
 * `group` field of each member node, and the frame is derived from the members.
 */
export interface GroupRecord {
  readonly id: GroupId;
  readonly title: string;
  /** A locked group moves as one unit and its membership is frozen. */
  readonly locked: boolean;
  /** A pinned group is not moved by hand; a view pans when it is dragged. */
  readonly pinned: boolean;
  /** Names a style of the view's theme; unknown keys fall back to the default. */
  readonly style?: string;
}

/** A point on the node in the unrotated body frame, and the way wires leave it. */
export interface PortPlacement {
  /** Fractions of the body's bounding box, each between 0 and 1. */
  readonly x: number;
  readonly y: number;
  /**
   * The direction in which a wire leaves, in degrees, clockwise as seen on screen: 0 points
   * right, 90 down. Any finite number; -45 is the same as 315. Without it the port faces
   * outward from the body at its point.
   */
  readonly orientation?: number;
}

export interface PortRecord {
  readonly id: PortId;
  readonly node: NodeId;
  readonly type: string;
  readonly limit: AttachmentLimit;
  readonly label?: string;
  /** The pin's name, unique among the ports of its node; not an identity. */
  readonly name?: string;
  /**
   * Any JSON value the app chooses. The library stores, compares, copies and restores it
   * and never reads inside. Two signatures are equal when their JSON is deeply equal.
   */
  readonly signature?: Payload;
  readonly placement?: PortPlacement;
}

export interface Endpoint {
  readonly node: NodeId;
  readonly port: PortId;
}

/**
 * A route constraint: durable view data stored on a connection, in world
 * coordinates and ordered from the connection's first end to its second end. A closed union
 * so core can validate, shift and diff it without knowing route kinds; routers read it.
 */
export type RouteConstraint = {
  readonly kind: "segment";
  readonly orientation: "horizontal" | "vertical";
  /** World y of a horizontal segment, world x of a vertical one. */
  readonly at: number;
};

export interface ConnectionRecord {
  readonly id: ConnectionId;
  /** "default" unless a policy sets another kind. */
  readonly kind: string;
  /**
   * The two ends in the order they were drawn: first, second. The order carries no meaning
   * to the library.
   */
  readonly ends: readonly [Endpoint, Endpoint];
  /** Route constraints from the first end to the second; absent when there are none (never empty). */
  readonly route?: readonly RouteConstraint[];
}
