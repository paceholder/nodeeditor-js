# Design

## Context

Observed in the code:

- The connect preview painter (`render/paint/previews/connect-preview-painter.ts`) strokes the
  provisional line with `theme.connectionColor` and a fixed dash. A finished connection is
  painted through `resolveStyle(theme, { type: kind, id })`, which applies the per-kind and
  per-entity values.
- A connect preview has no kind of its own. The kind is known after the policy evaluated a
  candidate port: the accepted plan carries `connectionKind`. A reconnect has the kind of the
  connection that is moved.
- The wire grab cue (`render/paint/previews/wire-grab.ts`) fades the grab zone with a
  background-coloured stroke at 65 percent and draws a grab point under the pointer. The
  cue already knows `until`, the path parameter where the faded zone stops, and the wire's
  colour through `resolveStyle`.
- `VerdictProposal` has `from`, `to` and `kind`. `ConnectionProposal`, which the policy gets,
  already has `replacing`. The verdict cache key is made from the plan only
  (`verdict-key.ts`). The commit check (`proposalsAwaitingVerdict`) evaluates each stored
  connection with itself hidden, and names no replaced connection.
- A selected connection is drawn by `drawConnectionSelection` as a wider solid line.

## Decisions

### D1. The kind of the line being drawn

The preview takes the kind from what the tool already knows: the moved connection's kind for
a reconnect, and the `connectionKind` of the accepted plan for the candidate under the
pointer for a new connection. With none of these, the general colour stays. This is the
colour a finished connection would have, so the line does not change colour at release.

The first answer to the app said the colour comes from the start port's kind. A port has no
connection kind in the library, so the answer has to be corrected: the kind comes from the
plan, as above.

### D2. `replacing` in the validator's proposal

`VerdictProposal` gets an optional `replacing: ConnectionId`. It is set only when the
proposal comes from a reconnect, and is left out otherwise.

The verdict key gets the replaced connection as a part, because the answers differ: the same
two ports are a duplicate for a new connection and not for a reconnect of the wire that
already joins them.

The commit-time check evaluates a stored connection with itself hidden. For a stored
connection that came from a reconnect it must build the same key as the gesture did. Open
point for the first task: how the check knows that a connection was reconnected. If the patch
carries the old endpoints (an update of an existing connection), the check passes
`replacing` for update operations and nothing for additions. The task writes a test first;
if the patch does not say enough, the design is changed before code is written.

### D3. The ring of the grab cue

A ring is stroked at the path point of `until`, in the wire's colour, drawn with a solid
line, with a radius from the connection width (the grab point's radius is the lower bound,
so it stays visible on a thin wire) and a small background-coloured gap around it, like the
grab point. The fade and the grab point do not change. The ring is part of the same painter,
so the cue, the cursor and the press still agree, and it needs no new theme key.

### D4. Words

The selected connection needs no code change. `docs/guides/view.md` and
`docs/guides/theming.md` get one sentence each, and the delta spec states the rule.

## Risks

- D2 touches the verdict key. A wrong key would either ask the validator twice or reuse a
  verdict for the wrong case. The tests in the delta spec name both.
- The ring must not hide the fade on a short wire, where the zone reaches the middle. The
  ring is drawn only when the solid part is longer than the ring's size.

## Out of scope

A style key per connection or per node type, an icon tint per node type, and a reread of the
theme when a stylesheet finishes loading are in the backlog, not here.
