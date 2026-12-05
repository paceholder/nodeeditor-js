/**
 * Capability contracts.
 *
 * `CapabilityAction` is defined with the records, since records carry per-action
 * overrides. Resolution order: model read-only, host policy, record override, type
 * default, model default, then the library default (deny `resize`, allow everything else).
 */
import type { GraphReader } from "../../data/model/reader.js";
import type {
  CapabilityAction,
  CapabilityOverrides,
  NodeRecord,
} from "../../data/model/records.js";

export type { CapabilityAction, CapabilityOverrides };

/** Host hook. Return `true`/`false` to decide, or `undefined` to defer to later layers. */
export interface CapabilityPolicy {
  decide(
    action: CapabilityAction,
    node: NodeRecord,
    graph: GraphReader,
  ): boolean | undefined;
}

/**
 * Model-wide defaults (`capabilityDefaults`): the per-node actions every node gets unless
 * a closer layer decides, and `create`, a switch for creating nodes in the whole model.
 */
export type CapabilityDefaults = CapabilityOverrides & {
  /** `false` refuses create, paste and duplicate, except for types with `creatable: true`. */
  readonly create?: boolean;
};

export interface CapabilityContext {
  /** Read-only mode denies every edit. Evaluated on each call. */
  readOnly(): boolean;
  readonly policy?: CapabilityPolicy;
  /** Capability defaults declared by the node's type. */
  typeDefaults(type: string): CapabilityOverrides | undefined;
  /** Model-wide defaults, below the type's and above the library's. */
  modelDefaults?(): CapabilityOverrides | undefined;
}
