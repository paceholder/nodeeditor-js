# Proposal

## Why

Core already has the `reconnect` command, which moves one end of a connection and keeps its
ID, but no view gesture starts it, so users must delete and redraw a wire.

## What Changes

- Grab a connection near one of its ends (a quarter of its length, at least 24 CSS pixels) and
  drag that end to another port. No selection is needed. The middle of the wire is left alone.
- Hovering a grab zone fades it and shows a grab point; while dragging, the stored wire is
  hidden and a provisional wire follows the pointer.
- A full port no longer starts a new connection. With exactly one wire, dragging from the port
  pulls that wire off. This part applies with the tool off too: a full port then starts nothing.
- Option `reconnect: { onEmptyDrop: "cancel" | "delete" } | false`, off by default.
  `ReconnectOptions` is exported from `view`, `reconnectTool` from `view/advanced`.
- One gesture is one `reconnect` command and one history entry.

## History

A first version showed grips on a selected wire, with Alt to start a new wire from the port.
The owner tried it and rejected it: the selection step was unintuitive, the grips looked like
ports, and one press on a port meant two different things.

## Out of Scope

- Several connections at once, keyboard reconnection, and a chooser for a policy that offers
  alternatives (nothing is committed and the cue is shown).
- Detaching a selected orthogonal wire where route editing claims the press. The two gestures
  overlap there, which is open and tracked in the backlog.
- Resetting route pins on reconnect.
