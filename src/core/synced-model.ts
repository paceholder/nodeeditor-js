/**
 * The graph model over the snapshot adapter, for a backend that owns the document.
 *
 * Commands, policy, validators and views work as on a local model. Edits show at once and
 * wait for the backend's answer; the backend syncs whole snapshots of its document, which the
 * model applies as incremental external changes. `idGenerator` is required: the IDs the
 * editor issues (connections) must be unique across every client of the backend document.
 */
import type { OperationId } from "./base/ids/ids.js";
import type { GraphReader } from "./data/model/reader.js";
import {
  buildGraphModel,
  type GraphModel,
  type GraphModelSettings,
} from "./graph-model.js";
import { createSnapshotAdapter } from "./io/sync/snapshot-adapter.js";
import type {
  BackendAnswer,
  CreationPlaceholder,
  PendingEdit,
  SyncAdapterBaseOptions,
  SyncCreationOptions,
  SyncHistoryOptions,
  SyncResult,
  UnconfirmedIds,
} from "./io/sync/sync-types.js";

/**
 * Snapshot model options. `payloadCodecs` decode both pasted fragments and synced
 * snapshots, and `timeoutMs` is the one wait for everything the backend answers (edits,
 * undo and redo, and the connection validator).
 */
export type SyncedModelOptions = Omit<SyncAdapterBaseOptions, "codecs"> &
  SyncHistoryOptions &
  SyncCreationOptions &
  GraphModelSettings;

export interface SyncedModel extends GraphModel {
  /**
   * Make `snapshot` the confirmed state and show it with the pending edits that still
   * apply, as one change of origin `external`. Not a reset: history, selection of
   * surviving entities and gestures on untouched entities are kept. `revision` is the
   * backend's own token for the snapshot (compared with `compareRevisions`, numeric by
   * default): a sync older than the last applied one is ignored as stale. It is never
   * the library's revision.
   */
  syncGraph(graph: unknown, revision?: unknown): SyncResult;
  /**
   * The confirmed state: the last synced graph advanced by the edits the backend accepted
   * since. Saving and exporting read it, so an edit still awaiting the backend is never written.
   */
  confirmedReader(): GraphReader;
  /** Every unsettled edit in submission order, with its state. */
  pendingEdits(): readonly PendingEdit[];
  /**
   * The placeholders of delegated creations still waiting for the backend or for their
   * node to arrive. Not part of the read model and never serialized.
   */
  placeholders(): readonly CreationPlaceholder[];
  /**
   * The nodes, ports and connections a displayed edit still awaiting the backend touches: the
   * backend has not confirmed their latest edit. A mounted view hands this to painters as
   * the `unconfirmed` flag; the library draws nothing for it.
   */
  unconfirmed(): UnconfirmedIds;
  /**
   * Answer an edit or a delegated creation later (after a resynchronization, say).
   * Returns false when nothing was settled: an unknown or already settled operation, or
   * an answer its state ignores.
   */
  settle(operationId: OperationId, answer: BackendAnswer): boolean;
}

export function createSyncedModel(options: SyncedModelOptions): SyncedModel {
  const adapter = createSnapshotAdapter({
    ...options,
    ...(options?.payloadCodecs ? { codecs: options.payloadCodecs } : {}),
  });
  const model = buildGraphModel(adapter, options);
  return {
    ...model,
    syncGraph: (graph, revision) => adapter.syncGraph(graph, revision),
    confirmedReader: () => adapter.confirmedReader(),
    pendingEdits: () => adapter.pendingEdits(),
    placeholders: () => adapter.placeholders(),
    unconfirmed: () => adapter.unconfirmed(),
    settle: (operationId, answer) => adapter.settle(operationId, answer),
  };
}
