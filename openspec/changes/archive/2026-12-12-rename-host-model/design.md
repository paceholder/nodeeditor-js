# Design

## Context

`createSnapshotModel` wraps the sync adapter (`src/core/io/sync/`). Its public names are
`SnapshotModel`, `SnapshotModelOptions`, `pushSnapshot`, `PushResult`, `PushOutcome`,
`QueuedPush` and three option types with the `Snapshot` prefix. The saved-file and JSON
names (`GraphSnapshot`, `loadSnapshot`, `exportSnapshot`, `SNAPSHOT_FORMAT`) describe a graph
as JSON and stay. See proposal.md for why.

## Goals / Non-Goals

**Goals:** names that say what a thing is; one word per idea; a mechanical rename that keeps
every test green.

**Non-Goals:** behaviour changes; the readers design (`reader`, `confirmedReader`); renaming the
`io/sync` folder or the adapter internals beyond the option types.

## Decisions

1. **`HostModel`, not `ExternalModel` or `RemoteModel`.** "Host" is already the word for the
   application embedding the library; "remote" wrongly suggests a network.
2. **`syncGraph`, not `setGraph` or `pushGraph`.** `set` reads as replace-all, and a replace
   already exists (`loadSnapshot`). `push` suggests a network and a direction the library does
   not own. `sync` matches the folder and says what happens.
3. **No deprecated aliases.** Pre-release, no consumers; aliases would double the public
   surface that a size check counts.
4. **Rename by one tool-assisted pass, then review.** The compiler and the public-surface
   check find misses; a grep for the old names must come back empty outside `docs/archive`
   and CHANGELOG history lines.
5. **File names follow the names**: `snapshot-model.ts` becomes `host-model.ts` with its test.

## Risks / Trade-offs

- Churn in about 120 places: mitigated by the type checker and a grep gate.
- The adapter's internal names still say "snapshot adapter" in places; left alone and noted
  in the glossary until a later cleanup.

## Open Questions

None.
