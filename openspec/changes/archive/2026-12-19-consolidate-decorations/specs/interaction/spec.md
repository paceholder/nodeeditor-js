# Spec Delta

## ADDED Requirements

### Requirement: A dragged wire end shows a point
While a connect gesture draws a new connection or a reconnect gesture moves one end of a connection, the view SHALL draw one solid point in a port's shape and colours at the loose end, the same point the grab cue draws on a wire. The point SHALL go away when the gesture ends.

#### Scenario: Drawing a connection
- **WHEN** the user drags a new connection from a port over empty canvas
- **THEN** a solid port-shaped point is drawn at the pointer end of the provisional line

#### Scenario: Gesture ends
- **WHEN** the gesture is committed or cancelled
- **THEN** the point is gone

### Requirement: The connection being drawn takes its direction on an accepting port
While a connect gesture runs, the provisional connection SHALL have no direction and no decorations over empty canvas. Once the pointer is on a port for which the connection policy gives a plan, the provisional connection SHALL take the direction and decorations a finished connection between the two ports would have. A reconnect gesture SHALL keep the connection's direction from its first frame.

#### Scenario: Arrow appears on a target
- **WHEN** the user draws a connection whose finished form would have an arrow at its head and moves the pointer from empty canvas onto a port that gives a plan
- **THEN** the provisional line has no arrow over empty canvas and has the arrow at its head while the pointer is on that port
