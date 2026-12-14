/**
 * Pluggable ID generation.
 *
 * Generators are pure: `next` returns the ID and the advanced counters without hidden state,
 * so planning can allocate IDs without committing them. The counters are opaque,
 * JSON-compatible, and only ever moves forward (undo never rewinds it), which keeps a
 * deleted ID from being reused.
 */
import { MisuseError } from "../result.js";
import type { IdKind } from "./ids.js";

/** Opaque generator state, owned by the generator and persisted verbatim. */
export type IdCounters = Readonly<Record<string, number | string>>;

export interface IdGenerator {
  next(
    kind: IdKind,
    counters: IdCounters,
  ): { readonly id: string; readonly counters: IdCounters };
  /**
   * Return the counters advanced past an externally supplied ID. Must be pure and must never
   * move the counters backwards. Generators the app supplies may omit it; callers then use
   * the counters as-is.
   */
  observe?(id: string, counters: IdCounters): IdCounters;
  /**
   * Merge a committed patch's counters into the model's counters. Must be pure and must never
   * move the counters backwards. Without it, a number replaces a smaller number and any
   * other incoming value replaces the current one.
   */
  merge?(current: IdCounters, incoming: IdCounters): IdCounters;
}

const PREFIX_BY_KIND: Readonly<Record<IdKind, string>> = {
  node: "n",
  port: "p",
  connection: "c",
  group: "g",
  member: "m",
  value: "v",
};

const KNOWN_PREFIXES: ReadonlySet<string> = new Set(
  Object.values(PREFIX_BY_KIND),
);

/**
 * Why `value` cannot be ID counters, or undefined when it can: a plain object whose own
 * keys are not `__proto__` and whose values are text or safe integers. Never throws.
 */
export function idCountersProblem(value: unknown): string | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return "ID counters must be an object";
  for (const [key, v] of Object.entries(value)) {
    if (key === "__proto__")
      return "ID counters may not have a key named __proto__";
    if (typeof v !== "string" && !Number.isSafeInteger(v))
      return `ID counter ${key} must be text or a safe integer`;
  }
  return undefined;
}

/** The empty ID counters of the counter generator. */
export const EMPTY_ID_COUNTERS: IdCounters = {};

/**
 * Largest counter `observe` tracks. Counting from 1 never reaches it, so an outside ID
 * above it cannot collide with a minted one, and tracking it would only exhaust the counter.
 */
export const MAX_OBSERVED_COUNTER = 2 ** 50;

/** The counter for `prefix`; a corrupt value fails loudly instead of restarting at 0. */
function counterOf(counters: IdCounters, prefix: string): number {
  const value = counters[prefix];
  if (value === undefined) return 0;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new MisuseError(
      `ID counter ${prefix} must be a non-negative safe integer, not ${String(value)}`,
    );
  }
  return value;
}

/** Default generator: one counter per kind, minting `n1`, `p1`, `c1`, ... */
export function createCounterIdGenerator(): IdGenerator {
  return {
    next(kind, counters) {
      const prefix = PREFIX_BY_KIND[kind];
      const current = counterOf(counters, prefix);
      if (current >= Number.MAX_SAFE_INTEGER)
        throw new MisuseError(`ID counter ${prefix} is exhausted`);
      const counter = current + 1;
      return {
        id: `${prefix}${counter}`,
        counters: { ...counters, [prefix]: counter },
      };
    },
    observe(id, counters) {
      const match = /^([a-z]+)(\d+)$/u.exec(id);
      const prefix = match?.[1];
      const digits = match?.[2];
      if (
        prefix === undefined ||
        digits === undefined ||
        !KNOWN_PREFIXES.has(prefix)
      ) {
        return counters;
      }
      const seen = Number(digits);
      if (
        !Number.isSafeInteger(seen) ||
        seen > MAX_OBSERVED_COUNTER ||
        seen <= counterOf(counters, prefix)
      )
        return counters;
      return { ...counters, [prefix]: seen };
    },
  };
}
