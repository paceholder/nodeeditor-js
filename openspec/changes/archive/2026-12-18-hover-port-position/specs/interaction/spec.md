## MODIFIED Requirements

### Requirement: Hover event
The view SHALL raise a `"hover"` event through `view.on` when the entity under the pointer changes. The payload SHALL be plain data by stable IDs: the entity kind (node, port, connection), its IDs, and for a node or a port its screen rectangle in client coordinates (for a port, the bounding square of its capture circle), or a leave form when no entity is under the pointer. Detection SHALL reuse geometric picking and the spatial index, never pixel lookups. The event SHALL fire at most once per animation frame and only when the hovered entity changes. It SHALL NOT fire during a gesture (drag, marquee, pan, connection drag) and SHALL respect the level-of-detail rule that hides ports when zoomed out. A connection's hit member MAY be included when the picker already returns it. Delays (for example a one-second tooltip delay) and popover content stay in the app. The pointer moving over a control in overlay content, or over an overlay that keeps every press, SHALL NOT change the hover: it neither picks the entity beneath nor ends the current hover. Over the other parts of a `"controls"` overlay the hover SHALL follow the canvas beneath.

#### Scenario: Enter, move within, leave
- **WHEN** the pointer moves onto a node, moves within it, and then leaves it
- **THEN** exactly one enter event and one leave event are raised, none while moving within

#### Scenario: Node rectangle in the payload
- **WHEN** the pointer enters a node
- **THEN** the event carries the node's ID and its screen rectangle, so an app can place a popover without a second query

#### Scenario: Port rectangle in the payload
- **WHEN** the pointer enters a port
- **THEN** the event carries the node's and the port's IDs and the bounding square of the port's capture circle, centred on the anchor, so an app can place a popover at the port without a second query

#### Scenario: Overlay content does not change the hover
- **WHEN** a node is hovered and the pointer moves onto an overlay that keeps every press and sits over another node
- **THEN** the first node stays hovered, the other is not hovered, and no event is raised

#### Scenario: Node content hovers its node
- **WHEN** the pointer moves onto the padding of a `"controls"` overlay that sits over another node
- **THEN** that node becomes hovered

#### Scenario: Drag raises none
- **WHEN** the user drags a node across other nodes
- **THEN** no hover event is raised until the gesture ends, then one for the entity under the pointer

#### Scenario: Ports hidden when zoomed out
- **WHEN** the zoom is below the port-hiding threshold and the pointer is over a port anchor
- **THEN** the hover target is the node, not the port

#### Scenario: Burst of moves
- **WHEN** many pointer moves cross several nodes within one frame
- **THEN** at most one event is raised for that frame, for the final entity
