# Design

## Context

- `resolveCapability` (`src/core/edit/capabilities/resolve.ts`) takes the first layer with an
  opinion: read-only mode, host policy, record override, type default, library default
  (`{ resize: false }`).
- `CapabilityAction` (move, resize, rotate, mirror, edit, connect, disconnect, delete) is
  node-scoped: the host policy's `decide(action, node, graph)` and `can(action, nodeId)` both
  need a node.
- Creation is gated by `NodeTypeDefinition.creatable === false` in `planCreateNode` and in
  `checkFragmentTypes` (paste and duplicate), both before the delegation branch. A creation
  of a `creatable` type in delegated mode is therefore planned and sent to the host.
- Model settings (`GraphModelSettings`) are shared by the local model and the snapshot model.

## Decisions

### D1. `create` is not a node capability

A capability is a permission on an existing node. Creation has no node, and a record that
carries `create: false` is meaningless. So `CapabilityAction` does not change, records and
snapshots do not accept `create`, and the host policy does not see creation. The creation
switch is a model option field next to the default capabilities, read where creation is
planned. This deviates from the proposal's wording ("add `create` to the capability actions");
the effect for the host is the same: `capabilityDefaults: { resize: false, create: false }`.

### D2. One layer, one option

`capabilityDefaults?: CapabilityDefaults` where `CapabilityDefaults` is the per-node
overrides plus `create?: boolean`. `CapabilityContext` gains `modelDefaults()`;
`resolveCapability` reads it after the type default and before the library default. Nothing
else in resolution changes.

### D3. Precedence for creation

`creatable` on a type is the type's word and wins over the model's `create`: explicit
`true` allows, explicit `false` refuses (as today). Only a type that says nothing follows the
model switch. A host policy cannot veto creation (no node), which the guide states.

### D4. `readOnly` stays separate (recommended, owner to confirm)

The host asked whether `readOnly` should become the shortest form of this setting. It cannot:
read-only mode is the first layer and denies everything, including undo and redo, patches that
touch no node, and group and port edits; a default is the last layer and only fills gaps. A
model with `capabilityDefaults` that denies every node action would still allow undo and
group edits, which read-only does not. Keeping both is clearer. If the owner wants a shorter
spelling, `readOnly` could stay as it is and the guide could say "to deny everything, use
`readOnly`".

### D5. Rejection code

Creation refused by the model switch reuses `not-creatable` with a message that names the
model setting, so no rejection code is added.

## Risks

- A host that sets `create: false` and later wants a palette must register `creatable: true`
  on the palette's types; the guide has one example.
- `can` for creation commands: they already report through the plan, so the new rejection shows
  in menus without view changes. A browser test checks it.
