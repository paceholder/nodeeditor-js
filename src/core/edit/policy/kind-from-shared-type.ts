/**
 * A ready-made `kindOf` for the default policy: the kind of a connection is the port type
 * its two ports share, and `default` when they differ. With it a theme colours wires by
 * entries of `typeOverrides` keyed by port type.
 */
import type { PortRecord } from "../../data/model/records.js";

export function kindFromSharedType(from: PortRecord, to: PortRecord): string {
  return from.typeKey === to.typeKey ? from.typeKey : "default";
}
