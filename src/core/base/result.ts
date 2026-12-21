/**
 * Result and error primitives shared by every core module.
 *
 * Expected failures (invalid input, rejected edits) are returned as `Result` values.
 * `MisuseError` is thrown only for programmer errors, such as calling an API in a state
 * where it can never succeed.
 */

/** Structural rejection codes. Later changes extend this union. */
export type RejectionCode =
  | "malformed-id"
  | "malformed-record"
  | "duplicate-id"
  | "non-finite"
  | "dangling-endpoint"
  | "port-node-mismatch"
  | "invalid-limit"
  | "unknown-entity"
  | "conflict"
  /** A submission's base revision is not the model's current revision. */
  | "stale-revision"
  | "dangling-reference"
  | "history-unavailable"
  | "disposed"
  // External authority
  /** Undo refused while the newest edit still waits for the backend's answer. */
  | "edit-pending"
  /** The backend named a created node with an ID another operation already claimed. */
  | "node-id-claimed"
  /** The backend refused a connection whose ID another entity already uses. */
  | "connection-id-claimed"
  /** The whole document was replaced while the edit waited for the backend. */
  | "document-replaced"
  // Node types and commands
  | "unknown-type"
  | "duplicate-type"
  | "not-creatable"
  | "factory-failed"
  | "unsupported-command"
  | "nothing-to-do"
  // Clipboard fragments
  | "empty-fragment"
  | "not-a-fragment"
  | "clipboard-unavailable"
  // Connection policy
  | "same-port"
  | "type-mismatch"
  /** The app's `compatible` rule refused the two ports; the message is its reason. */
  | "incompatible"
  | "self-loop"
  | "duplicate-connection"
  | "capacity-exhausted"
  | "choice-required"
  | "pending-validation"
  // Connection validator
  /**
   * A connection validator refused a connection for a reason of its own, usually the backend's
   * (shown as incompatible).
   */
  | "backend-rejected"
  | "validator-failed"
  | "validator-timeout"
  | "validator-stale"
  // Capabilities
  | "capability-denied"
  // Groups
  /** A locked group moves as one unit and its membership is frozen. */
  | "group-locked"
  // Snapshots and documents
  | "invalid-shape"
  | "unsupported-format"
  | "unsupported-version"
  | "unsupported-section"
  | "non-json-payload"
  | "limit-exceeded"
  // Geometry
  | "non-invertible"
  | "out-of-range"
  // Image export
  /** The image would be larger than a canvas may be. */
  | "image-too-large"
  /** The area to export holds nothing: an empty graph, or no selection. */
  | "nothing-to-export";

/** Structured description of why a change or record was refused. */
export interface Rejection {
  readonly code: RejectionCode;
  readonly message: string;
  /** IDs (or ID-like descriptions) of the entities the rejection concerns. */
  readonly entities: readonly string[];
}

export type Result<T, E = Rejection> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly rejection: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(rejection: E): Result<never, E> {
  return { ok: false, rejection };
}

/** Build a bare `Rejection` value (for APIs that return `Rejection | undefined`). */
export function rejectionOf(
  code: RejectionCode,
  message: string,
  entities: readonly string[] = [],
): Rejection {
  return { code, message, entities };
}

/** Build a failed `Result` holding a `Rejection`. */
export function reject(
  code: RejectionCode,
  message: string,
  entities: readonly string[] = [],
): Result<never, Rejection> {
  return err({ code, message, entities });
}

/** Thrown for programmer misuse only; never for expected failures. */
export class MisuseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MisuseError";
  }
}
