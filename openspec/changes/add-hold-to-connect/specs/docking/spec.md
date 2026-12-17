# Spec Delta

## ADDED Requirements

### Requirement: Hold to connect
With the option `holdToConnect` on and port snapping on, coinciding ports that the connection policy accepts, every coinciding pair when there are several, SHALL be confirmed after they have been held for the confirmation time, 500 ms by default and settable, where zero means at once. The confirmed state SHALL show as a change of colour and a one-step change of the port size, without animation.

#### Scenario: Confirmed after the hold
- **WHEN** a compatible pair has coincided for the confirmation time
- **THEN** the pair shows the confirmed state

#### Scenario: Immediate confirmation
- **WHEN** the confirmation time is zero and the node snaps to a compatible port
- **THEN** the pair is confirmed at once

#### Scenario: Without port snapping
- **WHEN** hold to connect is on and port snapping is off
- **THEN** no pair is held and nothing connects

### Requirement: Connect on release
Releasing while a pair is confirmed SHALL connect it in the same patch and history entry as the move. Releasing at any other time, before the hold has elapsed or after moving away, SHALL only move the node and connect nothing.

#### Scenario: Release after the hold
- **WHEN** a compatible pair has been held for the confirmation time and the user releases
- **THEN** one patch moves the node and adds the connection, and one undo reverts both

#### Scenario: Release before the hold
- **WHEN** the user releases while the pair is shown but not yet confirmed
- **THEN** the node ends at the snapped position and no connection is created

### Requirement: Hold timing
The hold SHALL restart when the set of coinciding pairs changes, SHALL NOT restart on small pointer motion, and SHALL be lost when the node leaves the port snapping zone. A confirmation SHALL be lost when its pair is lost.

#### Scenario: Small motion
- **WHEN** the pointer moves a few pixels inside the zone while the hold runs
- **THEN** the hold is not restarted

#### Scenario: Moved away
- **WHEN** a pair was confirmed and the user moves out of the zone and releases
- **THEN** no connection is created

#### Scenario: A different pair
- **WHEN** the node snaps to another port
- **THEN** the hold starts again for the new pair

### Requirement: Connecting several pairs
When more than one pair of ports coincides at the snapped position, a pair SHALL be confirmed only if the policy accepts every coinciding pair, and then all of them SHALL be connected in the same patch and history entry. If any coinciding pair is refused, no pair SHALL be confirmed or connected, each pair SHALL still show its own state with its reason, and a release SHALL only move the node. If planning the combined edit is rejected as a whole, only the move SHALL be committed.

#### Scenario: Both pairs compatible
- **WHEN** two ports of a node coincide with two ports of another node and the policy accepts both pairs
- **THEN** after the hold both connections are created in one history entry

#### Scenario: One pair refused
- **WHEN** the policy accepts one coinciding pair and refuses the other
- **THEN** nothing is confirmed or connected, the refused pair shows its reason, and a release only moves the node

#### Scenario: No pair compatible
- **WHEN** the policy refuses every coinciding pair
- **THEN** no pair is confirmed and the release only moves the node

### Requirement: Hold to connect under pending validation
A pair whose policy outcome is pending SHALL be shown in the pending state, distinct from compatible, refused and confirmed and not by colour alone, and SHALL NOT be confirmed. The pairs SHALL be confirmed when the hold has elapsed and every pair has been answered and accepted. A rejected, failed or timed-out verdict SHALL show the reason and raise `connection-rejected`. A verdict arriving after the gesture ended SHALL have no effect.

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
A connection whose two ends coincide SHALL NOT be drawn as a wire, in every zoom and style, and SHALL stay in the model unchanged. In its place the view SHALL draw a small joint mark at the anchor in the colour of the connection's kind, so a connected pair looks different from two ports that only touch, and a selected connection SHALL show its selection ring around the mark. When the nodes are moved apart the wire SHALL be drawn again and the mark SHALL go.

#### Scenario: Joined ports draw a mark, not a wire
- **WHEN** two connected ports are at the same point
- **THEN** no wire is drawn, a joint mark is drawn at the anchor, and the connection is still in the model

#### Scenario: Touching ports draw no mark
- **WHEN** two ports at the same point have no connection
- **THEN** no joint mark is drawn

#### Scenario: Wire returns
- **WHEN** one of the two nodes is moved away
- **THEN** the wire is drawn between the ports with its stored route and the mark is gone

#### Scenario: Selected collapsed connection
- **WHEN** the connection with coincident ends is selected through the command API
- **THEN** the selection ring is drawn around the joint mark

## MODIFIED Requirements

### Requirement: Docking candidate preview
When hold to connect is on, a coinciding pair SHALL be previewed with the target state the connection policy gives it, as the hold to connect rule says. A pair the policy refuses SHALL show its reason and SHALL NOT be confirmed.

#### Scenario: Approach a compatible port
- **WHEN** a dragged node's port snaps to a compatible port
- **THEN** the snapped position and proposed binding are previewed

#### Scenario: Incompatible nearby port
- **WHEN** the nearest port is incompatible
- **THEN** a reason is shown and the drag is not captured by it

#### Scenario: Hysteresis
- **WHEN** the pointer jitters at the boundary between two candidates
- **THEN** the chosen candidate does not alternate between frames

### Requirement: Opt-in and suppressible docking
Hold to connect SHALL be opt-in, off by default, and suppressible per gesture by a modifier. Moving near another node SHALL NOT change topology unless hold to connect is on and a pair is confirmed.

#### Scenario: Docking disabled
- **WHEN** hold to connect is off and a node is dropped touching a compatible port
- **THEN** only the position changes

#### Scenario: Suppress with modifier
- **WHEN** hold to connect is on and the user holds the suppression modifier while dropping
- **THEN** no binding is created

### Requirement: Atomic dock commit
On release of a confirmed pair, the snapped position and the new bindings SHALL commit as one patch and one history entry. A rejected or failed commit SHALL restore the prior state, and a snapped position outside the supported world range SHALL reject the whole commit and fall back to the plain move.

#### Scenario: Dock accepted
- **WHEN** the user releases on a confirmed pair
- **THEN** one patch moves the node and adds the connection, and one undo reverts both

#### Scenario: Dock rejected by app
- **WHEN** the adapter rejects the combined plan
- **THEN** neither the position nor the binding changes

#### Scenario: Out of range
- **WHEN** the snapped position would lie outside the supported world range
- **THEN** nothing is connected and the node moves to the position the snapping mode gives

### Requirement: Zero-length connections stay addressable
Connections with coincident anchors SHALL remain inspectable, selectable through an inspector or command, and undoable even though no wire is drawn.

#### Scenario: Select a docked connection
- **WHEN** a user selects a docked connection through the command API
- **THEN** it is selected and can be deleted or inspected like any other connection
