/** Fixtures for snapshot adapter tests: a fake backend, a seeded adapter and edit builders. */
import { createCounterIdGenerator } from "../../base/ids/id-generator.js";
import { type NodeId, nodeId, operationId } from "../../base/ids/ids.js";
import type { GraphReader } from "../../data/model/reader.js";
import type { Vec2 } from "../../data/model/values.js";
import {
  createNodeTypeRegistry,
  type NodeTypeRegistry,
} from "../../data/node-types/registry.js";
import type { Patch } from "../../data/patch/types.js";
import type { HistoryState, Submission } from "../../edit/adapter/types.js";
import type {
  ChangeEvent,
  ConflictEvent,
  FailureEvent,
  ResyncRequestedEvent,
} from "../../edit/events/types.js";
import type { DelegatedIntent } from "../../edit/intents/delegated-types.js";
import type { VerdictTimers } from "../../edit/policy/verdict-env.js";
import {
  createSyncedModel,
  type SyncedModel,
  type SyncedModelOptions,
} from "../../synced-model.js";
import { createSnapshotAdapter } from "./snapshot-adapter.js";
import type {
  BackendAnswer,
  SnapshotAdapter,
  SyncAdapterBaseOptions,
  SyncCreationOptions,
  SyncHistoryOptions,
  SyncLogEntry,
} from "./sync-types.js";

/** A backend whose answers the test gives by hand, in any order. */
export interface FakeBackend {
  readonly calls: Submission[];
  /** Resolve the promise returned for the submission with this operation ID. */
  answer(id: string, answer: BackendAnswer): void;
  fail(id: string, error: unknown): void;
  readonly onSubmit: (submission: Submission) => Promise<BackendAnswer>;
}

export function fakeBackend(): FakeBackend {
  const calls: Submission[] = [];
  const waiting = new Map<
    string,
    { resolve(a: BackendAnswer): void; reject(e: unknown): void }
  >();
  return {
    calls,
    answer: (id, answer) => waiting.get(id)?.resolve(answer),
    fail: (id, error) => waiting.get(id)?.reject(error),
    onSubmit: (submission) => {
      calls.push(submission);
      return new Promise<BackendAnswer>((resolve, reject) => {
        waiting.set(submission.operationId, { resolve, reject });
      });
    },
  };
}

/** A backend that names created nodes; the test answers each intent by hand. */
export function fakeCreator() {
  const intents: DelegatedIntent[] = [];
  const waiting = new Map<string, (a: BackendAnswer) => void>();
  return {
    intents,
    answer: (id: string, answer: BackendAnswer) => waiting.get(id)?.(answer),
    onDelegate: (intent: DelegatedIntent) => {
      intents.push(intent);
      return new Promise<BackendAnswer>((resolve) =>
        waiting.set(intent.operationId, resolve),
      );
    },
  };
}

/** The node type of `backendSnapshot()`, so commands can create it. */
export function boxRegistry(): NodeTypeRegistry {
  const registry = createNodeTypeRegistry();
  registry.register({
    type: "box",
    label: "Box",
    defaultSize: { width: 40, height: 20 },
    ports: () => [{ direction: "undirected", type: "k" }],
  });
  return registry;
}

/** A synced graph: nodes A at (0,0) and B at (100,0) with one connection. */
export function backendSnapshot(
  mutate: (s: {
    nodes: Record<string, unknown>[];
    connections: Record<string, unknown>[];
  }) => void = () => {},
): Record<string, unknown> {
  const s = {
    nodes: [
      {
        id: "A",
        type: "box",
        position: { x: 0, y: 0 },
        size: { width: 40, height: 20 },
        title: "A",
        ports: [{ id: "A.out", direction: "undirected", type: "k" }],
        payload: null,
      },
      {
        id: "B",
        type: "box",
        position: { x: 100, y: 0 },
        size: { width: 40, height: 20 },
        title: "B",
        ports: [{ id: "B.in", direction: "undirected", type: "k" }],
        payload: null,
      },
    ] as Record<string, unknown>[],
    connections: [
      {
        id: "AB",
        ends: [
          { node: "A", port: "A.out" },
          { node: "B", port: "B.in" },
        ],
      },
    ] as Record<string, unknown>[],
  };
  mutate(s);
  return { format: "@paceholder/nodeeditor-js/graph", version: 1, ...s };
}

export interface Seeded {
  readonly adapter: SnapshotAdapter;
  readonly backend: FakeBackend;
  readonly logs: SyncLogEntry[];
}

/** An adapter on a fake backend, seeded with `backendSnapshot()`. */
export function seeded(
  options: Partial<SyncAdapterBaseOptions> &
    SyncHistoryOptions &
    SyncCreationOptions = {},
  backend: FakeBackend = fakeBackend(),
): Seeded {
  const logs: SyncLogEntry[] = [];
  const adapter = createSnapshotAdapter({
    idGenerator: createCounterIdGenerator(),
    onSubmit: backend.onSubmit,
    onLog: (entry) => logs.push(entry),
    ...options,
  });
  const pushed = adapter.syncGraph(backendSnapshot());
  if (pushed.status !== "applied") throw new Error("seed push failed");
  return { adapter, backend, logs };
}

export interface SeededModel {
  readonly model: SyncedModel;
  readonly backend: FakeBackend;
}

/** A snapshot model on a fake backend, seeded with `backendSnapshot()`. */
export function seededModel(
  options: Partial<
    Omit<SyncedModelOptions, "history" | "nodeCreation" | "onDelegate">
  > &
    SyncHistoryOptions &
    SyncCreationOptions = {},
  backend: FakeBackend = fakeBackend(),
): SeededModel {
  const model = createSyncedModel({
    idGenerator: createCounterIdGenerator(),
    onSubmit: backend.onSubmit,
    ...options,
  });
  const pushed = model.syncGraph(backendSnapshot());
  if (pushed.status !== "applied") throw new Error("seed push failed");
  return { model, backend };
}

let edits = 0;

export function submission(
  adapter: SnapshotAdapter,
  patch: Patch,
  label = "Edit",
): Submission {
  edits += 1;
  return {
    operationId: operationId(`edit${edits}`),
    baseRevision: adapter.revision(),
    patch,
    label,
    history: "record",
    origin: "local",
  };
}

/** Anything with a read model: the adapter, or a model built on it. */
type Readable = { readonly reader: GraphReader };

/** A move of one node from its current position. */
export function moveOf(adapter: Readable, id: string, to: Vec2): Patch {
  const node = adapter.reader.getNode(nodeId(id));
  if (!node) throw new Error(`no node ${id}`);
  return {
    ops: [
      {
        op: "update",
        entity: "node",
        id: node.id,
        fields: { position: { old: node.position, new: to } },
      },
    ],
  };
}

/** A title change of one node. */
export function retitle(adapter: Readable, id: string, title: string): Patch {
  const node = adapter.reader.getNode(nodeId(id));
  if (!node) throw new Error(`no node ${id}`);
  return {
    ops: [
      {
        op: "update",
        entity: "node",
        id: node.id,
        fields: {
          title:
            node.title === undefined
              ? { new: title }
              : { old: node.title, new: title },
        },
      },
    ],
  };
}

export const positionOf = (adapter: Readable, id: string): Vec2 | undefined =>
  adapter.reader.getNode(nodeId(id) as NodeId)?.position;

export const titleOf = (adapter: Readable, id: string): string | undefined =>
  adapter.reader.getNode(nodeId(id))?.title;

/** Let promise callbacks run. */
export const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

/** Timers the test fires by hand. */
export function manualTimers(): VerdictTimers & {
  fire(): void;
  readonly active: () => number;
} {
  let next = 1;
  const jobs = new Map<number, () => void>();
  return {
    setTimeout(run) {
      const id = next++;
      jobs.set(id, run);
      return id;
    },
    clearTimeout(handle) {
      jobs.delete(handle as number);
    },
    fire() {
      const all = [...jobs.values()];
      jobs.clear();
      for (const run of all) run();
    },
    active: () => jobs.size,
  };
}

/** Record the events an adapter publishes from now on. */
export function watch(adapter: Pick<SnapshotAdapter, "on">) {
  const events: string[] = [];
  const changes: ChangeEvent[] = [];
  const failures: FailureEvent[] = [];
  const resyncs: ResyncRequestedEvent[] = [];
  const histories: HistoryState[] = [];
  const conflicts: ConflictEvent[] = [];
  adapter.on("conflict", (e) => {
    conflicts.push(e);
    events.push("conflict");
  });
  adapter.on("change", (e) => {
    changes.push(e);
    events.push(`change:${e.origin}`);
  });
  adapter.on("failure", (e) => failures.push(e));
  adapter.on("resync-requested", (e) => resyncs.push(e));
  adapter.on("reset", () => events.push("reset"));
  adapter.on("history", (e) => {
    histories.push(e);
    events.push("history");
  });
  return { events, changes, failures, resyncs, histories, conflicts };
}
