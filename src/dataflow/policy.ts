/**
 * The dataflow connection policy: the default policy with the dataflow rule as its
 * `compatible`. Self-loops, duplicates and limits stay with the default policy.
 */
import {
  type ConnectionPolicy,
  createDefaultConnectionPolicy,
  type DefaultPolicyOptions,
} from "../core/index.js";
import { compatible } from "./rule.js";

/** The default policy's switches; the rule itself is the dataflow one. */
export type DataflowPolicyOptions = Omit<DefaultPolicyOptions, "compatible">;

export function policy(options: DataflowPolicyOptions = {}): ConnectionPolicy {
  return createDefaultConnectionPolicy({ ...options, compatible });
}
