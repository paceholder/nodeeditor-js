/**
 * Structural pass of the snapshot validator.
 *
 * Turns untrusted input into typed, normalized parts. It records every structural problem
 * it finds. Entries that fail are left out of the parts; their IDs go into `skipped` so
 * the reference pass does not report dependent "dangling" errors for them.
 */
import type { IdCounters } from "../../base/ids/id-generator.js";
import { parseConnection } from "./parse-connection.js";
import { parseNode } from "./parse-entries.js";
import { isObj, type Obj, onlyKeys } from "./parse-fields.js";
import { parseGroup } from "./parse-group.js";
import type { ErrorSink, SnapshotLimits } from "./snapshot-errors.js";
import {
  type ConnectionSnapshot,
  FORMAT_VERSION,
  type GroupSnapshot,
  type NodeSnapshot,
  olderHint,
  SNAPSHOT_FORMAT,
} from "./snapshot-types.js";

export interface Item<T> {
  readonly path: string;
  readonly value: T;
}

export interface ShapeParts {
  readonly counters: IdCounters | undefined;
  readonly nodes: readonly Item<NodeSnapshot>[];
  readonly connections: readonly Item<ConnectionSnapshot>[];
  readonly groups: readonly Item<GroupSnapshot>[];
  /** IDs declared by entries that failed the shape pass. */
  readonly skipped: ReadonlySet<string>;
  /** True when the node list was not read (size limit): endpoints cannot be checked. */
  readonly nodesUnread: boolean;
}

export interface ShapeOptions {
  readonly limits: SnapshotLimits;
  readonly fragment: boolean;
}

const RESERVED = ["assemblies", "references", "routes"] as const;
const TOP_KEYS = [
  "format",
  "version",
  "idCounters",
  ...RESERVED,
  "nodes",
  "connections",
  "groups",
];
/** The field's name before it was renamed; it gets its own error naming the new one. */
const OLD_ID_COUNTERS_KEY = "idCursor";

function parseIdCounters(
  value: unknown,
  sink: ErrorSink,
): IdCounters | undefined {
  if (!isObj(value)) {
    sink.add("invalid-shape", "idCounters must be an object", "idCounters");
    return undefined;
  }
  const out: Record<string, number | string> = {};
  let good = true;
  for (const [key, v] of Object.entries(value)) {
    if (key === "__proto__") {
      sink.add(
        "invalid-shape",
        "idCounters may not have a key named __proto__",
        `idCounters.${key}`,
      );
      good = false;
    } else if (typeof v === "string" || Number.isSafeInteger(v)) {
      out[key] = v as number | string;
    } else {
      sink.add(
        "invalid-shape",
        "idCounters values must be safe integers or strings",
        `idCounters.${key}`,
      );
      good = false;
    }
  }
  return good ? out : undefined;
}

function declaredIds(raw: unknown, into: Set<string>): void {
  if (!isObj(raw)) return;
  if (typeof raw.id === "string") into.add(raw.id);
  if (Array.isArray(raw.ports)) {
    for (const p of raw.ports) declaredIds(p, into);
  }
}

function parseList<T>(
  raw: unknown,
  name: string,
  max: number,
  sink: ErrorSink,
  parse: (entry: unknown, path: string) => T | undefined,
  skipped: Set<string>,
): Item<T>[] {
  if (!Array.isArray(raw)) {
    sink.add("invalid-shape", `${name} must be an array`, name);
    return [];
  }
  if (raw.length > max) {
    sink.add(
      "limit-exceeded",
      `${name} holds ${raw.length} entries; the limit is ${max}`,
      name,
    );
    return [];
  }
  const items: Item<T>[] = [];
  raw.forEach((entry: unknown, i: number) => {
    const path = `${name}[${i}]`;
    const value = parse(entry, path);
    if (value === undefined) declaredIds(entry, skipped);
    else items.push({ path, value });
  });
  return items;
}

/**
 * Check format tag and version first. A wrong tag or unsupported version stops the pass
 * (nothing else in the input can be trusted); it yields undefined.
 */
export function parseShape(
  input: unknown,
  options: ShapeOptions,
  sink: ErrorSink,
): ShapeParts | undefined {
  if (!isObj(input)) {
    sink.add("invalid-shape", "A snapshot must be an object", "");
    return undefined;
  }
  const o: Obj = input;
  if (o.format !== SNAPSHOT_FORMAT) {
    sink.add(
      "unsupported-format",
      `Expected format "${SNAPSHOT_FORMAT}"`,
      "format",
    );
    return undefined;
  }
  if (o.version !== FORMAT_VERSION) {
    sink.add(
      "unsupported-version",
      `Snapshot version ${String(o.version)} is not supported; this library reads version ${FORMAT_VERSION}${olderHint(o.version)}`,
      "version",
    );
    return undefined;
  }
  if (Object.hasOwn(o, OLD_ID_COUNTERS_KEY)) {
    sink.add(
      "invalid-shape",
      `The field "${OLD_ID_COUNTERS_KEY}" was renamed to "idCounters"`,
      OLD_ID_COUNTERS_KEY,
    );
  }
  onlyKeys(o, [...TOP_KEYS, OLD_ID_COUNTERS_KEY], "", sink);
  let counters: IdCounters | undefined;
  if (o.idCounters !== undefined) {
    if (options.fragment) {
      sink.add(
        "invalid-shape",
        "A fragment carries no ID counters",
        "idCounters",
      );
    } else counters = parseIdCounters(o.idCounters, sink);
  }
  for (const name of RESERVED) {
    const section = o[name];
    if (section === undefined) continue;
    if (!Array.isArray(section)) {
      sink.add("invalid-shape", `${name} must be an array`, name);
    } else if (section.length > 0) {
      sink.add(
        "unsupported-section",
        `Section "${name}" is reserved and must be empty in this version`,
        name,
      );
    }
  }
  const skipped = new Set<string>();
  const nodes = parseList(
    o.nodes,
    "nodes",
    options.limits.maxNodes,
    sink,
    (entry, path) => parseNode(entry, path, options.limits, sink),
    skipped,
  );
  const connections = parseList(
    o.connections,
    "connections",
    options.limits.maxConnections,
    sink,
    (entry, path) => parseConnection(entry, path, options.limits, sink),
    skipped,
  );
  // A group needs a member, so there are never more groups than nodes.
  const groups =
    o.groups === undefined
      ? []
      : parseList(
          o.groups,
          "groups",
          options.limits.maxNodes,
          sink,
          (entry, path) => parseGroup(entry, path, sink),
          skipped,
        );
  return {
    counters,
    nodes,
    connections,
    groups,
    skipped,
    nodesUnread:
      !Array.isArray(o.nodes) || o.nodes.length > options.limits.maxNodes,
  };
}
