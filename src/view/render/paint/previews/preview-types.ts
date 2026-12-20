/**
 * Preview data shapes: what a gesture asks the interaction layer to
 * draw. Tools produce them and the preview painters consume them, so they live with the
 * painters and tools import them from here. Never serialized.
 */
import type {
  ChoiceAlternative,
  ConnectionId,
  Endpoint,
  GroupId,
  NodeId,
  Point,
  PortId,
  Rect,
  RejectionCode,
  ResizeFixed,
  RouteConstraint,
  Size,
  Vec2,
} from "../../../../core/index.js";

/** How a drop target is presented while connecting (D7). */
export type CandidateState =
  | "compatible"
  | "incompatible"
  | "occupied"
  | "unavailable"
  | "pending"
  /** The policy offers several alternatives; the app's chooser picks one. */
  | "choice";

export interface ConnectionEvaluation {
  readonly state: CandidateState;
  /** Compatible, and the port already carries connections its limit still allows. */
  readonly occupiedMark: boolean;
  /** The policy's reason for any state other than `compatible`. */
  readonly reason: string | undefined;
  readonly code: RejectionCode | undefined;
  /** The policy's alternatives, in policy order, for the `choice` state only. */
  readonly alternatives?: readonly ChoiceAlternative[];
  /**
   * The kind the connection would have, when the policy has made a plan (compatible, or
   * waiting for a verdict). The line being drawn takes its colour from it.
   */
  readonly connectionKind?: string;
}

/** A port near the pointer while a wire is dragged, judged by the local rules only. */
export interface NearbyPort {
  readonly endpoint: Endpoint;
  /** Screen pixels from the pointer to the port's anchor. */
  readonly distancePx: number;
  /** The local rules would take the wire (accepted, a choice, or waiting for the backend). */
  readonly passes: boolean;
}

export interface ConnectCandidate {
  readonly endpoint: Endpoint;
  readonly evaluation: ConnectionEvaluation;
}

/** A point where a moved port lies on another node's port. */
export interface SnapPoint extends Vec2 {
  readonly moving: PortId;
  readonly target: PortId;
}

/** A moved port that lies on a port of another node, with the policy's answer for the two. */
export interface HeldPair {
  readonly moving: Endpoint;
  readonly target: Endpoint;
  /** Where the two ports lie. */
  readonly position: Vec2;
  readonly evaluation: ConnectionEvaluation;
}

/** A pair that has been held long enough: the release connects it. */
export interface JoinedPair extends HeldPair {
  /** The two ports lie on each other now; otherwise the wire between them is drawn. */
  readonly touching: boolean;
}

/** One group frame of a move preview. */
export interface GroupFramePreview {
  readonly group: GroupId;
  /** Members after the drop, in node order. */
  readonly members: readonly NodeId[];
  /** A dragged node will join this group. */
  readonly joining: boolean;
}

/** A gesture preview, drawn on the interaction layer only; never serialized. */
/** A line between two ports levelled on `axis`. */
export interface SnapGuide {
  readonly axis: "x" | "y";
  readonly from: Vec2;
  readonly to: Vec2;
}

export type ToolPreview =
  | {
      readonly kind: "marquee";
      readonly rect: Rect<"world">;
      /** `contain` paints solid, `intersect` dashed. */
      readonly mode: "contain" | "intersect";
    }
  | {
      readonly kind: "move";
      readonly offset: Vec2;
      readonly moving: readonly NodeId[];
      /**
       * Selected nodes that stay put because a capability denies the move. The scene layer
       * shows them with a padlock while the preview lasts.
       */
      readonly locked: readonly NodeId[];
      /**
       * Group frames as they will be after the drop: every group a moved node belongs
       * to, leaves or joins, with the members it will then have. Omitted: none.
       */
      readonly groups?: readonly GroupFramePreview[];
      /**
       * Lines between ports the move levels with other nodes' ports, drawn in the alignment
       * guide colour. Omitted: none.
       */
      readonly guides?: readonly SnapGuide[];
      /** Points where a moved port lies on another node's port, outlined. Omitted: none. */
      readonly snaps?: readonly SnapPoint[];
      /**
       * With hold to connect on, the coinciding pairs that could be joined, with their answers;
       * they are not in `snaps`. Omitted: none.
       */
      readonly held?: readonly HeldPair[];
      /**
       * How much of the hold has passed, 0 to 1. Omitted: a pair is rejected or unanswered, so
       * time alone will not join them, or reduced motion is asked for.
       */
      readonly heldProgress?: number;
      /** Pairs the release connects, wherever the node is by then. Omitted: none. */
      readonly joined?: readonly JoinedPair[];
    }
  /** A node at a preview size, with `fixed` held in place. */
  | {
      readonly kind: "resize";
      readonly node: NodeId;
      readonly size: Size;
      /** The anchored centre for `size`; what the commit will store. */
      readonly position: Vec2;
      readonly fixed: ResizeFixed;
    }
  /** A connection re-routed through tentative constraints while a handle is dragged. */
  | {
      readonly kind: "route";
      readonly connection: ConnectionId;
      readonly route: readonly RouteConstraint[];
    }
  /**
   * One end of a connection dragged to another port. The stored connection is hidden from
   * the scene layer; this draws the provisional path from the fixed end to the pointer.
   */
  | {
      readonly kind: "reconnect";
      readonly connection: ConnectionId;
      /** The end being moved. */
      readonly end: "first" | "second";
      /** The fixed end. */
      readonly source: Endpoint;
      readonly pointer: Point<"world">;
      readonly target: Endpoint | undefined;
      readonly candidates: readonly ConnectCandidate[];
      /** Ports near the pointer, nearest first; omitted: none are marked. */
      readonly nearby?: readonly NearbyPort[];
      /** The kind of the connection that is moved: the colour of the line from the first frame. */
      readonly connectionKind?: string | undefined;
    }
  | {
      readonly kind: "connect";
      readonly source: Endpoint;
      readonly pointer: Point<"world">;
      /** Nearest compatible candidate the path snaps to; release there connects. */
      readonly target: Endpoint | undefined;
      /** Ports inside the capture radius, nearest first; the first one is hovered. */
      readonly candidates: readonly ConnectCandidate[];
      /** Ports near the pointer, nearest first; omitted: none are marked. */
      readonly nearby?: readonly NearbyPort[];
    };
