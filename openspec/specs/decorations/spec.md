# decorations Specification

## Purpose

Lets an app add looks to nodes and connections (a status border, an arrow at the head of a wire,
a mark at a port) from what the model says, without changing painters, and gives every connection
a direction worked out from the model.

## Requirements

### Requirement: Decorations come from a decoration policy
A decoration is a look the app chooses for a node or a connection. Each view SHALL take a decoration policy that returns, for one node or connection, a list of decorations, each naming a decoration painter, an anchor and data. A view without one SHALL use the default policy. Decorations SHALL never be stored in the model, and two views of one model MAY decorate it differently.

#### Scenario: Two views, two policies
- **WHEN** one model is shown in two views and only the first view's policy adds a mark to a node
- **THEN** the first view draws the mark, the second does not, and the model and its history are unchanged

#### Scenario: Saved document holds no decorations
- **WHEN** a decorated document is saved
- **THEN** the snapshot holds no decoration data

### Requirement: Library mechanics are not decorations
Selection, the padlock of a node a drag cannot move, the mark of a failed painter, the reconnect cue, the point at a dragged wire end and hover SHALL be drawn by the library whatever the decoration policy returns. A decoration policy SHALL NOT be able to remove them.

#### Scenario: Empty policy keeps selection
- **WHEN** a view's decoration policy returns no decorations and the user selects a node and a connection
- **THEN** both are drawn as selected

### Requirement: A decoration policy reads only the first neighbours
For a connection the decoration policy SHALL be given the connection, its two ports, their two nodes and its direction; for a node, the node, its ports and the connections on those ports. A view SHALL ask the policy again for an entity only when one of these changes or the app invalidates it, and SHALL NOT ask again for unrelated changes.

#### Scenario: Unrelated change
- **WHEN** a node that shares no connection with a decorated connection is moved
- **THEN** the policy is not asked again about that connection

#### Scenario: Port signature change
- **WHEN** the signature of a port changes
- **THEN** the policy is asked again about the port's node and about every connection on that port

### Requirement: Decorations from data outside the model
A view SHALL let the app invalidate the decorations of given nodes and connections, so a policy that reads the app's own state (a running computation, live values) is asked again and the result repainted, without any change to the model.

#### Scenario: Progress outside the model
- **WHEN** the app's progress for a node changes and the app invalidates that node
- **THEN** the policy is asked again about that node, the new look is drawn, and no patch or history entry is made

### Requirement: Node anchors
A node decoration SHALL attach to one of the node's anchors: a corner or the middle of an edge, a few pixels inside the body; the node's outline as a whole; or one of the node's ports. Anchors SHALL follow the node when it moves, rotates, mirrors or resizes.

#### Scenario: Rotated node
- **WHEN** a node with a decoration at its top-right anchor is rotated a quarter turn
- **THEN** the decoration sits inside the rotated body's corner that the top-right corner turned into

#### Scenario: Port anchor
- **WHEN** a decoration names a port of its node as anchor
- **THEN** it is drawn at that port's position

### Requirement: Connection anchors
A connection decoration SHALL attach to one end of the connection, named by the port at that end, to a point a fraction of the way along its path, or to the path as a whole. Because ends are named by port, the order in which a connection's ends were drawn SHALL NOT change its decorations.

#### Scenario: Drawn in either order
- **WHEN** two connections join the same kinds of ports, one drawn from the first port and one from the second, and the policy marks the end at the first port
- **THEN** both are drawn with the mark at the end at the first port

### Requirement: Stacked decorations
Several decorations MAY name one anchor. They SHALL be laid out without overlapping and in the order the policy returns them: on a node corner as a row going inward along the top or bottom edge, at a connection end one after another inward along the path. On a node too small for its row only the first SHALL be drawn.

#### Scenario: Two marks at one end
- **WHEN** the policy returns an arrow and then a bar for the same connection end
- **THEN** the arrow's tip is at the end and the bar lies further along the wire, not overlapping it

#### Scenario: Tiny node
- **WHEN** a node smaller than its row of three decorations is drawn
- **THEN** only the first decoration is drawn

### Requirement: Decorations drawn after the painters
The view SHALL draw an entity's decorations after its node or connection painter, so replacing a painter SHALL NOT lose them.

#### Scenario: Custom connection painter
- **WHEN** an app registers its own connection painter for a kind whose connections the policy gives an arrow
- **THEN** the arrow is drawn on those connections over the app's line

### Requirement: A failing decoration policy is contained
When the view's decoration policy or the model's connection direction policy throws for an entity, or a decoration painter throws while the view measures a decoration, the view SHALL report the error as it reports a painter error. It SHALL draw that entity without decorations and SHALL paint the rest of the frame. It SHALL NOT ask the policy again about that entity until the entity or one of its first neighbours changes or the app invalidates it.

#### Scenario: A policy that throws for one node
- **WHEN** a decoration policy throws for one node and returns a mark for every other node
- **THEN** the other nodes and all connections are drawn with their marks, the error is reported once, and the policy is not asked again about that node in later frames

#### Scenario: A direction policy that throws
- **WHEN** a connection direction policy throws for one connection
- **THEN** the scene is drawn, that connection has no decorations, and the error is reported

### Requirement: Decoration reach
Each decoration painter SHALL state how far it draws beyond its anchor, in screen pixels or world units. A view SHALL draw every entity whose decorations reach into the visible area, and SHALL repaint the area its decorations reach when an entity changes.

#### Scenario: Arrow reaching into view
- **WHEN** a connection lies just outside the visible area and the arrow at its end reaches into it
- **THEN** the visible part of the arrow is drawn

### Requirement: Decorations follow the level of detail
Each decoration painter SHALL state which built-in element it behaves like at low zoom: an icon, a port circle, a title or secondary text. It SHALL be shown exactly when that element is shown, through the same theme thresholds. A decoration policy SHALL NOT be given the zoom.

#### Scenario: Ports hidden
- **WHEN** the zoom drops below the port-hiding threshold
- **THEN** decorations that behave like port circles, such as arrows, are not drawn, and they return when ports return

### Requirement: Node status border
The default decoration policy SHALL draw a border on the outline of a node that has a status: solid in the theme's error colour for an error, dashed in the warning colour for a warning, so the two differ without colour. It SHALL be drawn at every detail level, the overview level included. A node without a status SHALL have no border.

#### Scenario: Error at overview
- **WHEN** a node has an error status and the view is zoomed out to the overview level
- **THEN** the node is drawn with a solid border in the error colour

#### Scenario: Warning
- **WHEN** a node has a warning status
- **THEN** its outline is drawn dashed in the warning colour

#### Scenario: Selected node in error
- **WHEN** a node in error is selected
- **THEN** both the selection and the error border are visible

### Requirement: Arrow at the head
The view SHALL offer a ready-made arrow decoration that draws a marker at the head of a directed connection, at both ends of a connection directed both ways, and nothing on a connection without a direction.

#### Scenario: Directions
- **WHEN** the arrow decoration is given to a one-way, a two-way and an undirected connection
- **THEN** the one-way connection has one arrow at its head, the two-way connection one at each end, and the undirected connection none

### Requirement: Connection direction policy
A model SHALL take an optional connection direction policy, given by the app apart from the connection policy. For each connection it SHALL answer none, one way (a tail and a head, each named by its port) or both ways, from the connection, its two ports and their two nodes. Without one every connection SHALL have no direction. The library SHALL NOT read port signatures to find a direction.

#### Scenario: No policy
- **WHEN** a model has no connection direction policy
- **THEN** every connection reports no direction

#### Scenario: One way
- **WHEN** the policy names the end at port A as tail and the end at port B as head
- **THEN** the connection reports that tail and head whichever end was drawn first

### Requirement: Direction is evaluated, never stored
A connection's direction SHALL be worked out from the model on demand, never saved, copied, diffed or undone as data of its own. It SHALL be worked out again when the connection, one of its ports or one of their nodes changes, and only then.

#### Scenario: Signature change
- **WHEN** a direction policy reads port signatures and the signature of a connection's port changes so that the other end becomes the tail
- **THEN** the connection reports the new direction without any edit to the connection

#### Scenario: Undo
- **WHEN** that signature change is undone
- **THEN** the connection reports its earlier direction

#### Scenario: Not saved
- **WHEN** a model with directed connections is saved
- **THEN** the snapshot holds no direction data
