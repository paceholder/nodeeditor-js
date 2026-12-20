# Proposal

## Why

Port snapping (`add-port-snapping`) brings two ports together as a position and nothing more. A
schematic or wiring editor also wants the shortcut of joining them: dragging a component against
another and releasing, without a separate connect gesture. Connecting changes the document, so it
has to be deliberate and visible. The docking requirements in the specs describe this, but
nothing implements them, and the word "docking" has proved too general to keep straight. This
change implements them as an extension of port snapping and names them for what they do: hold to
connect.

## What Changes

- **An opt-in option.** `InteractionOptions.holdToConnect: HoldToConnectOptions | false`, default `false`;
  an object turns it on (`{ holdMs: 400 }`). It needs port snapping: it acts on the pairs of
  ports that coincide, so with `portSnapping` off it does nothing.
- **A hold confirms.** While a coinciding pair that the connection policy accepts is held in place for
  `holdMs` (default 400 ms, 0 means at once), it is confirmed, shown by a change of colour and a
  one-step change of the port size, with a ring that fills while it waits. Releasing while confirmed connects the pair in
  the same single history entry as the move (one `moveAndConnect` command; one undo reverts both).
  A confirmed pair stays joined for the rest of the drag, so the node can be pulled into place before
  the release. Releasing before confirmation only moves the node.
- **Several pairs, all or nothing.** When more than one pair of ports coincides, the hold confirms
  only if the policy accepts every pair, and then all of them connect in the same entry. If any coinciding
  pair is rejected, nothing confirms or connects: a rejected pair would otherwise touch with no wire,
  which looks the same as a joined pair once the wire of coincident ends is hidden.
- **Policy decides, asynchronous verdicts included.** Compatibility comes from the connection policy
  through the connect planner. A pending pair keeps the pending state and cannot be confirmed; a
  rejected one shows its reason. The hold absorbs the round trip, so there is no wait mode and no
  `onPendingRelease` option.
- **Time in the move tool.** The tool gets time as an input event from the frame scheduler, only while
  a hold is running, so it stays a pure state machine that tests drive with fake time.
- **The wire of coincident ends is not drawn; a joint mark takes its place.** The connection stays in the
  model, shows a small mark at the anchor in its kind's colour (so a joined pair differs from two
  ports that only touch), can be selected (a ring around the mark) and deleted, and the wire comes
  back when the nodes are moved apart. This needs no port roles: the scene layer skips a connection whose two ends coincide.
- **The main `docking` spec is restated** for this behaviour, and renamed `hold-to-connect` once the
  change is archived.

Requirements implemented: the docking candidate preview rule, the opt-in and suppressible docking
rule, the atomic dock commit rule, the rule that undocking preserves connections and the rule that
zero-length connections stay addressable (all refined here), and the hold to connect, hold timing,
connecting several pairs, hold to connect under pending validation and collapsed wire rules (new).
Relies on, unchanged: the rule that gestures yield to any change of their entities, the rule that
records stay inside the supported world range, the one committed edit per gesture rule and the one
policy for all input routes rule.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `docking`: the docking rules are restated for hold to connect, and five rules are added.

## What happens to `add-docking`

This change replaces `add-docking`, which is deleted (it stays in git history). The `snap` mode of that change is
port snapping (`add-port-snapping`). The `connect` mode (connecting without moving the node) is
dropped: the node always snaps. Its `wait` mode and `onPendingRelease` are replaced by the hold. What
carries over: the opt-in option, the atomic command (now `moveAndConnect`), ranking by distance and
facing with hysteresis, target states, the zero-length ring, undocking and the involved-entity rules.

## Out of Scope

- Merging node identities, inserting auxiliary nodes, creating a connection when an item from outside
  is dropped (it has no ports), and connecting without moving.
- Keyboard use, and connecting by a drop without the hold.
- Port roles and sides, and chains of components reading as one run (backlog).
- The asynchronous validator itself and endpoint reconnection (already in the specs and code).

## Dependencies

- Port snapping and the snapping modes, both merged.

## Impact

- `src/core/edit/commands/` (the `moveAndConnect` command), `src/view/interact/` (the hold in the move
  tool, a time event, a driver), `interaction-options.ts` (the option), a preview state and its painter,
  `scene-layer.ts` and the overview painter (skip coincident wires), the selected ring, docs and the
  demo.
- Public surface: `HoldToConnectOptions` is a type of the `view` entry, whose ceiling of
  exported names rises by one for it.
