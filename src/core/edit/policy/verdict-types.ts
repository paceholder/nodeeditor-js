/**
 * Connection validator contract.
 *
 * A validator answers, asynchronously, whether one connection plan is acceptable. It is a
 * plain function, like the connection chooser, so the app can call any service. The policy
 * itself stays synchronous: verdicts are kept in a cache (`verdict-cache.ts`) that the
 * wrapper policy only reads.
 */
import type { ConnectionId } from "../../base/ids/ids.js";
import type { Rejection } from "../../base/result.js";
import type { Revision } from "../../base/revision.js";
import type { Endpoint } from "../../data/model/records.js";

/** The slice of `AbortSignal` the library relies on; core has no DOM or Node types. */
export interface AbortSignalLike {
  readonly aborted: boolean;
  addEventListener(
    type: "abort",
    listener: () => void,
    options?: { readonly once?: boolean },
  ): void;
  removeEventListener(type: "abort", listener: () => void): void;
}

/**
 * The signal a validator receives. Where the app's compilation knows a global
 * `AbortSignal` (DOM or Node types) this resolves to it, so it can be handed straight to
 * `fetch`; otherwise it is the structural subset above. At run time it is always the
 * platform's `AbortSignal`.
 */
export type VerdictSignal = typeof globalThis extends {
  AbortSignal: { prototype: infer S };
}
  ? S
  : AbortSignalLike;

/** What the validator is asked about: the connection plan the base policy produced. */
export interface VerdictProposal {
  readonly ends: readonly [Endpoint, Endpoint];
  readonly kind: string;
  /**
   * The connection this proposal would replace, set only for a reconnect. A backend that
   * still holds that connection can ignore it, as the connection policy does.
   */
  readonly replacing?: ConnectionId;
}

export interface VerdictRequest {
  readonly proposal: VerdictProposal;
  /** Model revision at request time, for the validator's own bookkeeping. */
  readonly revision: Revision;
  /** Aborted when nothing wants the answer any more. */
  readonly signal: VerdictSignal;
}

export type ConnectionVerdict =
  | { readonly valid: true }
  | { readonly valid: false; readonly rejection: Rejection };

/**
 * The app's asynchronous check of a connection proposal, usually a question to the backend.
 * It must give the same answer for the two ports in either order: the verdict is cached
 * under a key that does not depend on the order, so one answer serves a drag started from
 * either port and the revalidation of the stored connection.
 */
export type ConnectionValidator = (
  request: VerdictRequest,
) => Promise<ConnectionVerdict>;
