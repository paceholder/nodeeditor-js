/** Shape checks for connections. */
import { isWellFormedId } from "../../base/ids/ids.js";
import type { RouteConstraint } from "../../data/model/records.js";
import {
  isRouteShape,
  MAX_ROUTE_CONSTRAINTS,
  validateConnectionRecord,
} from "../../data/model/validate-records.js";
import { isObj, onlyKeys, optStr, reqStr } from "./parse-fields.js";
import { connectionToRecord } from "./records.js";
import type { ErrorSink, SnapshotLimits } from "./snapshot-errors.js";
import type { ConnectionSnapshot } from "./snapshot-types.js";

function endpoint(
  value: unknown,
  path: string,
  sink: ErrorSink,
): ConnectionSnapshot["ends"][0] | undefined {
  if (!isObj(value)) {
    sink.add(
      "invalid-shape",
      "Endpoint must be an object with node and port",
      path,
    );
    return undefined;
  }
  onlyKeys(value, ["node", "port"], path, sink);
  const node = reqStr(value, "node", path, sink);
  const port = reqStr(value, "port", path, sink);
  for (const [key, v] of [
    ["node", node],
    ["port", port],
  ] as const) {
    if (v !== undefined && !isWellFormedId(v)) {
      sink.add(
        "malformed-id",
        `Endpoint ${key} ID is malformed`,
        `${path}.${key}`,
        [v],
      );
      return undefined;
    }
  }
  return node === undefined || port === undefined ? undefined : { node, port };
}

/** The two ends: a list of exactly two endpoints, in the order drawn. */
function parseEnds(
  value: unknown,
  path: string,
  sink: ErrorSink,
): ConnectionSnapshot["ends"] | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    sink.add("invalid-shape", "Ends must be a list of two endpoints", path);
    return undefined;
  }
  const first = endpoint(value[0], `${path}[0]`, sink);
  const second = endpoint(value[1], `${path}[1]`, sink);
  return first && second ? [first, second] : undefined;
}

const CONSTRAINT_KEYS = ["kind", "orientation", "at"] as const;

/** Route constraints: known kinds and finite coordinates only. */
function parseRoute(
  value: unknown,
  path: string,
  id: string | undefined,
  max: number,
  sink: ErrorSink,
): readonly RouteConstraint[] | undefined {
  if (value === undefined) return undefined;
  const entities = id === undefined ? [] : [id];
  if (!Array.isArray(value)) {
    sink.add("invalid-shape", "Route must be an array", path, entities);
    return undefined;
  }
  // Checked before any entry is read, so a huge route costs nothing.
  if (value.length > max) {
    sink.add(
      "limit-exceeded",
      `Route holds ${value.length} constraints; the limit is ${max}`,
      path,
      entities,
    );
    return undefined;
  }
  const out: RouteConstraint[] = [];
  value.forEach((item: unknown, i) => {
    const at = `${path}[${i}]`;
    if (!isObj(item) || !isRouteShape([item])) {
      sink.add(
        "malformed-record",
        "Route constraint has an unknown kind or orientation, or a non-finite coordinate",
        at,
        entities,
      );
      return;
    }
    onlyKeys(item, CONSTRAINT_KEYS, at, sink);
    out.push(item as unknown as RouteConstraint);
  });
  return out;
}

export function parseConnection(
  raw: unknown,
  path: string,
  limits: Pick<SnapshotLimits, "maxRouteConstraints">,
  sink: ErrorSink,
): ConnectionSnapshot | undefined {
  if (!isObj(raw)) {
    sink.add("invalid-shape", "Connection must be an object", path);
    return undefined;
  }
  const before = sink.count();
  onlyKeys(raw, ["id", "kind", "ends", "route"], path, sink, {
    from: '"from" and "to" are now "ends", a list of two endpoints',
    to: '"from" and "to" are now "ends", a list of two endpoints',
  });
  const id = reqStr(raw, "id", path, sink);
  if (id !== undefined && !isWellFormedId(id)) {
    sink.add("malformed-id", "Connection ID is malformed", `${path}.id`, [id]);
  }
  const kind = optStr(raw, "kind", path, sink);
  const ends = parseEnds(raw.ends, `${path}.ends`, sink);
  const route = parseRoute(
    raw.route,
    `${path}.route`,
    id,
    Math.min(limits.maxRouteConstraints, MAX_ROUTE_CONSTRAINTS),
    sink,
  );
  if (sink.count() > before || id === undefined || !ends) return undefined;
  const connection: ConnectionSnapshot = {
    id,
    ...(kind === undefined ? {} : { kind }),
    ends,
    ...(route === undefined ? {} : { route }),
  };
  const checked = validateConnectionRecord(connectionToRecord(connection));
  if (!checked.ok) {
    sink.add(
      checked.rejection.code,
      checked.rejection.message,
      path,
      checked.rejection.entities,
    );
    return undefined;
  }
  return connection;
}
