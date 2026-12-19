// Headless graph model, commands, policies, and serialization.
// Must stay free of DOM, browser globals, and React.

export type { IdCounters, IdGenerator } from "./base/ids/id-generator.js";
export {
  createCounterIdGenerator,
  EMPTY_ID_COUNTERS,
} from "./base/ids/id-generator.js";
export type {
  ConnectionId,
  GroupId,
  IdKind,
  NodeId,
  OperationId,
  PortId,
} from "./base/ids/ids.js";
export {
  connectionId,
  groupId,
  isWellFormedId,
  nodeId,
  operationId,
  portId,
} from "./base/ids/ids.js";
export type { Rejection, RejectionCode, Result } from "./base/result.js";
export { err, MisuseError, ok, reject, rejectionOf } from "./base/result.js";
export type { Revision } from "./base/revision.js";
/** The port of a node with a given name, or undefined. */
export { findPort } from "./data/model/find-port.js";
export type { GraphStructureOptions } from "./data/model/graph-structure.js";
export type { MirrorAxis, ResizeFixed } from "./data/model/node-frame.js";
export { anchoredPosition } from "./data/model/node-frame.js";
export type { NodeStatus } from "./data/model/node-status.js";
export type { GraphReader } from "./data/model/reader.js";
export type {
  AttachmentLimit,
  CapabilityAction,
  CapabilityOverrides,
  ConnectionRecord,
  Endpoint,
  GroupRecord,
  NodeRecord,
  Payload,
  PortPlacement,
  PortRecord,
  RouteConstraint,
} from "./data/model/records.js";
export { translateConstraints } from "./data/model/route-constraints.js";
export type { GraphState } from "./data/model/state.js";
export {
  MAX_GROUP_TITLE_LENGTH,
  validateGroupRecord,
} from "./data/model/validate-group.js";
export {
  validateConnectionRecord,
  validateNodeRecord,
  validatePortRecord,
} from "./data/model/validate-records.js";
export type { QuarterTurns, Size, Vec2 } from "./data/model/values.js";
export type {
  NodeTypeDefinition,
  PortSpec,
  SizeLimits,
} from "./data/node-types/definition.js";
export type { UnknownTypeDiagnostic } from "./data/node-types/diagnostics.js";
export { findUnknownTypes } from "./data/node-types/diagnostics.js";
export type { NodeTypeRegistry } from "./data/node-types/registry.js";
export { createNodeTypeRegistry } from "./data/node-types/registry.js";
export { invertPatch } from "./data/patch/invert.js";
export type {
  AppliedPatch,
  ChangedIds,
  ChangeOrigin,
  ConnectionFieldChanges,
  EntityKind,
  FieldChange,
  GroupFieldChanges,
  NodeFieldChanges,
  Patch,
  PatchOp,
  PortFieldChanges,
} from "./data/patch/types.js";
export type {
  PatchValidator,
  ValidationContext,
} from "./data/patch/validator.js";
export type { DocumentReplacement } from "./edit/adapter/replace-document.js";
export type {
  Accepted,
  Deferred,
  HistoryState,
  ModelAdapter,
  Rejected,
  Submission,
  SubmitResult,
  UnknownOutcome,
} from "./edit/adapter/types.js";
export { resolveCapability } from "./edit/capabilities/resolve.js";
export type {
  CapabilityContext,
  CapabilityDefaults,
  CapabilityPolicy,
} from "./edit/capabilities/types.js";
export type {
  CommandApi,
  CommandEnvironment,
  CommandHost,
} from "./edit/commands/api.js";
export type { ConvenienceMethods } from "./edit/commands/convenience.js";
export type {
  ResolvedSizeLimits,
  SizeLimitPolicy,
} from "./edit/commands/size-limits.js";
export { DEFAULT_SIZE_LIMITS } from "./edit/commands/size-limits.js";
export type {
  Availability,
  ChoiceAlternative,
  Command,
  CommandKind,
  EntityIds,
  ExecuteResult,
  ExternalHandling,
  FragmentPlanners,
  Placement,
  PlanEffects,
  PlanResult,
  PortEdit,
} from "./edit/commands/types.js";
export type {
  ChangeEvent,
  ConflictEvent,
  FailureEvent,
  HistoryEvent,
  ModelEventMap,
  ModelEventType,
  ResetEvent,
  ResyncRequestedEvent,
  Unsubscribe,
} from "./edit/events/types.js";
export { decodeIntents } from "./edit/intents/decode.js";
export type { DelegatedIntent } from "./edit/intents/delegated-types.js";
export type { Intent, IntentKind } from "./edit/intents/intent-types.js";
export type { DefaultPolicyOptions } from "./edit/policy/default-policy.js";
/**
 * Default connection policy rules, checked in order: both ports exist and differ; the
 * types are equal, or the app's `compatible` rule accepts the pair (it replaces the type
 * check, and its reason becomes an `incompatible` rejection); no self-loop unless
 * `selfLoops`; no duplicate in either order unless `parallel`; each port's attachment
 * limit is respected (a port without a limit is unlimited). The policy never reads a
 * signature and keeps the proposed order of the ends. Cycles are allowed.
 */
export { createDefaultConnectionPolicy } from "./edit/policy/default-policy.js";
export type {
  ConnectionDirection,
  ConnectionDirectionPolicy,
  ConnectionNeighbours,
} from "./edit/policy/direction-policy.js";
/** A ready-made `kindOf`: the shared port type, or `default` when the types differ. */
export { kindFromSharedType } from "./edit/policy/kind-from-shared-type.js";
export type {
  ConnectionAlternative,
  ConnectionPlan,
  ConnectionPolicy,
  ConnectionProposal,
  PolicyOutcome,
} from "./edit/policy/types.js";
export type {
  VerdictLookup,
  VerdictRequestOptions,
  VerdictService,
} from "./edit/policy/verdict-cache.js";
export type { VerdictKey } from "./edit/policy/verdict-key.js";
export { verdictKey } from "./edit/policy/verdict-key.js";
export type {
  AbortSignalLike,
  ConnectionValidator,
  ConnectionVerdict,
  VerdictProposal,
  VerdictRequest,
  VerdictSignal,
} from "./edit/policy/verdict-types.js";
export type {
  GraphModel,
  GraphModelCore,
  GraphModelOptions,
  GraphModelSettings,
  SubmitOptions,
} from "./graph-model.js";
export { createGraphModel } from "./graph-model.js";
export * from "./io/fragment/index.js";
export * from "./io/snapshot/index.js";
export type {
  BackendAnswer,
  BackendHistoryRequest,
  CreationPlaceholder,
  PendingEdit,
  PendingEditState,
  QueuedSync,
  SyncAdapterBaseOptions,
  SyncCreationOptions,
  SyncHistoryOptions,
  SyncLogEntry,
  SyncOutcome,
  SyncResult,
  UnconfirmedIds,
} from "./io/sync/sync-types.js";
export * from "./space/geometry/index.js";
export * from "./space/routing/index.js";
export * from "./space/scene/index.js";
export * from "./space/spatial-index/index.js";
export type {
  SyncedModel,
  SyncedModelOptions,
} from "./synced-model.js";
export { createSyncedModel } from "./synced-model.js";
