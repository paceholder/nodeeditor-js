/**
 * A node's status: absent when the node is valid, else a level and an optional message. The
 * fields are general (a failing script, a plugin that does not load, a bad parameter); what
 * a computation reports while it runs (progress, waiting, up to date) is not a status.
 */
export interface NodeStatus {
  readonly level: "error" | "warning";
  /** Words for the user, for example in a tooltip. */
  readonly message?: string;
}

/** A copy of `value` when it is a well-formed status, else undefined. */
export function readNodeStatus(value: unknown): NodeStatus | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return undefined;
  const o = value as { readonly [key: string]: unknown };
  if (Object.keys(o).some((k) => k !== "level" && k !== "message"))
    return undefined;
  if (o.level !== "error" && o.level !== "warning") return undefined;
  if (o.message !== undefined && typeof o.message !== "string")
    return undefined;
  return {
    level: o.level,
    ...(o.message === undefined ? {} : { message: o.message }),
  };
}
