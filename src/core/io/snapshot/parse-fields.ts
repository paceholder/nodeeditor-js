/**
 * Field-level shape helpers for snapshot entries: type checks that report
 * `invalid-shape` with a JSON path instead of throwing.
 */
import type {
  CapabilityAction,
  CapabilityOverrides,
  PortPlacement,
} from "../../data/model/records.js";
import type { Vec2 } from "../../data/model/values.js";
import type { ErrorSink } from "./snapshot-errors.js";

export type Obj = Record<string, unknown>;

export function isObj(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const ACTIONS: ReadonlySet<string> = new Set<CapabilityAction>([
  "move",
  "resize",
  "rotate",
  "mirror",
  "edit",
  "connect",
  "disconnect",
  "delete",
]);

/** Keys of format version 1 that are gone, each with the message that says what replaced it. */
export type RetiredKeys = Readonly<Record<string, string>>;

/**
 * Reports unknown keys (a silent drop would lose data). A key in `retired` gets its own
 * message, so an old file says what replaced the key instead of only that it is unknown.
 */
export function onlyKeys(
  o: Obj,
  allowed: readonly string[],
  path: string,
  sink: ErrorSink,
  retired: RetiredKeys = {},
): void {
  for (const key of Object.keys(o)) {
    if (allowed.includes(key)) continue;
    const replaced = Object.hasOwn(retired, key) ? retired[key] : undefined;
    sink.add(
      "invalid-shape",
      replaced ?? `Unknown field "${key}"`,
      `${path}.${key}`,
    );
  }
}

export function num(
  o: Obj,
  key: string,
  path: string,
  sink: ErrorSink,
): number | undefined {
  const v = o[key];
  if (typeof v === "number") return v;
  sink.add("invalid-shape", `${key} must be a number`, `${path}.${key}`);
  return undefined;
}

export function optStr(
  o: Obj,
  key: string,
  path: string,
  sink: ErrorSink,
): string | undefined {
  const v = o[key];
  if (v === undefined || typeof v === "string") return v;
  sink.add("invalid-shape", `${key} must be a string`, `${path}.${key}`);
  return undefined;
}

export function reqStr(
  o: Obj,
  key: string,
  path: string,
  sink: ErrorSink,
): string | undefined {
  if (typeof o[key] === "string") return o[key];
  sink.add("invalid-shape", `${key} must be a string`, `${path}.${key}`);
  return undefined;
}

export function vec(
  value: unknown,
  path: string,
  sink: ErrorSink,
): Vec2 | undefined {
  if (!isObj(value)) {
    sink.add("invalid-shape", "Expected an object with x and y", path);
    return undefined;
  }
  onlyKeys(value, ["x", "y"], path, sink);
  const x = num(value, "x", path, sink);
  const y = num(value, "y", path, sink);
  return x === undefined || y === undefined ? undefined : { x, y };
}

function finite(
  o: Obj,
  key: string,
  path: string,
  sink: ErrorSink,
): number | undefined {
  const v = num(o, key, path, sink);
  if (v === undefined || Number.isFinite(v)) return v;
  sink.add("non-finite", `${key} must be finite`, `${path}.${key}`);
  return undefined;
}

/** A placement fraction: a number between 0 and 1, so a pixel value cannot slip in. */
function fraction(
  o: Obj,
  key: string,
  path: string,
  sink: ErrorSink,
): number | undefined {
  const v = finite(o, key, path, sink);
  if (v === undefined || (v >= 0 && v <= 1)) return v;
  sink.add(
    "out-of-range",
    `${key} must be a fraction of the body between 0 and 1`,
    `${path}.${key}`,
  );
  return undefined;
}

export function placement(
  value: unknown,
  path: string,
  sink: ErrorSink,
): PortPlacement | undefined {
  if (!isObj(value)) {
    sink.add("invalid-shape", "placement must be an object", path);
    return undefined;
  }
  onlyKeys(value, ["x", "y", "orientation"], path, sink, {
    normal: '"normal" is now "orientation", in degrees',
  });
  const x = fraction(value, "x", path, sink);
  const y = fraction(value, "y", path, sink);
  const orientation =
    value.orientation === undefined
      ? undefined
      : finite(value, "orientation", path, sink);
  if (x === undefined || y === undefined) return undefined;
  if (value.orientation !== undefined && orientation === undefined)
    return undefined;
  return { x, y, ...(orientation === undefined ? {} : { orientation }) };
}

export function capabilities(
  value: unknown,
  path: string,
  sink: ErrorSink,
): CapabilityOverrides | undefined {
  if (!isObj(value)) {
    sink.add("invalid-shape", "capabilities must be an object", path);
    return undefined;
  }
  const out: Partial<Record<CapabilityAction, boolean>> = {};
  let good = true;
  for (const [key, v] of Object.entries(value)) {
    if (!ACTIONS.has(key) || typeof v !== "boolean") {
      sink.add(
        "invalid-shape",
        `capabilities.${key} must be a known action set to a boolean`,
        `${path}.${key}`,
      );
      good = false;
    } else out[key as CapabilityAction] = v;
  }
  return good ? out : undefined;
}
