/**
 * The model facade.
 *
 * `createGraphModel()` bundles a local adapter, the read model, events and history behind
 * one object; `buildGraphModel` does the same over any `ModelAdapter`. Every edit goes
 * through `submit(patch)`; undo and redo use the same pipeline. Expected failures come
 * back as `Rejected` results. Only programmer misuse (a disposed model, a value that is
 * not a patch) throws `MisuseError`.
 */

import type { IdCounters, IdGenerator } from "./base/ids/id-generator.js";
import type { ConnectionId, NodeId, OperationId } from "./base/ids/ids.js";
import { MisuseError } from "./base/result.js";
import type { Revision } from "./base/revision.js";
import type { GraphReader } from "./data/model/reader.js";
import type { Endpoint } from "./data/model/records.js";
import {
  createNodeTypeRegistry,
  type NodeTypeRegistry,
} from "./data/node-types/registry.js";
import type { Patch } from "./data/patch/types.js";
import type { PatchValidator } from "./data/patch/validator.js";
import {
  createLocalAdapter,
  type LocalAdapterOptions,
} from "./edit/adapter/local-adapter.js";
import type { DocumentReplacement } from "./edit/adapter/replace-document.js";
import type {
  HistoryState,
  ModelAdapter,
  SubmitResult,
} from "./edit/adapter/types.js";
import { copyCapabilityDefaults } from "./edit/capabilities/defaults.js";
import { readOnlyRejection } from "./edit/capabilities/resolve.js";
import type {
  CapabilityDefaults,
  CapabilityPolicy,
} from "./edit/capabilities/types.js";
import { createCapabilityValidator } from "./edit/capabilities/validator.js";
import { type CommandApi, createCommandApi } from "./edit/commands/api.js";
import {
  type ConvenienceMethods,
  createConvenience,
} from "./edit/commands/convenience.js";
import {
  type ResolvedSizeLimits,
  resolveSizeLimits,
  type SizeLimitPolicy,
} from "./edit/commands/size-limits.js";
import type { EventHub } from "./edit/events/event-hub.js";
import { createDefaultConnectionPolicy } from "./edit/policy/default-policy.js";
import {
  type ConnectionDirection,
  type ConnectionDirectionPolicy,
  createDirectionReader,
} from "./edit/policy/direction-policy.js";
import { touchedBy } from "./edit/policy/touched-entities.js";
import type { ConnectionPolicy } from "./edit/policy/types.js";
import { createValidatedPolicy } from "./edit/policy/validated-policy.js";
import { createPolicyValidator } from "./edit/policy/validator.js";
import {
  createVerdictCache,
  type VerdictRequestOptions,
  type VerdictService,
} from "./edit/policy/verdict-cache.js";
import type {
  ConnectionValidator,
  VerdictProposal,
} from "./edit/policy/verdict-types.js";
import { createFragmentPlanners } from "./io/fragment/plan-paste.js";
import type {
  PayloadCodecRegistry,
  SnapshotLimits,
} from "./io/snapshot/snapshot-errors.js";

/** Model options that do not configure the adapter. */
export interface GraphModelSettings {
  /** Node types known to this model. Defaults to an empty registry. */
  readonly registry?: NodeTypeRegistry;
  /** Replaces the default connection policy. */
  readonly connectionPolicy?: ConnectionPolicy;
  /**
   * Which way each connection goes, worked out from the connection, its ports and their
   * nodes. Without it no connection has a direction.
   */
  readonly connectionDirection?: ConnectionDirectionPolicy;
  /**
   * Asks the app whether a connection plan is acceptable. The model keeps the
   * answers in a cache that its policy reads; `model.verdicts` is how they are requested.
   */
  readonly connectionValidator?: ConnectionValidator;
  /** How long to wait for the validator; there is no default. */
  readonly timeoutMs?: number;
  /** App layer of capability resolution. */
  readonly capabilityPolicy?: CapabilityPolicy;
  /**
   * Defaults for every node, below the type's and the record's, and `create: false` to
   * refuse creating nodes in the whole model (types with `creatable: true` excepted).
   */
  readonly capabilityDefaults?: CapabilityDefaults;
  /** Denies every edit while reads keep working. */
  readonly readOnly?: boolean;
  /** App refinement of node types' size limits, per node. */
  readonly sizeLimits?: SizeLimitPolicy;
  /** Codecs for non-JSON payloads in pasted and duplicated fragments. */
  readonly payloadCodecs?: PayloadCodecRegistry;
  /** Size limits for pasted fragments. Defaults to `DEFAULT_SNAPSHOT_LIMITS`. */
  readonly fragmentLimits?: Partial<SnapshotLimits>;
}

export interface GraphModelOptions
  extends LocalAdapterOptions,
    GraphModelSettings {}

export interface SubmitOptions {
  /** Human-readable description for the history entry. Defaults to "Edit". */
  readonly label?: string;
  /** `skip` applies the edit without a history entry. Defaults to `record`. */
  readonly history?: "record" | "skip";
  /** Defaults to a freshly minted ID. */
  readonly operationId?: OperationId;
  /**
   * The revision the patch was planned against; defaults to the current revision. Any
   * other value is rejected with `stale-revision` and nothing changes.
   */
  readonly baseRevision?: Revision;
}

export interface GraphModelCore {
  /** Synchronous read model; always reflects committed state. */
  readonly reader: GraphReader;
  readonly idGenerator: IdGenerator;
  /**
   * Apply a patch atomically. Outcomes: `accepted` (committed, the reader already shows
   * it), `rejected` (nothing changed; see `rejection`), or `queued` when called from inside
   * an event handler (applied after the current dispatch; await `settled`). Check
   * `status`: a queued result has no `ok`.
   */
  submit(patch: Patch, options?: SubmitOptions): SubmitResult;
  undo(): SubmitResult;
  redo(): SubmitResult;
  historyState(): HistoryState;
  on: EventHub["on"];
  addValidator(validator: PatchValidator): () => void;
  idCounters(): IdCounters;
  revision(): Revision;
  /**
   * Low-level whole-document replacement used by `loadSnapshot`. It checks its records
   * before changing anything and throws `MisuseError` for bad input or when called from
   * inside an event handler; app code should call `loadSnapshot`, which reports problems in
   * untrusted input as results instead.
   */
  replaceDocument(replacement: DocumentReplacement): Revision;
  /** Release handlers and history. Later calls (except `dispose`) throw `MisuseError`. */
  dispose(): void;
}

export interface GraphModel
  extends GraphModelCore,
    CommandApi,
    ConvenienceMethods {
  readonly registry: NodeTypeRegistry;
  /**
   * The verdicts of the connection validator, present when the model was created with a
   * `connectionValidator`. Every view on this model shares them.
   */
  readonly verdicts?: VerdictService;
  /**
   * Obtain the missing validator verdicts, normally the `missing` list of an `unverified`
   * result, and resolve once every one has settled, so the same command can be repeated.
   * Resolves at once for a model without a validator.
   */
  verifyConnections(
    proposals: readonly VerdictProposal[],
    options?: VerdictRequestOptions,
  ): Promise<void>;
  /** The codecs paste and duplicate use; copy should pass the same ones. */
  readonly payloadCodecs?: PayloadCodecRegistry;
  /** The fragment limits paste uses. */
  readonly fragmentLimits?: Partial<SnapshotLimits>;
  /**
   * The size limits resize commands check for a node: the library default,
   * the type's `sizeLimits`, then the app hook. `undefined` for an unknown node.
   */
  sizeLimits(id: NodeId): ResolvedSizeLimits | undefined;
  /**
   * Which way a connection goes, from the `connectionDirection` option; `undefined` for no
   * direction or an unknown connection. Never stored: worked out again only when the
   * connection, one of its ports or one of their nodes changes.
   */
  directionOf(connection: ConnectionId): ConnectionDirection | undefined;
  /** The direction a connection of `kind` between these ends would have, before it exists. */
  directionOfProposal(
    ends: readonly [Endpoint, Endpoint],
    kind: string,
  ): ConnectionDirection | undefined;
}

export function createGraphModel(options: GraphModelOptions = {}): GraphModel {
  return buildGraphModel(createLocalAdapter(options), options);
}

/**
 * The model facade over any adapter. The model owns the adapter from here on: its
 * validators are registered on it and `dispose` disposes it.
 */
export function buildGraphModel(
  adapter: ModelAdapter,
  options: GraphModelSettings = {},
): GraphModel {
  const registry = options.registry ?? createNodeTypeRegistry();
  const basePolicy =
    options.connectionPolicy ?? createDefaultConnectionPolicy();
  const cache = options.connectionValidator
    ? createVerdictCache({
        validator: options.connectionValidator,
        revision: () => adapter.revision(),
        ...(options.timeoutMs === undefined
          ? {}
          : { timeoutMs: options.timeoutMs }),
      })
    : undefined;
  const policy = cache ? createValidatedPolicy(basePolicy, cache) : basePolicy;
  // Cleared at commit, before any event or queued edit, so no stale verdict judges one.
  if (cache) {
    adapter.onCommit((notice) =>
      notice.kind === "change"
        ? cache.invalidate(touchedBy(notice.patch))
        : cache.reset(),
    );
  }
  const defaults = copyCapabilityDefaults(options.capabilityDefaults);
  const builtIn = [
    createCapabilityValidator({
      readOnly: () => options.readOnly === true,
      ...(options.capabilityPolicy ? { policy: options.capabilityPolicy } : {}),
      typeDefaults: (type) => registry.get(type)?.capabilities,
      modelDefaults: () => defaults,
    }),
    createPolicyValidator(policy),
  ];
  for (const validator of builtIn) adapter.addValidator(validator);
  const core = buildCore(adapter);
  const api = createCommandApi(
    {
      reader: adapter.reader,
      idGenerator: adapter.idGenerator,
      idCounters: () => adapter.planningIdCounters(),
      submit: (patch, o) => core.submit(patch, o),
      undo: () => adapter.undo(),
      redo: () => adapter.redo(),
      historyState: () => adapter.historyState(),
      mintOperationId: () => adapter.mintOperationId(),
      reportRejection: (id, rejection) =>
        adapter.reportRejection(id, rejection),
      nodeCreation: adapter.nodeCreation,
      delegate: (intent) => adapter.delegate(intent),
    },
    {
      registry,
      policy,
      validators: () => adapter.validators(),
      creationRejection: () =>
        options.readOnly === true ? readOnlyRejection() : undefined,
      ...(defaults?.create === undefined
        ? {}
        : { createDefault: defaults.create }),
      ...(options.sizeLimits ? { sizeLimits: options.sizeLimits } : {}),
      fragments: createFragmentPlanners({
        ...(options.payloadCodecs ? { codecs: options.payloadCodecs } : {}),
        ...(options.fragmentLimits ? { limits: options.fragmentLimits } : {}),
      }),
    },
  );
  const directions = createDirectionReader(
    adapter.reader,
    options.connectionDirection,
  );
  return {
    ...core,
    ...api,
    ...createConvenience(api),
    registry,
    directionOf: (id) => directions.of(id),
    directionOfProposal: (ends, kind) => directions.proposed(ends, kind),
    async verifyConnections(proposals, requestOptions) {
      if (!cache) return;
      await Promise.all(
        proposals.map((p) =>
          cache.request(
            {
              ends: p.ends,
              connectionKind: p.kind,
              ...(p.replacing === undefined ? {} : { replacing: p.replacing }),
              auxiliary: [],
            },
            requestOptions,
          ),
        ),
      );
    },
    dispose() {
      cache?.dispose();
      core.dispose();
    },
    ...(cache
      ? {
          verdicts: {
            lookup: cache.lookup,
            request: cache.request,
            cancel: cache.cancel,
            release: cache.release,
            forgetFailures: cache.forgetFailures,
            subscribe: cache.subscribe,
          },
        }
      : {}),
    sizeLimits(id) {
      const node = adapter.reader.getNode(id);
      return node
        ? resolveSizeLimits(node, registry, options.sizeLimits)
        : undefined;
    },
    ...(options.payloadCodecs ? { payloadCodecs: options.payloadCodecs } : {}),
    ...(options.fragmentLimits
      ? { fragmentLimits: options.fragmentLimits }
      : {}),
  };
}

function buildCore(adapter: ModelAdapter): GraphModelCore {
  return {
    reader: adapter.reader,
    idGenerator: adapter.idGenerator,
    submit(patch, o = {}) {
      if (
        typeof patch !== "object" ||
        patch === null ||
        !Array.isArray(patch.ops)
      ) {
        throw new MisuseError("submit expects a patch with an ops array");
      }
      return adapter.submit({
        operationId: o.operationId ?? adapter.mintOperationId(),
        baseRevision: o.baseRevision ?? adapter.revision(),
        patch,
        label: o.label ?? "Edit",
        history: o.history ?? "record",
        origin: "local",
      });
    },
    undo: () => adapter.undo(),
    redo: () => adapter.redo(),
    historyState: () => adapter.historyState(),
    on: (type, handler) => adapter.on(type, handler),
    addValidator: (validator) => adapter.addValidator(validator),
    idCounters: () => adapter.idCounters(),
    revision: () => adapter.revision(),
    replaceDocument: (replacement) => adapter.replaceDocument(replacement),
    dispose: () => adapter.dispose(),
  };
}
