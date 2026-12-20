# Design

## Context

- `add-port-snapping` (not yet merged) gives the finder `findPortSnaps`, the `coincide` result
  `snaps` (the list of coinciding pairs) in `snapMove`'s result, and the move preview's `snaps`
  field. This change acts on those pairs and never searches for ports itself.
- The connect tool already has the pieces a pair needs: `connect-candidates.ts` and
  `connect-evaluation.ts` map a port pair to a target state through the connect planner
  (`PlanResult`) and the policy, including the asynchronous verdict service (verdict cache,
  `pending` state, `connection-rejected` event, the view lock).
- A gesture that needs time already exists: auto-pan keeps panning while the pointer rests near an
  edge, driven by `input/auto-pan-driver.ts` on the frame clock. The hold follows that pattern.
- The scene layer paints each connection through `paintConnections` in `scene-layer.ts`, one entry at
  a time, with the entry's endpoints known; a selected connection shows its selection mark.
- The old change `add-docking` designed the command, the involved-entity rules and the ring; its
  text is the starting point here, and the change is deleted (it stays in git history).

## Goals / Non-Goals

**Goals:** one deliberate way to connect by moving a node; the policy as the only source of
compatibility; one history entry; a tool that stays a pure state machine; one new idea for the user:
"hold it there until it confirms".

**Non-Goals:** connecting without moving, a wait mode, anything for the palette drop ghost, port roles.

## Decisions

### D1. The option and its dependence
`InteractionOptions.holdToConnect: HoldToConnectOptions | false`, default `false`; `HoldToConnectOptions`
is `{ confirmMs: 500 }`, nested defaults filled by `resolveInteractionOptions`. It acts on the `snaps` pairs
of port snapping, so with `portSnapping` off the tool takes no new code path. There is no
radius here: the zone belongs to port snapping.

### D2. Which pairs are evaluated
Every pair in `snaps` (the pairs coinciding at the snapped position) is evaluated by the policy
through the connect planner, at most eight (a node with more is not realistic; the rest only touch).
The evaluation is cached by signature within the gesture, as the verdict service caches across it.
A pair gets one of: accepted, pending, refused (with its reason). The confirmation is all or
nothing: one refused pair keeps every pair from confirming, because a refused pair would touch with
no wire and look like a joined one.

### D3. A state machine with an explicit confirmation
The move tool's drag state gains `hold`:
`none | holding { pairs, since, evaluations } | confirmed { pairs }`. The pure transition function
takes the pointer events it takes today plus a new `tick` event carrying the frame time.
`holding` becomes `confirmed` on a tick when `now - since >= confirmMs`, every pair has an answer
and every pair is accepted; the confirmed set is all the pairs. A change of the set of pairs
restarts the hold (`since` = the event's time); small pointer motion does not, because the pairs
are the same; leaving the port snapping zone resets to `none`. A verdict that arrives changes
`evaluations` through the existing verdict event, and a hold that has run its time confirms on that
event. With `confirmMs: 0` the event that creates the pair set confirms it. Tests drive time with
ticks.

### D4. Ticks come from a driver, only while needed
A `hold-driver.ts` in `interact/input/`, modelled on `auto-pan-driver.ts`, asks the frame clock for
a frame only while the tool reports a hold that is not yet confirmed (`needsTicks`), and sends
`tick` with the frame time. In `none` or `confirmed` it is idle, so a drag far from any port costs no
extra frames. Rejected: a `setTimeout` inside the tool (not testable by transitions and not tied to
the frame the user sees).

### D5. The commit
`moveAndConnect` is a core command: `{ moves: [{ node, position }], connects: ConnectCommandArgs[] }`,
planned with `planMoveNodes` and the connect planner on the staged result, merged into one patch
labelled "Move and connect", returning the first rejection, a choice or a pending outcome. Release in
`confirmed` plans it with all the pairs and submits it; any other state commits the plain move.
A choice-required outcome (there is no chooser in this gesture) commits the plain move. A snapped
position outside the world range is rejected by record validation, so the whole command is rejected
and the tool commits the plain move the snapping mode gives. A rejected combined plan commits the
plain move as well. The command goes through `execute` and `can` like any other, so every input
route follows the one policy.

### D6. Previews
The `snaps` pairs are already drawn by `add-port-snapping` as rings. This change gives each ring its
state: compatible, pending, refused with its reason, or confirmed, where confirmed is a colour and a
one-step size change of both port glyphs and pending keeps the non-colour cue (a hollow ring) of the
connect tool's target states, which the painter reuses. No animation, so nothing depends on reduced
motion.

### D7. The collapsed wire

Checked in `add-port-snapping` D9: the Bezier router draws an 11.5-unit sliver for coinciding facing ports
(the straight and orthogonal routers draw nothing with extent), so the skip below is by equal end
positions, never by path length.
`paintConnections` skips `painter.paint` for an entry whose two end positions are equal within half a
world unit (the snapped position is exact, so the tolerance only absorbs arithmetic), keeps the
selection mark, and draws a small joint mark at the anchor: a filled circle of the port radius in the
colour of the connection's kind (read from the same style lookup as the wire), so a joined pair
differs from two ports that only touch. A selected connection gets its selection ring around the
mark. The mark follows the level-of-detail rules of ports, so it is not drawn where ports are
hidden. The entry's path and bounds are
unchanged, so picking, the spatial index and routing see an ordinary connection and moving the nodes
apart brings the wire back at once. The overview painter applies the same skip. No port role or side is
read, so this does not depend on the roles idea. The first task reads what a zero-length connection
draws today before the rule is written.

### D8. Entities the gesture involves
While dragging, `involved(state)` lists the moved and locked nodes as today, never the other pairs'
nodes: a change to a target updates or drops the pair on the next frame instead of cancelling the
drag. While `confirmed`, the commit depends on the pairs, so `involved` adds their ports and the
nodes of the targets; the existing router rule then cancels the gesture when one of them is removed
or changed. The gesture's own commit never cancels it.

### D9. Suppression and groups
The suppression modifier turns port snapping, and so the hold, off for that gesture. Locked nodes do
not move and are not sources. A group move uses the moved nodes' ports as sources and other nodes'
ports as targets; all coinciding pairs count, as in D2.

### D10. Naming
The word "docking" is retired. The gesture is port snapping plus hold to connect; the command is
`moveAndConnect`; the history label is "Move and connect". The main spec `docking` is renamed
`hold-to-connect` after the change is archived, with its requirement titles reworded, as a plain
edit of that spec.

## Risks / Trade-offs

- A half second of waiting could annoy expert users → `confirmMs` is an option and `0` means at once;
  live testing sets the default.
- A host that streams local changes to a dragged node cancels the drag with `entity-changed` (the
  general rule); changes to the targets do not (D8).
- Skipping the wire by endpoint equality hides a connection whose ends coincide for any reason (hand
  placement, a loaded file) → that is the intended reading, and the joint mark and the selection ring
  keep it visible and selectable.
- Deleting `add-docking` loses its `connect` mode on purpose; it is in git history.

## Migration Plan

Additive and opt-in. Nothing changes for an app that does not turn it on, except that a connection
whose ends coincide is no longer drawn (a line of zero length was drawn before).

## Open Questions

- The default hold (500 ms) after live use.
