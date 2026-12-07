## ADDED Requirements

### Requirement: Endpoint reconnection gesture
With the reconnect tool enabled, a connection SHALL be grabbable only in a grab zone at each end: a quarter of its drawn length, measured along the path, and at least 24 CSS pixels; where the two zones would overlap, each stops at the middle and the exact middle belongs to the target end. No selection SHALL be needed. While the pointer is in a grab zone, away from every port and node, the view SHALL fade that whole zone, show a grab point on the path under the pointer and show a grab cursor; the faded part SHALL stay the same while the pointer moves within the zone, and the cue SHALL be gone when the gesture ends or the pointer leaves. A press there with no modifier, dragged past the drag threshold, SHALL start a reconnect of the zone's end. A press outside both zones SHALL NOT start one. The connection SHALL stay unchanged in the document and be hidden from the view while a provisional path from the fixed end follows the pointer and snaps to the nearest candidate port in the deterministic candidate order. Candidate ports SHALL show the target states of a new connection, evaluated by the policy with the connection being moved passed as replaced, so occupancy and duplicate checks ignore it. Releasing on a compatible port SHALL submit one `reconnect` command that keeps the connection ID, giving one history entry. Parallel connections SHALL be reconnectable independently. A press below the drag threshold SHALL behave as a click on the connection. A press that route editing claims on a selected connection SHALL stay with route editing.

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

### Requirement: A full port starts no new connection
A port that holds as many connections as its attachment limit SHALL NOT start a new connection by a drag, whether or not the reconnect tool is enabled. With the tool enabled, a full port that holds exactly one connection SHALL start a reconnect of that connection's end at the port, with the same preview, release and cancellation rules, and a click without a drag SHALL select the port's node. A full port that holds several connections, or none, SHALL start no reconnect. A port with room SHALL start a new connection.

#### Scenario: Pull from a full port
- **WHEN** the tool is enabled and the user drags from a port with a limit of one that has a connection
- **THEN** that connection's end comes off the port and follows the pointer, and no second connection is drawn

#### Scenario: Full port with several connections
- **WHEN** a port with a limit of two holds two connections and the user presses it
- **THEN** neither a new connection nor a reconnect starts

#### Scenario: Port with room
- **WHEN** the user drags from a port that has not reached its limit
- **THEN** a new connection is drawn from it

### Requirement: Reconnect release and cancellation
Releasing on empty space SHALL cancel the reconnect and keep the connection (the default), or delete the connection when the host option `onEmptyDrop` is `delete`; a delete SHALL be one history entry and subject to the delete capability. Escape, pointercancel, lost capture, window blur, a hidden or unmounted view, locking the view, a pointer move that arrives without the button that started the gesture, a context menu before the drag threshold and a second touch SHALL cancel it, and so SHALL any committed change, from any origin (local edit, undo, redo or external), that removes or changes an entity this gesture involves: the connection, its fixed end port and that port's node, and while a verdict is awaited also the target port and its node. The `gesture-cancelled` event SHALL name the reason (`entity-removed`, `external-change` or `entity-changed` for a change). The gesture's own commit SHALL NOT cancel it. A cancelled gesture SHALL discard the provisional path, show the connection again and submit nothing. A `reconnect` command rejected at commit SHALL leave the original connection unchanged and emit the rejection as a `connection-rejected` event. A policy choice outcome for the target SHALL commit nothing and show the choice-required cue. A connection that the capability model or the view lock forbids detaching SHALL show no cue and start no reconnect. The tool SHALL be off unless the host sets the option `reconnect` to an object; an empty object enables it with the defaults, and `reconnect: false` turns it off.

#### Scenario: Drop on empty space cancels
- **WHEN** the option is `cancel` and the user releases on empty space
- **THEN** no command is submitted and the connection keeps its original endpoints

#### Scenario: Drop on empty space deletes
- **WHEN** the option is `delete` and the user releases on empty space
- **THEN** the connection is deleted as one history entry and one undo restores it with its ID

#### Scenario: Escape during reconnect
- **WHEN** the user presses Escape while dragging an end
- **THEN** the provisional path is cleared, nothing is submitted, and the connection is shown with its original endpoints and ID

#### Scenario: Fixed end removed
- **WHEN** an external change removes the node holding the fixed end during the gesture
- **THEN** the gesture is cancelled with reason `entity-removed` and nothing is submitted

#### Scenario: Undo during a reconnect
- **WHEN** the user drags an end and an undo, run by the host while the drag lasts, changes the connection
- **THEN** the gesture is cancelled with reason `entity-changed`, nothing is submitted on release, and the connection keeps what the undo gave it

#### Scenario: Lost release
- **WHEN** the user drags an end and a mouse move arrives that reports no button held
- **THEN** the gesture is cancelled and the connection keeps its original endpoints

#### Scenario: Target filled before release
- **WHEN** another edit fills the chosen target's last free slot after the preview showed it compatible
- **THEN** the commit is rejected with code `capacity-exhausted` and the original connection is unchanged

#### Scenario: Off by default
- **WHEN** the host sets no `reconnect` option and the user drags a connection near its end
- **THEN** no cue is shown and no reconnect starts

#### Scenario: Detach not permitted
- **WHEN** the capability model forbids detaching the connection
- **THEN** no cue is shown over it and a drag near its end starts no reconnect
