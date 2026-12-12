# Proposal

## Why

The model a host owns is called a "snapshot model" and updated with `pushSnapshot`. Both names
describe how the host talks to it (it sends whole graphs), not what the model is, and
"push" suggests a network call although it is a plain function call in the page. Readers
(including the owner) found the names confusing, and the words model, graph, document and
snapshot are used loosely. The library is not released to users yet, so renaming is cheap now
and costly later.

## What Changes

One vocabulary, applied to the API and the docs:

- **model**: the object you work with (`createGraphModel`, `createHostModel`).
- **graph**: its content: nodes, ports, connections and groups.
- **document**: a saved file: a graph plus viewport and selection.
- **snapshot**: a graph written as JSON; used for the format and files only.

API renames, with no aliases kept (nobody depends on the old names):

| Now | After |
| --- | --- |
| `createSnapshotModel` | `createHostModel` |
| `SnapshotModel` | `HostModel` |
| `SnapshotModelOptions` | `HostModelOptions` |
| `pushSnapshot(snapshot, revision)` | `syncGraph(graph, revision)` |
| `PushResult`, `PushOutcome`, `QueuedPush` | `SyncResult`, `SyncOutcome`, `QueuedSync` |
| `SnapshotAdapterBaseOptions`, `SnapshotCreationOptions`, `SnapshotHistoryOptions` | `HostAdapterBaseOptions`, `HostCreationOptions`, `HostHistoryOptions` |

`syncGraph` keeps today's meaning: it makes the host's graph the confirmed state, replays
the edits that still wait, keeps history and selection, and ignores an older revision. It is
not a reset; `loadSnapshot` stays the call that replaces a document.

**BREAKING** for any code using the old names; listed in the CHANGELOG. The library is before 1.0.0, so
this ships in a minor version (0.5.0) without a compatibility layer.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `model-adapters`: the host-owned model has a name and a call that brings it up to date.

## Impact

`src/core` (about 120 mentions, most in tests; file names `snapshot-model.ts` and the sync
folder's option types), `src/view` and `src/react` tests that build a host-owned model,
`demos/`, `scripts/public-surface.test.ts` (names, not counts), `docs/guide-host-authority.md`
and the other guides that mention them, CHANGELOG. The `rework-documentation` change follows
this one so the docs are written once.
