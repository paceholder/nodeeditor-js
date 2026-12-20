# hold-to-connect Specification

## Purpose

Defines hold to connect: joining ports by dragging a node until its ports lie on another node's
ports and holding it there for a moment, as an opt-in, previewed, atomic edit that never merges
node identities or silently changes topology. It also defines how two connected ports on the same
point are drawn.

## Requirements

### Requirement: Hold to connect
With the option `holdToConnect` on and port snapping on, coinciding ports that the connection policy accepts, every coinciding pair when there are several, SHALL be confirmed after they have been held for the confirmation time, 400 ms by default and settable, where zero means at once. Confirmed pairs are joined for the rest of the drag. The confirmed state SHALL show as a change of colour and a one-step change of the port size. The outline the view draws around a held pair SHALL have the shape of the larger port and SHALL enclose both.

#### Scenario: The wait is visible
- **WHEN** an accepted pair is held and not confirmed yet
- **THEN** the outline around it fills clockwise until the confirmation; for a user who asks for reduced motion it is whole and still

#### Scenario: Ports with a shape of their own
- **WHEN** an accepted pair with a square port is held
- **THEN** the outline around it is a square and fills along its sides

#### Scenario: Confirmed after the hold
- **WHEN** a compatible pair has coincided for the confirmation time
- **THEN** the pair shows the confirmed state

#### Scenario: Immediate confirmation
- **WHEN** the confirmation time is zero and the node snaps to a compatible port
- **THEN** the pair is confirmed at once

#### Scenario: Without port snapping
- **WHEN** hold to connect is on and port snapping is off
- **THEN** no pair is held and nothing connects

### Requirement: Opt-in and suppressible per gesture
Hold to connect SHALL be opt-in, off by default, and suppressible per gesture by a modifier, which SHALL count from the moment it is pressed or released, also while the pointer rests. Moving near another node SHALL NOT change topology unless hold to connect is on and a pair is confirmed.

#### Scenario: Hold to connect off
- **WHEN** hold to connect is off and a node is dropped touching a compatible port
- **THEN** only the position changes

#### Scenario: Suppress with modifier
- **WHEN** hold to connect is on and the user holds the suppression modifier while dropping
- **THEN** no connection is created

#### Scenario: Modifier pressed while the pointer rests
- **WHEN** a pair is confirmed, the pointer rests, and the user presses the modifier and releases the pointer
- **THEN** no connection is created

### Requirement: Preview of held pairs
When hold to connect is on, a coinciding pair SHALL be previewed with the target state the connection policy gives it, as the hold to connect rule says. A pair the policy rejects SHALL show its reason and SHALL NOT be confirmed.

#### Scenario: Approach a compatible port
- **WHEN** a dragged node's port snaps to a compatible port
- **THEN** the snapped position and proposed connection are previewed

#### Scenario: Incompatible nearby port
- **WHEN** the nearest port is incompatible
- **THEN** a reason is shown and the drag is not captured by it

#### Scenario: Hysteresis
- **WHEN** the pointer jitters at the boundary between two candidates
- **THEN** the chosen candidate does not alternate between frames

### Requirement: Hold timing
The hold SHALL restart when the set of coinciding pairs changes, SHALL NOT restart on small pointer motion, and SHALL be lost when the node leaves the port snapping zone before the confirmation. A confirmation SHALL last until the drag ends.

#### Scenario: Small motion
- **WHEN** the pointer moves a few pixels inside the zone while the hold runs
- **THEN** the hold is not restarted

#### Scenario: Moved away too early
- **WHEN** the user moves out of the zone before the pair is confirmed and releases
- **THEN** no connection is created

#### Scenario: A different pair
- **WHEN** the node snaps to another port
- **THEN** the hold starts again for the new pair

### Requirement: Connect on release
The release SHALL connect every pair confirmed during the drag in the same patch and history entry as the move, also when the node has been moved away from the port since. While such a node is away from the port, the connection the release will make SHALL be drawn. A release of a drag that confirmed no pair SHALL only move the node and connect nothing.

#### Scenario: Release after the hold
- **WHEN** a compatible pair has been held for the confirmation time and the user releases
- **THEN** one patch moves the node and adds the connection, and one undo reverts both

#### Scenario: Pulled away after the confirmation
- **WHEN** a pair was confirmed and the user moves the node away without releasing and then releases
- **THEN** the wire is drawn while the node is moved, and one patch puts the node where it was released and adds the connection

#### Scenario: Escape after the confirmation
- **WHEN** a pair was confirmed and the user presses Escape
- **THEN** nothing is moved or connected

#### Scenario: Release before the hold
- **WHEN** the user releases while the pair is shown but not yet confirmed
- **THEN** the node ends at the snapped position and no connection is created

### Requirement: Atomic commit of the move and the connections
On release of a confirmed pair, the new position and the new connections SHALL commit as one patch and one history entry. A rejected or failed commit SHALL restore the prior state, and a snapped position outside the supported world range SHALL reject the whole commit and fall back to the plain move.

#### Scenario: Commit accepted
- **WHEN** the user releases on a confirmed pair
- **THEN** one patch moves the node and adds the connection, and one undo reverts both

#### Scenario: Commit rejected by the app
- **WHEN** the adapter rejects the combined plan
- **THEN** neither the position nor the connections change

#### Scenario: Out of range
- **WHEN** the snapped position would lie outside the supported world range
- **THEN** nothing is connected and the node moves to the position the snapping mode gives

### Requirement: Several confirmations in one drag
One drag MAY confirm pairs one after the other. Each new pair SHALL be judged together with those already confirmed, so that a port's limit counts them.

#### Scenario: Several nodes in one drag
- **WHEN** a node's ports are confirmed with one node and then, in the same drag, with another
- **THEN** the release makes both connections and one undo reverts them with the move

#### Scenario: Last place taken
- **WHEN** a confirmed pair takes the last place of a port and the same port is then put on another node's port
- **THEN** the second pair is rejected with its reason, and the release makes only the first connection

### Requirement: Connecting several pairs
When more than one pair of ports coincides at the snapped position, a pair SHALL be confirmed only if the policy accepts every coinciding pair, and then all of them SHALL be connected in the same patch and history entry. If any coinciding pair is rejected, no pair SHALL be confirmed or connected, each pair SHALL still show its own state with its reason, and a release SHALL only move the node. If planning the combined edit is rejected as a whole, only the move SHALL be committed.

#### Scenario: Both pairs compatible
- **WHEN** two ports of a node coincide with two ports of another node and the policy accepts both pairs
- **THEN** after the hold both connections are created in one history entry

#### Scenario: One pair rejected
- **WHEN** the policy accepts one coinciding pair and rejects the other
- **THEN** nothing is confirmed or connected, the rejected pair shows its reason, and a release only moves the node

#### Scenario: No pair compatible
- **WHEN** the policy rejects every coinciding pair
- **THEN** no pair is confirmed and the release only moves the node

### Requirement: Connected ports are no candidates
Two ports that are already connected to each other SHALL NOT count as a coinciding pair for hold to connect: putting them together SHALL show no message, add no connection and keep no other pair from being confirmed.

#### Scenario: Connected ports put together
- **WHEN** a node is moved so that its port lies on a port it is connected to
- **THEN** the wire is hidden, no message is shown, and a release only moves the node

#### Scenario: Another pair beside them
- **WHEN** one of two coinciding pairs is already connected and the policy accepts the other
- **THEN** the other pair is confirmed after the hold and connected on release

### Requirement: Hold to connect under pending validation
A pair whose policy outcome is pending SHALL be shown in the pending state, distinct from compatible, rejected and confirmed and not by colour alone, and SHALL NOT be confirmed. The pairs SHALL be confirmed when the hold has elapsed and every pair has been answered and accepted. A rejected, failed or timed-out verdict SHALL show the reason and raise `connection-rejected`. A verdict arriving after the gesture ended SHALL have no effect.

#### Scenario: Slow validator
- **WHEN** the hold has elapsed but a verdict is still pending
- **THEN** the pair stays pending, and releasing only moves the node

#### Scenario: Verdict arrives after the hold
- **WHEN** the validator accepts after the hold has elapsed
- **THEN** the pair becomes confirmed at once

#### Scenario: Rejected verdict
- **WHEN** the validator rejects a pending pair
- **THEN** the reason is shown, the pair is not connected, and `connection-rejected` is raised

### Requirement: Collapsed wire
A connection whose two ends coincide SHALL NOT be drawn as a wire, in every zoom and style, and SHALL stay in the model unchanged. A pointer SHALL find it at that point only, not along the route that is not drawn. In its place the view SHALL draw a joint mark at the anchor, the glyphs of the two ports filled in the colour of the connection's kind, so a connected pair looks different from two ports that only touch, and a selected connection SHALL show a selection outline around the mark, in the shape of the larger port. When the nodes are moved apart the wire SHALL be drawn again and the mark SHALL go.

#### Scenario: Joined ports draw a mark, not a wire
- **WHEN** two connected ports are at the same point
- **THEN** no wire is drawn, a joint mark is drawn at the anchor, and the connection is still in the model

#### Scenario: The app's own port glyph
- **WHEN** the two connected ports have a port glyph of the app's
- **THEN** the mark is drawn by that glyph, as connected and with the connection's colour as its port fill

#### Scenario: Touching ports draw no mark
- **WHEN** two ports at the same point have no connection
- **THEN** no joint mark is drawn

#### Scenario: A stored route that is not drawn
- **WHEN** the connection has a stored route that leads away from its ends and the pointer is on that route
- **THEN** the pointer does not find the connection

#### Scenario: Wire returns
- **WHEN** one of the two nodes is moved away
- **THEN** the wire is drawn between the ports with its stored route and the mark is gone

#### Scenario: Selected collapsed connection
- **WHEN** the connection with coincident ends is selected through the command API
- **THEN** the selection outline is drawn around the joint mark

### Requirement: Zero-length connections stay addressable
Connections with coincident anchors SHALL remain inspectable, selectable through an inspector or command, and undoable even though no wire is drawn.

#### Scenario: Select a connection without a wire
- **WHEN** a user selects such a connection through the command API
- **THEN** it is selected and can be deleted or inspected like any other connection

### Requirement: Moving joined nodes apart keeps the connection
Moving nodes whose connected ports lie on the same point apart SHALL keep their connection by default and reveal a visible route. Only an explicit permitted disconnect action SHALL remove it.

#### Scenario: Pull a joined node away
- **WHEN** one of the two nodes is dragged away from the other
- **THEN** the connection remains with the same ID and its path becomes visible
