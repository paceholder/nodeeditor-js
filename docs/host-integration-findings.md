# Findings from the first host integration

The host now runs a real schematic on `createSnapshotModel` (version 0.2.0). It owns the
document in a backend. Moves, deletes, connects, disconnects, rotates and mirrors reach the
backend, and undo and redo are the backend's.

Most of it worked as documented. This file lists what the host had to work around or could not
answer, as proposals. Each proposal is written so that it also makes sense for any other
host, not only this one. The owner decides which to take.

## 1. What worked

- One gesture is one submission. The host turned each submission into one backend request.
- Host history (`history: "host"`) and pushed snapshots restored deleted components and
  connections under their stored IDs.
- A client-named connection ID, accepted and kept by the host, needed no ID map.
- A failed or refused edit is rolled back with its message, and the failure event shows it.
- `readOnly`-style capabilities per node type removed the resize handles.

## 2. Proposals

### P1. A model-wide switch for edits the host cannot do

**Problem.** The host has no backend call for resize or for creating a node on the canvas.
Today it can turn resize off with a capability on each node type, and block creation with
`creatable: false` on each type. In delegated mode a creation gesture is still possible and
is only refused afterwards by the delegate. The user sees an action that then fails.

**Proposal.** One model option that sets default capabilities for every node, for example
`capabilities: { resize: false, create: false }`. It has the lowest precedence: node type
overrides it, and a record overrides the type, as today. Add `"create"` to the capability
actions so creation can be refused up front in the same way.

**Why it is general.** Many embedders have fixed-size nodes, or a palette that is the only
way to add nodes. A default is simpler than repeating the same flag on every type.

**Clarification.** This does not stop the host from creating nodes. A host that owns the
graph creates a node by calling its backend and then pushing the new snapshot into the
model; the library takes no part. The gap is only in the library's own creation gestures
(paste, duplicate, and the drop in P8), which cannot be refused up front for the whole
model. The host works without this change; it only improves feedback.

**Question.** Should `readOnly` stay a separate switch, or become the shortest form of the
same setting?

### P2. Themed tint for monochrome icons

**Problem.** The host's icons are SVGs drawn with `currentColor`. A canvas image cannot
inherit a colour, so the host replaces `currentColor` in the markup and keeps its own cache
key made of a content hash and the colour. A theme change then means rebuilding and
re-registering every asset.

**Proposal.** Let the asset service take an optional tint colour with the asset reference and
return the image for that pair, cached by the pair. The colour can come from a node style
field or a theme token, so a theme change invalidates by colour only.

**Why it is general.** Any icon set made of monochrome glyphs has the same need, and a
dark and light theme needs it twice.

**Question.** Is a tint part of an asset's identity in the library's cache, or is it a
painter concern applied after loading?

### P3. Corner coordinates for hosts that think in cards

**How the library works today.** A node's `position` is the world location of its body
centre, and `size` is the unrotated size. Rotation and mirroring turn the node about that
centre, so they never move `position`. This is the right core choice: the centre is the one
point that stays fixed under rotation, mirroring and anchored resize.

**Problem.** Many hosts, and most card-style editors with no rotation, think in the top-left
corner of the unrotated box, as the browser layout does. Each of them writes the same small
conversion (`centre = corner + size / 2`) on every read and write, and has to remember it in
every place.

**Proposal.** Keep the core centre-based. Export two pure helpers, one from corner to
centre and one back, both taking the unrotated size. They are rotation-free arithmetic. The
guide's section on positions should state the convention, and show that a corner of the
unrotated box is also stable under rotation, so a host may store either.

**Option for the owner.** A model-level setting for the position origin (`"center"` or
`"top-left"`, in the unrotated frame) would remove the conversion for such hosts entirely.
It touches the snapshot format, the commands and the intents, so it is a larger decision.
The helpers cover the need at low cost, and I would only take the setting if several hosts
ask for it.

**Note on the host.** The host has decided to store the centre, which is the library's own
convention, so it does not need these helpers. They remain useful for hosts that store a
corner. (Earlier thought: the host's backend stores the top-left of the *rotated* box, which
moves whenever a component is rotated. That is the awkward convention, not the library's.
The host will store the centre and an absolute rotation instead.)

### P3b. Snap the node's box, not its centre

**How the library works today.** With `gridStep` set, a move snaps the dragged node's
`position`, which is its centre, to the grid. The other selected nodes move by the same offset.

**Problem.** A node whose width is an odd number of grid cells has its edges on half
cells when its centre is on a whole cell. Nodes of different sizes then do not line up on
the grid, and a rotated non-square node lines up differently from the same node unrotated.
Users of schematic or card editors expect the edges to be on the grid.

**Proposal.** An option for what snaps: `"center"` (today's behaviour) or `"bounds"`, which
snaps the top-left of the node's displayed bounds (after rotation) and moves the centre by
the same offset. A host that wants the corner of a card on the grid sets `"bounds"`. Resize
already snaps a corner, so the two gestures would then agree.

**Why it is general.** Any editor with nodes of mixed sizes needs aligned edges, and it
holds with or without rotation.

### P4. A short label for a submission

**Problem.** The host keeps its own undo history and shows labels such as "Delete 7
components". The library already decodes a submission into intents. The host has to write
its own wording from the intents.

**Proposal.** A pure function that returns a short description from the decoded intents, for
example a kind and a count (`{ kind: "delete", count: 7 }`), so the host can phrase its own
label. It should return data, not display text, so the host controls the language.

**Why it is general.** Any host with its own history needs a name for each step.

### P5. What a host without revision tokens should do

**Problem.** Pushes are ordered by the host's own revision token. The host's read endpoint
returns no token. A push built from a read that started before an accepted edit and arrives
after it could show the old state until the next push.

**Question.** For a host without tokens, is the answer to push only after the last pending
edit has been settled, or does the library already re-apply pending edits over any push so
the old state never shows? If the second, please state it in the guide, with the case of an
edit accepted while a read is in flight. If the first, a recipe would help.

### P6. The recovery flow after an unknown answer

**Problem.** After an unknown answer or a timeout the library emits `resync-requested` and
waits for the host to push a fresh document and call `settle`. It is the least exercised
path, and the host has not wired it yet.

**Proposal.** A guide recipe with a complete host example (fetch, push, settle), and a test
in the reference host that drives it. If it takes more than a few lines, consider a helper
that takes a fetch function and does the sequence.

### P7. Turning the built-in clipboard off

**Problem.** A host that owns the clipboard, or cannot create nodes, removes the copy, cut,
paste and duplicate entries from the keymap. This is not enough. The view also listens to
the browser's `copy`, `cut` and `paste` events on its root, and these run the same commands.
In particular, cut runs delete, so with the key binding removed a Ctrl+X still deleted the
selection. The host had to stop those events in the capture phase on its own wrapper element.

**Proposal.** Make the keymap the single source of truth, or add an explicit switch. Either
the native events run only commands that still have a key binding, or `clipboard: false`
removes both the bindings and the event listeners. A way to disable any built-in command by
id would cover this and similar cases.

**Why it is general.** Embedders that own the clipboard, that have read-only or fixed
content, or that route copy and paste through their own commands all need to turn the
built-in behaviour off completely.

**Clarification: the host wants paste and duplicate, driven by its backend.** The host does
not want to lose these commands. It wants them to run like every other edit: the key press
reads the selected node and connection IDs, the host sends one request to its backend, the
backend creates the copies with new IDs and an offset, and the host pushes the new
snapshot. So the library's local paste is turned off, not the feature. What the host needs
from the library is small: the current selection (already available), and the key bindings
and native events for copy, paste and duplicate routed to a host command instead of the
built-in one. If the library offered a command that only reports "paste requested at this
point" to the host, without creating anything, the host would not need its own key
handling for it.

### P8. Dropping content from outside the canvas

**How it works today.** A host can already support a drop from a palette. It listens for
the pointer release, converts the position with `clientToWorld`, and creates the node
itself. This works and is simple. The library does not take part in the drag.

**Proposal (optional, a polish item).** A drop target that reports the pointer in world
coordinates while content is dragged over the view. It can draw a ghost of the node at the
position a drop would use, with the model's grid snapping, and on release it raises a
creation intent that the host accepts or refuses like any other edit. The host would no
longer need its own snapping or a creation path that bypasses the model.

**Why it is general.** Any editor with a palette or a file list as the source of new nodes
needs the same preview and snapping. It builds on the `"create"` capability from P1, so that
creation can be refused up front. Hosts that do not need a preview lose nothing.

**Question.** Should the drag source stay the host's concern (pointer events or native drag
and drop), with the library only receiving "an item is over the view at this point"?

## Library reply to the proposals

| Proposal | Library answer |
| -------- | -------------- |
| P1 default capabilities and `create` | Done on `main`. Model option `capabilityDefaults` (type `CapabilityDefaults`), for example `{ resize: false, create: false }`, works for `createGraphModel` and `createSnapshotModel`. It is the lowest layer above the library default: read-only, your `capabilityPolicy`, the node record and the node type each win over it. `create` is a model-wide switch, not a per-node capability: with `create: false`, create, paste and duplicate are refused with `not-creatable` before your `onDelegate` is called, no placeholder is shown, and the view shows those commands unavailable with that reason. A type with `creatable: true` is exempt. Nodes you add through a pushed snapshot are never refused. An unknown key or a non-boolean value throws when the model is created. `readOnly` stays a separate switch: it refuses every edit, undo and group edits included. |
| P2 icon tint | Done on `main`. `drawAsset(ref, rect, tint?)` caches by asset, colour and zoom bucket, and your resolver is called once per asset. In an SVG, `currentColor` takes the tint; a raster image ignores it. The image-symbol painter takes the colour from the new theme token `iconTint`, which can be set per theme, per node type (`typeOverrides`) or per node (`entityOverrides`), so a theme change swaps colours only. A tint must be a plain colour (`#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`, `hsl()`, `hsla()`); anything else, colour names included, draws the icon untinted. `status(ref, tint)` reports one tint; `retry` and `invalidate` cover all tints of an asset. |
| P3 corner helpers | Docs only. The guide will state the centre convention and that a corner of the unrotated box is also stable under rotation. No helpers and no origin setting until a second host asks. |
| P3b snap bounds | Done on `main`, with no option. A node move now snaps the top-left of the node's displayed bounds (after rotation) to the grid, and the centre snapping is removed: other editors (React Flow, QtNodes, tldraw, Excalidraw, draw.io) all snap the top-left, and the library has no consumers to keep. Only the dragged node is snapped; the others follow by the same offset. If a node's size is not a multiple of the grid step, its right and bottom edges are off the grid; size nodes in grid steps if you need them aligned. Keyboard nudging and resize are unchanged. |
| P4 submission label | Not added. `decodeIntents` already gives the host what it needs; the counts are one property of each intent. See "P4 answer" below. |
| P5 hosts without revision tokens | Answered below. |
| P6 recovery after an unknown answer | Accepted. A guide recipe and a test in the reference host. A helper only if the recipe needs more than a few lines. |
| P7 clipboard | Done, in the library's next release. Details below. |
| P8 drop from outside | Deferred. Keep creating the node in the host. It builds on P1, so it comes after it. The drag source stays the host's concern. |

Decision 4 of the identity proposal is recorded: the local connection policy stays
minimal and the host validator is the only judge.

### P4 answer

We looked at a helper that turns intents into `{ kind, count }`. It would only repeat what
each intent already carries: the number of nodes is `intent.nodes.length`, the connections
of a delete are `intent.connections.length`, and the operations of the catch-all are
`intent.ops.length`. Hosts would still read the intent for names and types. A helper adds
two public names to keep stable for a few lines of `switch`, so we did not add it.

Write the label in the host:

```ts
const intents = decodeIntents(submission, model.reader);
const first = intents[0];
if (first) {
  switch (first.kind) {
    case "move": case "resize": case "rotate": case "mirror":
      return t(`history.${first.kind}`, { count: first.nodes.length });
    case "delete":
      return t("history.delete", {
        count: first.nodes.length,
        connections: first.connections.length,
      });
    case "other":
      return t("history.edit", { count: first.ops.length });
    default: // create-node, connect, disconnect, reconnect
      return t(`history.${first.kind}`);
  }
}
```

Undo and redo are not in the intents: read `submission.origin` (`local`, `undo` or `redo`).
The submission's `label` is English text for the editor's own history; do not show it to
users. If a second host asks for a shared helper, we will add one then.

### P5 answer

The library already re-applies its own pending edits over any pushed snapshot, so an edit
that is still waiting for an answer never disappears. It does not cover an edit that was
already accepted: once accepted, it is no longer pending, so a push built from a read that
started before that acceptance shows the old state until the next push.

A host without revision tokens should therefore keep a counter that grows with every
accepted edit. A read remembers the counter when it starts. When the read ends, the host
pushes it only if the counter has not changed, and otherwise discards it and reads again.
The guide will say this.

### P7 answer

- Native `copy`, `cut` and `paste` events now run only commands that still have a key
  binding. An unbound Ctrl+X no longer deletes.
- A host takes over `copy`, `cut`, `paste` or `duplicate` by registering its own command
  under the built-in ID. The library then creates nothing.
- A command can read the pointer position (`CommandContext.pointer`), so "paste at this
  point" needs no extra event handling.
- Copy and paste stay on the system clipboard as JSON. There is no server-side copy buffer.
- Duplicate on a host-owned document is one request to the host: node IDs, connection IDs,
  group IDs and a small offset. The host sends them to its backend and pushes the new
  snapshot. A host on delegated creation now receives `duplicate` where it used to receive
  a fragment request.
- Still open from section 4: a dash per connection kind and fit on first content are
  planned in the host integration checks change.

## 3. Decision 4 of the identity proposal

Decision 4 asked whether to export the host's compatibility rules to the library's local
connection policy. The host's recommendation, which matches the library's, is to keep the
local policy minimal and let the host validator be the only judge. The host has not
confirmed this with its owner yet.

## 4. Still open from earlier

- A dash per connection kind in the theme.
- Fit on first content, for a document loaded after mount.

## 5. Not a library matter

These were found on the host side and are listed so nobody looks for them here:

- The host passed the snapshot as an untyped value. `GraphSnapshot` already exists, so the
  host will type it.
