# Proposal

## Why

The kind of a connection decides its colour, width and dash (`typeOverrides` is keyed by kind).
A connection that the user draws gets the kind `default`, and nothing derives a kind from the
ports. In an editor with typed ports the natural kind of a wire is the type of its ports, so an
app that wants coloured wires has to set the kind itself, and until it does the wire has the
general colour. Many port types and one look for every wire must stay the default.

## What Changes

- The default policy takes an optional `kindOf(from, to)`. When the proposal names no kind, the
  policy asks it for the kind of the plan, with the two ports in the plan's orientation. Without
  the option the kind stays `default`, so existing graphs, files and themes do not change.
- The library ships `kindFromSharedType`, a plain function with that shape: the shared port type
  when both ports have the same `typeKey`, and `default` otherwise. An app writes
  `kindOf: kindFromSharedType` or its own rule.
- A policy written by the app already sets the kind in its plan; nothing changes for it.
- Colours stay in the theme, one entry per kind. Not in this change: a kind for the wire being
  drawn before a port gives a plan (it keeps the general colour until then), a default kind
  derived from the types, and connections between ports of different types.

## Capabilities

### Modified Capabilities

- `connection-policy`: the default policy can derive the kind of a connection from its ports.

## Impact

`src/core/edit/policy/default-policy.ts`, a new `src/core/edit/policy/kind-from-shared-type.ts`,
`src/core/index.ts`, `docs/guides/using-the-model.md`, `docs/guides/view.md`, `CHANGELOG.md`,
`openspec/backlog.md`.
