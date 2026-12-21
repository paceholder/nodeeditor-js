/**
 * The node geometry contract.
 *
 * A geometry answers four questions in node-local space (origin at the body center),
 * independently of any painter: body bounds, precise hit shape, painted bounds, and port
 * anchors with outward unit normals. Painters never supply geometry.
 */

import type { PortId } from "../../base/ids/ids.js";
import type { NodeRecord, PortRecord } from "../../data/model/records.js";
import type { Shape } from "./shapes.js";
import type { Point, Rect } from "./spaces.js";

/** Read-only node snapshot with its ports in presentation order. */
export interface NodeView {
  readonly node: NodeRecord;
  readonly ports: readonly PortRecord[];
}

export interface PortAnchor {
  readonly portId: PortId;
  readonly position: Point<"local">;
  /** Outward unit normal. */
  readonly normal: Point<"local">;
  /**
   * The direction a wire leaves, in degrees, clockwise as seen on screen (0 right, 90
   * down), before the node's rotation and mirroring. It should agree with `normal`; when
   * absent the scene reads it from `normal`.
   */
  readonly orientation?: number;
  /** Capture radius in CSS pixels; never scaled by zoom. */
  readonly captureRadiusPx: number;
}

/** Node content fields a geometry may read; any other content never moves geometry. */
export type NodeContentField = "title" | "status" | "payload" | "capabilities";

export interface NodeGeometry {
  /**
   * Content fields the answers below depend on (for example a body sized from the
   * title). The scene rebuilds the node when one of them changes; geometry fields
   * (position, size, rotation, mirroring, type, ports) always rebuild it.
   */
  readonly dependsOn?: readonly NodeContentField[];
  bodyBounds(view: NodeView): Rect<"local">;
  /** Precise hit shape. */
  hitShape(view: NodeView): Shape;
  /** Superset of the body: includes declared label and shadow margins. */
  paintedBounds(view: NodeView): Rect<"local">;
  /**
   * Height in world units of a label drawn upright under the body's world box; 0 or absent
   * for none. The scene adds it to the node's painted bounds and a group frame covers it, so
   * a member's label never touches the frame.
   */
  labelBelow?(view: NodeView): number;
  /**
   * Width in world units of that label, centred under the body's world box. Absent, or
   * narrower than the box: as wide as the box. A width read from the title needs `"title"`
   * in `dependsOn`, so a rename rebuilds the node and its group's frame.
   */
  labelWidth?(view: NodeView): number;
  /** One anchor per port, in model port order. */
  anchors(view: NodeView): readonly PortAnchor[];
}

/**
 * Default screen-space capture radius when a geometry does not choose one: a pointer target
 * 24 pixels across, whatever the glyph's size.
 */
export const DEFAULT_CAPTURE_RADIUS_PX = 12;
