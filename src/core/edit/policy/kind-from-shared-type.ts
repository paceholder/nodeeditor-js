/**
 * A ready-made `kindOf` for the default policy: the kind of a connection is the port type
 * its two ports share, and `default` when they differ. With it a theme colours wires by
 * entries of `connectionKindOverrides` keyed by the port type.
 */
import type { PortRecord } from "../../data/model/records.js";

export function kindFromSharedType(
  first: PortRecord,
  second: PortRecord,
): string {
  return first.type === second.type ? first.type : "default";
}
