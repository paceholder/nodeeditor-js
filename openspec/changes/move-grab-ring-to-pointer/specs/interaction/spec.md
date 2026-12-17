## MODIFIED Requirements

### Requirement: Endpoint reconnection gesture
With the reconnect tool enabled, a connection SHALL be grabbable only in a grab zone at each end: a quarter of its drawn length, measured along the path, and at least 24 CSS pixels; where the two zones would overlap, each stops at the middle and the exact middle belongs to the target end. No selection SHALL be needed. While the pointer is within 12 CSS pixels of a grab zone, away from every port and node, the view SHALL show a grab point on the path at the point nearest the pointer and fade the path from that point to the end's port, leaving the cursor as it is; the cue SHALL be gone when the gesture ends or the pointer leaves. A press there with no modifier, dragged past the drag threshold, SHALL start a reconnect of the zone's end. A press outside both zones SHALL NOT start one. The connection SHALL stay unchanged in the document and be hidden from the view while a provisional path from the fixed end follows the pointer and snaps to the nearest candidate port in the deterministic candidate order. Candidate ports SHALL show the target states of a new connection, evaluated by the policy with the connection being moved passed as replaced, so occupancy and duplicate checks ignore it. Releasing on a compatible port SHALL submit one `reconnect` command that keeps the connection ID, giving one history entry. Parallel connections SHALL be reconnectable independently. A press below the drag threshold SHALL behave as a click on the connection. A press that route editing claims on a selected connection SHALL stay with route editing.

#### Scenario: Reconnect to a valid port
- **WHEN** the user drags a connection near its target end and releases on a compatible, free port of another node
- **THEN** one `reconnect` command is submitted, the connection keeps its ID, its target is the new port, and one undo restores the old target

#### Scenario: Press in the middle
- **WHEN** the user presses a long connection halfway along it
- **THEN** no cue was shown there, no reconnect starts, and the press acts on the connection as without the tool

#### Scenario: Short connection
- **WHEN** a quarter of a connection is shorter than 24 CSS pixels on screen
- **THEN** its grab zones are 24 CSS pixels long, or reach to the middle if the connection is shorter than twice that

#### Scenario: Port occupied only by the moved connection
- **WHEN** the user drags the end of a connection back to the port it came from, whose limit is one
- **THEN** the port is shown as compatible, and releasing there submits nothing and leaves no cue behind

#### Scenario: Reconnect to an invalid port
- **WHEN** the user releases on an incompatible port
- **THEN** nothing is committed, the original connection is shown again, before release the port showed the incompatible state with the rejection's message, and the `connection-rejected` event carries the rejection

#### Scenario: Parallel connections
- **WHEN** two parallel connections join the same port pair and the user reconnects one of them
- **THEN** only that connection changes and both keep their IDs

## REMOVED Requirements

### Requirement: A ring at the end of the solid part of a wire that can be pulled off
**Reason**: The ring now marks the grab point under the pointer.
**Migration**: None; the cue has no options.

## ADDED Requirements

### Requirement: A grab point like a port on a wire that can be pulled off
While the grab cue of a connection is shown, the view SHALL draw one solid point in a port's shape and colours on the wire nearest the pointer, never smaller than the wire is wide, and SHALL fade the wire from there up to the edge of the port of the end that would come loose. The point SHALL be drawn solid whatever the wire's line style is, and it SHALL go away with the cue when the gesture ends or the pointer leaves.

#### Scenario: Point follows the pointer
- **WHEN** the pointer moves along a connection inside a grab zone
- **THEN** the point stays on the wire nearest the pointer, the wire is solid up to it and faded between it and the port, with nothing unfaded left beside the port

#### Scenario: Taken from a distance
- **WHEN** the pointer is 9 CSS pixels from a connection inside a grab zone
- **THEN** the cue is shown, and a drag from there pulls that end off

#### Scenario: Cue gone
- **WHEN** the gesture starts or the pointer leaves the zone
- **THEN** the point is gone with the rest of the cue
