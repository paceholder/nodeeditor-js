# Proposal

## Why

The first app that runs the editor found three places where drawing and checking a connection
disagree with what the user sees or with what the backend knows:

- A connection that is being drawn is always painted in the theme's general connection colour,
  while the finished connection is painted in the colour of its kind. The user sees the colour
  jump at release.
- A connection validator receives the plan of a connection (the two ports and the kind) but not
  the connection it would replace. When a wire end is dropped back on its own port, a backend
  that still holds the old wire calls the same pair a duplicate, and the validator cannot tell
  the two cases apart. The policy already receives the replaced connection; the validator does
  not.
- The cue that a wire end can be pulled off fades the zone next to that end. With a theme that
  draws wires dashed or thin the faded zone is hard to tell from the wire itself, so the cue
  depends on how the wire is drawn.

The selected connection is drawn as a wider plain line in the selection colour under the
normal line. It has no glow and no shadow. The guides do not say so yet.

## What Changes

- **Colour of the connection being drawn.** While a connection is drawn or reconnected, its
  line takes the colour of its kind, through the same per-kind theme values as a finished
  connection, whenever the kind is known: always for a reconnect, and for a new connection
  once the pointer is on a port that gives a plan. Until then it keeps the general colour.
- **The replaced connection in the validator's proposal.** The proposal handed to a validator
  carries an optional `replacing` with the ID of the connection a reconnect replaces. A
  validator can ignore that connection when it checks for duplicates and capacity, as the
  policy does. The verdict cache tells a reconnect from a new connection.
- **A clearer cue for pulling a wire end off.** The fade stays. A small ring in the wire's
  colour is added where the solid part ends and the faded zone starts, like a port left
  hanging in the air. The cue reads the same with a dashed or thin wire.
- **Words in the guides.** The view guide and the theming guide say that a selected connection
  is a plain outline in the selection colour.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `interaction`: the connection being drawn takes the colour of its kind; the grab cue adds a
  ring at the end of the solid part.
- `connection-policy`: the validator's proposal carries the replaced connection.
- `canvas-view`: the selected connection is a plain outline.

## Impact

- `src/core/edit/policy/` (the validator's proposal, the verdict key, the places that build a
  proposal).
- `src/view/render/paint/previews/` (the connect preview painter and the wire grab painter).
- `docs/guides/view.md` and `docs/guides/theming.md`; the CHANGELOG; `openspec/backlog.md`.
- Only a new optional field is added to a public type. No existing call changes, so this is a
  patch release.
