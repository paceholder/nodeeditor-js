## MODIFIED Requirements

### Requirement: DOM overlay slot
The view SHALL provide a DOM overlay layer, aligned to the viewport transform, for focused editors, host menus, tooltips, and later React node bodies. An overlay element SHALL be anchorable to a world point, to a node, or to a fixed viewport point that stays in place while the view pans and zooms. Overlay content SHALL be created only on explicit mount and SHALL be removed on dispose. Controls in overlay content and overlays that keep every press SHALL handle their own pointer and keyboard input: they SHALL NOT start graph gestures or run graph shortcuts and clipboard commands. Which parts of an overlay take pointer input SHALL follow its pointer mode (see the overlay pointer modes rule).

#### Scenario: Inline editor on a node
- **WHEN** the host opens a text editor overlay for a node
- **THEN** it appears at the node's screen position and is removed when closed or the view is disposed

#### Scenario: Menu fixed on screen
- **WHEN** a host attaches a menu element at the viewport position reported by a context-menu event and the user then zooms with the wheel
- **THEN** the menu stays at the same viewport position, and a click on one of its items starts no graph gesture

#### Scenario: Menu following the graph
- **WHEN** a host attaches a menu at the world position of a context-menu event and the user pans the view
- **THEN** the menu stays at that world position on screen

### Requirement: Overlay placement and node rectangle
A node overlay anchor SHALL accept a placement relative to the node's body bounds (top-left default; above, below, left and right outside the body and centred on that edge; the other three corners pinning the element's same corner to the node's corner; centred) with a pixel offset, and the view SHALL report a node's on-screen rectangle as a plain value shaped like a `DOMRect` (position, size and the four edges) so host popover libraries can use it as a reference without an adapter. Overlay content SHALL stay aligned during pan, zoom, and node moves. The wheel and pointer presses over a control in overlay content, or over an overlay that keeps every press, SHALL NOT zoom the canvas or start a canvas gesture; over the empty overlay area, and over the other parts of a `"controls"` overlay, they SHALL act on the canvas.

#### Scenario: Placement above a node
- **WHEN** an element is attached to a node with the "top" placement and the view is zoomed
- **THEN** the element stays centred above the body bounds at the offset distance

#### Scenario: Corner placement
- **WHEN** an element is attached to a node with the bottom-right placement
- **THEN** the element's bottom-right corner sits on the body's bottom-right corner

#### Scenario: Node rectangle as a value
- **WHEN** a host asks for the rectangle of a node
- **THEN** it receives the client-space rectangle of the body bounds with its four edges as well as its position and size, and nothing for an absent node

#### Scenario: Wheel over overlay content
- **WHEN** the pointer is over an attached element that keeps every press, or over a control in a `"controls"` element, and the wheel turns
- **THEN** the canvas does not zoom; over the empty part of the overlay layer, or over the rest of a `"controls"` element, the same wheel zooms

## ADDED Requirements

### Requirement: Overlay pointer modes
An overlay anchor SHALL accept a pointer mode, `"controls"` or `"all"`. In `"all"` mode the overlay element SHALL take every pointer event that lands on it. In `"controls"` mode only controls inside it SHALL take pointer events: form fields, buttons, links, editable content, and elements marked with the `data-nodeeditor-control` attribute, including anything inside them. A press, a wheel turn, a context-menu press or a pointer move on any other part of a `"controls"` overlay SHALL act as if it landed on the canvas at that point, and a press there SHALL give the editor focus. Node anchors SHALL default to `"controls"`; world and viewport anchors SHALL default to `"all"`. Keys from overlay content SHALL NOT run graph shortcuts in either mode.

#### Scenario: Drag a node by the padding of its control
- **WHEN** a node carries a `"controls"` overlay with a slider and padding around it, and the user presses on the padding and drags
- **THEN** the node is selected and moves, as a press on the node's body would

#### Scenario: The control keeps its press
- **WHEN** the user drags the slider in that overlay
- **THEN** the slider moves and the node stays where it is

#### Scenario: Wheel over node content
- **WHEN** the user turns the wheel over the padding of a `"controls"` overlay
- **THEN** the view zooms

#### Scenario: A menu keeps every press
- **WHEN** a host menu made of plain `div` items is attached at a viewport point and the user clicks an item
- **THEN** no graph gesture starts

#### Scenario: Overriding the default
- **WHEN** a node overlay is attached with `pointer: "all"` and the user presses on its padding
- **THEN** no graph gesture starts

### Requirement: Default icon tint
A theme without an icon tint SHALL tint monochrome icons with its text colour, so an SVG drawn in `currentColor` is visible on the theme's background without a setting. A theme or override that sets the icon tint SHALL win.

#### Scenario: Default theme
- **WHEN** an SVG icon drawn in `currentColor` is painted with the default theme and no icon tint is set
- **THEN** it is drawn in the theme's text colour

#### Scenario: Own tint wins
- **WHEN** the theme or the node's override sets an icon tint
- **THEN** the icon is drawn in that tint
