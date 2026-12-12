# Spec Delta

## ADDED Requirements

### Requirement: Host-owned model naming

A model whose document a host owns SHALL be created with `createHostModel` and typed
`HostModel`. The host SHALL bring it up to date with `syncGraph(graph, revision)`, which
applies the graph as the confirmed state without resetting history or selection, and SHALL
ignore a graph older than the last one applied. `loadSnapshot` SHALL stay the call that
replaces a whole document.

#### Scenario: Syncing keeps history
- **WHEN** a host calls `syncGraph` with a newer graph while the model has history and a pending edit
- **THEN** the confirmed state is the new graph, the pending edit is replayed over it and history is kept

#### Scenario: An older graph is ignored
- **WHEN** a host calls `syncGraph` with a revision older than the last one applied
- **THEN** the call reports it as stale and the model is unchanged
