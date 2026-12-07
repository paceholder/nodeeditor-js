# Design

## Context

`planReconnect` builds a proposal with `replacing`, so the default policy ignores the old
connection. The connect tool already has the candidate search, evaluation states, pending
wait and cancellation set.

## Decisions

### D1. A separate tool, shared candidate code
The candidate search takes the evaluation function as a parameter, and the tool context has
`evaluateReconnect(connection, end, target)` with its own cache key, because a port pair
evaluates differently depending on which connection is replaced.

### D2. Grab zones, not grips
The zone is measured along the path (`grab-zone.ts`), so bent wires behave like straight
ones. One function answers the hover cue, the cursor and the press, so they agree.

### D3. Full ports
The connect tool declines a port at its limit, since the drop could only be refused. The
reconnect tool takes it when it holds exactly one wire. Only the port's limit is read; a
host policy is not asked at press time.

### D4. Tool order
Connect, route editing, reconnect, then selection and moving. Ports with room win, and route
editing of a selected wire keeps its press.

### D5. Cue painting
The zone is faded by laying the background colour over it on the interaction layer, which
keeps the wire's own style, dashes included. The scene is not repainted for hover; during
the drag the connection is hidden from the scene.

### D6. Involved entities
The connection, the fixed port and its node; while a verdict is awaited also the target port
and node.

## Risks / Trade-offs

- Refusing to start from a full port assumes the limit is what the host enforces.
- Touch has no hover, so it shows no cue before the press.
