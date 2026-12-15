## ADDED Requirements

### Requirement: The connection being drawn takes the colour of its kind
While a connection is drawn by a connect gesture or moved by a reconnect gesture, the view SHALL paint its line with the colour that a finished connection of the same kind has, through the same per-kind theme values, whenever the kind is known: for a reconnect always, and for a new connection once the pointer is on a port for which the policy gives a plan. While the kind is not known, the line SHALL use the theme's general connection colour. A theme that has no value for the kind SHALL give the general colour in both cases. The line SHALL stay dashed while it is provisional.

#### Scenario: Reconnect keeps the colour
- **WHEN** the user pulls one end of a connection whose kind has its own colour
- **THEN** the provisional line has that colour from the first frame of the gesture and the finished connection keeps it

#### Scenario: New connection gets the colour on a candidate
- **WHEN** the user draws a connection from a port and moves the pointer onto a port that gives a plan of a kind with its own colour
- **THEN** the line has that kind's colour while the pointer is on that port and the general colour when it is on empty space

#### Scenario: No value for the kind
- **WHEN** the theme has no value for the kind
- **THEN** the provisional line and the finished connection both use the general connection colour

### Requirement: A ring at the end of the solid part of a wire that can be pulled off
While the grab cue of a connection is shown, the view SHALL also draw a small ring in the wire's own colour on the wire at the end of the solid part, where the faded zone starts, sized from the line width so it grows and shrinks with the zoom. The faded zone and the grab point SHALL stay as they are. The ring SHALL be drawn whatever the wire's line style is, so the cue can be told from the wire when the theme draws wires dashed or thin, and it SHALL go away with the cue when the gesture ends or the pointer leaves.

#### Scenario: Ring at the start of the faded zone
- **WHEN** the pointer is in a grab zone of a connection
- **THEN** a ring sits on the wire where the faded zone ends nearest to the middle, and does not move while the pointer moves within the zone

#### Scenario: Dashed theme
- **WHEN** the theme draws connections dashed and the pointer is in a grab zone
- **THEN** the ring is drawn solid, so the cue is visible

#### Scenario: Cue gone
- **WHEN** the gesture starts or the pointer leaves the zone
- **THEN** the ring is gone with the rest of the cue
