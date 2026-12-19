# Proposal

## Why

Two gaps make per-type and per-entity styling unreliable:

- A port's style is resolved from its own type and id only. A node type that sets its own fill or border still gets ports in the theme-wide colours, so a free port's inside shows the theme's fill on a node of another colour, and a port's default colour, "the node border", is not its node's border.
- One table, `typeOverrides`, holds node types, port types and connection kinds, and one table, `entityOverrides`, holds node, port and connection ids. A port type and a connection kind of the same name share one entry, and so would two entities of different kinds with the same id.

## What Changes

- **Breaking:** `typeOverrides` and `entityOverrides` are replaced by six tables, one per kind of key: `nodeTypeOverrides`, `portTypeOverrides`, `connectionKindOverrides`, `nodeOverrides`, `portOverrides`, `connectionOverrides`. Each merges per key as the two tables did.
- A port's style is the theme, then its node's type and node overrides, then its own type and port overrides. Derived values follow, so a port on an overridden node takes that node's border colour and its inside that node's fill.
- **Breaking:** `resolveStyle(theme, key)` is replaced by `resolveNodeStyle`, `resolvePortStyle` and `resolveConnectionStyle`, which take the record they style; `StyleKey` goes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `canvas-view`: "Theme tokens and overrides" no longer describes the tables; the new "Overrides by kind of key, a port after its node" does.

## Requirements

Refined: "Theme tokens and overrides" (canvas-view). Added: "Overrides by kind of key, a port after its node" (canvas-view).

Out of scope: a style key that a document or a view function gives a node or a wire and the theme maps to values (styling by data); behaviour values that are fixed in code (hover growth, reaction distances, callout size). Both are proposed separately.

## Impact

- Theme: the two tables become six; CSS is unaffected (override tables stay in code).
- Style resolution and every painter layer that resolves a style; the port layer and the connect answers resolve a port with its node.
- Demos and guides that use the old tables; the changelog.
