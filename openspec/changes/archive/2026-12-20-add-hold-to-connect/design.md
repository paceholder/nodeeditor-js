# Design

## Context

- Port snapping (merged) gives the finder, `coincidingPairs`, the list `snaps` in `snapMove`'s
  result, and the move preview's `snaps` field. This change acts on those pairs and never searches for ports itself.
- The connect tool already has the pieces a pair needs: `connect-candidates.ts` and
  `connect-evaluation.ts` map a port pair to a target state through the connect planner
  (`PlanResult`) and the policy, including the asynchronous verdict service (verdict cache,
  `pending` state, `connection-rejected` event, the view lock).
- A gesture that needs time already exists: auto-pan keeps panning while the pointer rests near an
  edge, driven by `input/auto-pan-driver.ts` on the frame clock. The hold follows that pattern.
- The scene layer paints each connection through `paintConnections` in `scene-layer.ts`, beneath
  the nodes, with each entry's endpoints known; a selected connection shows a wider line under it.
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
is `{ holdMs: 400 }`, nested defaults filled by `resolveInteractionOptions`. It acts on the `snaps` pairs
of port snapping, so with `portSnapping` off the tool takes no new code path. There is no
radius here: the zone belongs to port snapping.

### D2. Which pairs are evaluated
Every pair in `snaps` (the pairs coinciding at the snapped position) is evaluated by the policy
through the connect planner (`tools/pair-evaluation.ts`, which reuses the connect tool's
`evaluateConnection`). The plan had a cap of eight pairs; it was dropped, because the rule speaks of
every coinciding pair and an uncounted ninth could be a rejected one. The answers are kept in the drag
state and read again only when the pairs or the model's revision change, or an answer arrives.
A pair gets one of the connect tool's target states: compatible, pending, incompatible or occupied
(both "rejected" here, with the reason), or choice. The confirmation is all or nothing: one rejected
pair keeps every pair from confirming, because it would touch with no wire and look like a joined one.
Two ports already connected to each other are no pair (`alreadyConnected`): there is nothing to join,
and the default policy's "duplicate" would read as an error. A pair that is accepted alone is also
planned together with the accepted ones before it and those the drag has joined, so the last place of a
port is not promised twice.

### D3. A state machine with an explicit confirmation
The move tool's drag state gains `hold` (`tools/hold-to-connect.ts`):
`none | holding { pairs, since, now } | confirmed { pairs, since, now }`. The pure `advanceHold` takes
the evaluated pairs and the time. The tool gets a new `tick` input carrying the frame time.
A confirmed hold hands its pairs to the drag's `joined` list and is over; `joined` pairs stay until the
drag ends, wherever the node goes, and one drag can collect several. Touch, wait, pull into place is one
movement, so a connection made by it must not need a second gesture.
`holding` becomes `confirmed` when `now - since >= holdMs` and every pair is accepted, on a tick, a
pointer move or an answer; the confirmed set is all the pairs. A change of the set of pairs
restarts the hold (`since` = the event's time); small pointer motion does not, because the pairs
are the same; leaving the port snapping zone resets to `none`. A verdict that arrives re-evaluates
the pairs through the existing verdict input, which carries no time, so it uses the last time seen.
With `holdMs: 0` the event that creates the pair set confirms it. Tests drive time with ticks.

The verdict service is asked about each pair by itself, through one `request-verdicts` effect, so
each pair shows its own state; the connect tool's single-pair effect is unchanged. A pending pair
whose answer is a rejection raises `connection-rejected` once.

The drag logic moved out of `select-move-tool.ts` into `move-drag.ts` and `move-release.ts`.

### D4. Ticks come from a driver, only while needed
`interact/input/hold-driver.ts`, modelled on the auto-pan driver, asks the frame clock for a frame
only while the active tool's optional `needsTicks(state)` is true, and sends `tick` with the frame
time. The move tool needs ticks while `holding`, pending and rejected pairs included, because the
tick is also where a change of the target is noticed (D8); such a tick compares the model's revision
and repaints nothing unless something changed. In `none` or `confirmed` the driver is idle, so a drag
far from any port costs no extra frames. Rejected: a `setTimeout` inside the tool (not testable by
transitions and not tied to the frame the user sees).

### D5. The commit
`moveAndConnect` is a core command: `{ moves, membership?, connects: { ends, connectionKind?, choice? }[] }`,
planned with `planMoveNodes` and the connect planner on the staged result, merged into one patch
labelled "Move and connect", returning the first rejection, else a choice, else a pending outcome with
everything that is missing. `membership` is the one of `moveNodes`: a node can be dropped into a group
and connected in the same entry. Like `setRoute` and `paste` the command has no convenience method.

A release with `joined` pairs plans it with all of them through the new `plan(command)` of the tool
context and submits it when the plan is ready, also when the node ends where it started. Any other
state, and any other outcome of the plan (rejected, choice, pending), commits the plain move to the
snapped position; when that one is outside the world range, the move where the snapping mode alone
puts the node. A drag that confirmed nothing behaves exactly as without the option.
A backend that rejects the submitted command changes neither the position nor the connections: the
fallback is for planning, before anything is sent. The command goes through `execute` and `can` like
any other, so every input route follows the one policy.

### D6. Previews
The preview carries `held` (the waiting pairs with their evaluations) and `joined` (the confirmed ones,
each with whether its ports touch now); `snaps` keeps the other coinciding points. The wires of joined
pairs are drawn with the ghost wires of the moved nodes (`previews/joined-wires.ts`), in the kind the
policy planned and with the decorations of a proposal. The connect tool draws no badges or target rings today: a port
answers by its size and outline, and words go into a callout. `previews/held-pairs.ts` uses the same
means: accepted is the ring of port snapping; pending a dashed ring with the callout "Checking…";
rejected a ring in the error colour with "Can't connect" and the reason; choice a ring with its
callout; confirmed both port glyphs drawn as connected, in the selection colour and one step
(1.4 times) larger, inside a larger ring. The glyphs come from `grown-port.ts`, taken out of the connect
tool's painter, so an app's own glyph is used. Several callouts are stacked so that each stays
readable, and the same words are said once. The rings are
outlines in the shape of the larger of the two ports (`pair-outline.ts`), as for snapped ports.
While time is all a hold waits for, the ring fills clockwise over a faint whole one, drawn on the ticks the hold gets anyway; with reduced motion it is
still, and a rejected or unanswered pair shows no progress, since waiting would not join it.

### D7. The collapsed wire
What was drawn before (task 1.1): the painter was called for every connection, coinciding ends
included. The straight and orthogonal routers give it a path without extent, of which the painters draw a
dot; the Bezier router gives facing ports a path more than five units across, a sliver. So the rule
is by equal end positions, never by path length, and nothing beyond it is needed (no roles or sides).

`render/paint/collapsed-wire.ts` splits the visible connections into wires and joined ones (ends equal
within half a world unit; the snapped position is exact, so the tolerance only absorbs arithmetic).
The scene layer gives only the wires to `paintConnections` and to the overview painter, so neither
needs a rule of its own. The joint mark is the glyphs of the two ports, drawn again as connected with
the colour of the connection's kind (read from the same style lookup as the wire) as their port fill,
so an app's own glyph keeps its shape; a round dot of the view's own would not fit it. It is drawn
right after the upper of the two nodes: wires are painted beneath nodes, where the ports would
cover the mark, while a node stacked above both still covers it. A selected connection gets a ring in the selection colour
around the mark. The mark is not drawn where ports are hidden; the ring is, so a selection shows at
every zoom. Decorations and route handles sit on the wire and are not drawn without one.
The entry's path and bounds are unchanged, so the spatial index and routing see an ordinary
connection; picking finds it at its ends only (`endsCoincide`), because a stored route can lead far
away from them and must not take a press where nothing is drawn. Moving the nodes apart brings the wire back at once.

### D8. Entities the gesture involves
While dragging, `involved(state)` lists the moved and locked nodes as today, never the other pairs'
nodes: a change to a target of a waiting pair updates or drops it on the next tick or move instead of cancelling the
drag. The commit depends on the `joined` pairs, so `involved` adds their ports and the
nodes of the targets; the existing router rule then cancels the gesture when one of them is removed
or changed. The gesture's own commit never cancels it.

### D9. Suppression and groups
The suppression modifier turns port snapping, and so the hold, off while it is down; a release with it
down connects nothing, joined pairs included, which is the way to drop them and keep the move. Locked nodes do
not move and are not sources. A group move uses the moved nodes' ports as sources and other nodes'
ports as targets; all coinciding pairs count, as in D2.

### D10. Naming
The word "docking" is retired. The gesture is port snapping plus hold to connect; the command is
`moveAndConnect`; the history label is "Move and connect". The main spec `docking` is renamed
`hold-to-connect` when the change is archived, with its requirement titles reworded, as a plain
edit of that spec.

## Risks / Trade-offs

- Waiting could annoy expert users → the default is 400 ms, set after live use (500 ms felt slow), and
  `holdMs` is an option. With `0` a drag joins every accepted port it snaps to on its way.
- A pair joined by mistake stays joined → Escape drops the drag, the suppression modifier drops the
  connections, and one undo reverts both.
- A backend that streams local changes to a dragged node cancels the drag with `entity-changed` (the
  general rule); changes to the targets do not (D8).
- Skipping the wire by endpoint equality hides a connection whose ends coincide for any reason (hand
  placement, a loaded file) → that is the intended reading, and the joint mark and the selection ring
  keep it visible and selectable.
- Deleting `add-docking` loses its `connect` mode on purpose; it is in git history.

## Migration Plan

Additive and opt-in. Nothing changes for an app that does not turn it on, except that a connection
whose ends coincide is no longer drawn (a dot or a sliver was drawn before).

## Open Questions

- The candidate preview rule says an incompatible port does not capture the drag; port snapping, by its
  own rule, pulls onto any port whatever the policy says. Built as: it snaps, shows the reason, and never
  confirms. Which of the two wordings should change.
