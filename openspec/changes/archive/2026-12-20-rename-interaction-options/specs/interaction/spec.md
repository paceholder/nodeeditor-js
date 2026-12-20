## ADDED Requirements

### Requirement: Interaction options in one place
A view SHALL take every setting for how it behaves under the pointer, such as snapping, reconnecting, marquee, wheel and pinch, auto-pan, long press and group dragging, in one mount option `interaction`, separate from the theme and from the keymap and clipboard settings. A setting left out SHALL have its documented default. The view SHALL return the settings in effect and SHALL accept changes at runtime, merged with earlier ones or replacing them, from the next input event on. Each view SHALL have its own settings.

#### Scenario: Given at mount
- **WHEN** a view is mounted with a grid step in `interaction` and nothing else
- **THEN** the view reports that grid step and the default of every other setting

#### Scenario: Two views of one model
- **WHEN** the settings of one of two views of the same model are changed
- **THEN** the other view keeps its own

## MODIFIED Requirements

### Requirement: Snapping mode
The view SHALL have one snapping mode at a time, set by the interaction option `snapMode` with the values `free` and `grid`; the default SHALL be `grid`. In `grid` mode, node moves, resize handles and the placement of an item dragged in from outside SHALL snap to the grid when a grid step is set and to nothing when it is not. In `free` mode none of them SHALL snap, whatever the grid step.

#### Scenario: Default mode keeps today's behaviour
- **WHEN** no snapping mode is given and a grid step of 20 is set
- **THEN** a node move, a resize and a dragged-in item's placement snap to that grid, and with no grid step none of them snap

#### Scenario: Free mode follows the pointer
- **WHEN** the mode is `free` and a grid step of 20 is set
- **THEN** a node move, a resize and a dragged-in item's placement follow the pointer exactly

### Requirement: Snapping mode changes
Changing the snapping mode at runtime SHALL apply from the next input event and SHALL NOT cancel a gesture in progress. The mode SHALL NOT change keyboard nudging, which keeps stepping by the grid step when one is set.

#### Scenario: Nudging ignores the mode
- **WHEN** the mode is `free`, a grid step of 20 is set and the user nudges the selected node with an arrow key
- **THEN** the node moves by the grid step, as in `grid` mode

#### Scenario: Switching during a drag
- **WHEN** the mode changes from `grid` to `free` while a node is being dragged
- **THEN** the next preview and the committed position follow the pointer exactly, and the gesture is not cancelled

### Requirement: Alignment mode
The interaction option `snapMode` SHALL accept `alignment` besides `free` and `grid`. In `alignment` mode a pointer move of nodes SHALL level the moved node's ports with other nodes' ports as the rules below say, and SHALL NOT snap to the grid, whatever `gridStep` is. The suppression modifier SHALL turn alignment off for that gesture. Resizing, keyboard nudging and an item dragged in from outside SHALL NOT align.

#### Scenario: Alignment replaces the grid
- **WHEN** the mode is `alignment`, a grid step of 20 is set and a node is dragged with no port near
- **THEN** the node follows the pointer exactly

#### Scenario: Suppression
- **WHEN** the mode is `alignment` and the user holds the suppression modifier while dragging near a port
- **THEN** the node follows the pointer exactly and no guide is shown

#### Scenario: Other gestures do not align
- **WHEN** the mode is `alignment` and a node is resized, nudged with an arrow key, or an item is dragged in from outside
- **THEN** none of them aligns to a port

### Requirement: Port snapping
With the option `portSnapping` on, a moved port within the snapping distance, a few CSS pixels, of another node's port SHALL make the node snap on both axes to the position where the two ports coincide. Port snapping SHALL work with every snapping mode, including `free`, and the suppression modifier SHALL turn it off for that gesture.

#### Scenario: Ports coincide
- **WHEN** a node's right-hand port is dragged to within the snapping distance of another node's left-hand port
- **THEN** the node snaps so the two ports are at the same point

#### Scenario: Works without alignment
- **WHEN** the snapping mode is `free` and port snapping is on
- **THEN** a node dragged near a port snaps to it and a node dragged elsewhere follows the pointer exactly

#### Scenario: Suppressed
- **WHEN** the user holds the suppression modifier while dragging near a port
- **THEN** the node follows the pointer exactly
