# Proposal

## Why

A host whose backend has no call for resizing, or for creating a node from the canvas, can
turn resize off only by setting a capability on every node type, and block creation only with
`creatable: false` on every type. In delegated mode a creation gesture (paste, duplicate, a
create command) is still planned and sent to the host's callback, and the user sees an action
that then fails. Many embedders have fixed-size nodes, or a palette that is the only way to
add nodes; one model-wide default is simpler than the same flag on every type (host proposal
P1).

This does not stop a host from creating nodes itself: a host that owns the graph creates a
node in its backend and pushes the new snapshot, and the library takes no part. The gap is only
in the library's own creation gestures, which cannot be refused up front for the whole model.

## What Changes

- **A model option `capabilityDefaults`** (`{ resize?: boolean; move?: boolean; ... }`, the
  same shape as a node's `capabilities`, plus `create?: boolean`). It is the lowest layer of
  capability resolution, just above the library default: read-only mode, host policy, node
  override, type default, **model default**, library default. A type or a record that says
  something else still wins, as today.
- **`create` is a model-wide switch, not a per-node action.** A node does not exist before
  it is created, so `create` is not added to the per-node capability actions and a record
  cannot carry it. With `capabilityDefaults.create: false`, creation is refused up front
  with `not-creatable` for `createNode`, paste and duplicate, before any delegation, and
  the view's `can` and menus report it unavailable. A node type that sets `creatable: true`
  explicitly is the exception, as the type overrides the model default.
- **Same option for both adapters.** The option lives in the shared model settings, so the
  local model and the snapshot model take it alike.
- **`readOnly` stays a separate switch.** It overrides every layer and denies every patch
  (undo included), which a default cannot do. See the design.

Requirements implemented: two new requirements in `graph-model` (model-wide capability
defaults, refusing creation for a whole model).

## Impact

- `core`: one optional model option; one extra layer in `resolveCapability`; `planCreateNode`
  and the fragment type check read the creation switch. Possibly one name for the option's type
  (check `scripts/public-surface.test.ts`).
- `view`: none expected; menus and palettes already read `can`.
- Docs: `docs/guide-host-authority.md` (a host without resize or creation) and the graph model
  guide.
- Existing hosts: no change in behavior; without the option nothing differs.
