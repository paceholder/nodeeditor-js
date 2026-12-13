/**
 * Forward-only merging of ID counters.
 *
 * ID counters are opaque, so the model cannot compare them in general. A generator
 * with a `merge` hook decides itself. Otherwise, per key, a number replaces a smaller
 * number, and any other incoming value (text, or a change of type) replaces the current
 * one: the generator produced the patch's counters from the counters the planner read. Ids
 * supplied by a patch also pass through the generator's `observe` hook, when it has one.
 */
import type { IdCounters, IdGenerator } from "../../base/ids/id-generator.js";
import type { Patch } from "../../data/patch/types.js";

export function mergeIdCounters(
  current: IdCounters,
  incoming: IdCounters,
): IdCounters {
  let merged: Record<string, number | string> | undefined;
  for (const [key, value] of Object.entries(incoming)) {
    const existing = current[key];
    const takes =
      existing === undefined ||
      (typeof existing === "number" && typeof value === "number"
        ? value > existing
        : value !== existing);
    if (takes) {
      merged ??= { ...current };
      // Defined, not assigned, so no key can reach the prototype.
      Object.defineProperty(merged, key, {
        value,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
  }
  return merged ?? current;
}

/** Advance `counters` past the patch's own counters and every ID the patch adds. */
export function advanceIdCounters(
  generator: IdGenerator,
  counters: IdCounters,
  patch: Patch,
): IdCounters {
  const incoming = patch.idCounters;
  let next = !incoming
    ? counters
    : generator.merge
      ? generator.merge(counters, incoming)
      : mergeIdCounters(counters, incoming);
  if (generator.observe) {
    for (const op of patch.ops) {
      if (op.op === "add") next = generator.observe(op.record.id, next);
    }
  }
  return next;
}
