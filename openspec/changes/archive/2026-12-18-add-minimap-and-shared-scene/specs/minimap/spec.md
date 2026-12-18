# minimap Specification

## Purpose

The minimap is an opt-in small view in a corner of the main view that shows what the main view shows, scaled down, so a person sees the same area in a second, cheaper picture. It takes no input and adds no second geometry scene.

## ADDED Requirements

### Requirement: Minimap shows the main view's area
With the minimap option set, the view SHALL show a small picture of the model in a corner of the view. The picture SHALL show exactly the area of the model that the main view shows, with the same shape (width to height) as the main view and every entity at the same relative position from corner to corner; its scale is the picture's width divided by the main view's width. It SHALL follow every change of the main view's viewport and size, and every committed change of the model, and it SHALL NOT keep a viewport of its own.

#### Scenario: Same area corner to corner
- **WHEN** a main view 1000 by 500 pixels shows a node at its centre and the minimap is 200 pixels wide
- **THEN** the minimap is 200 by 100 pixels and shows that node at its centre

#### Scenario: Follows pan and zoom
- **WHEN** the person pans or zooms the main view
- **THEN** the minimap shows the new area in the next frame

#### Scenario: Follows a resize
- **WHEN** the main view's container becomes taller
- **THEN** the minimap becomes taller in the same proportion and still shows the main view's area

#### Scenario: Follows the model
- **WHEN** a node is added to the model inside the shown area
- **THEN** the minimap shows it after the commit

### Requirement: Minimap draws at the overview level without details
The minimap SHALL draw nodes and connections at the overview level at every zoom: nodes as plain rectangles in their style colours (an image-symbol node in its icon colour), connections as simple strokes, with no titles, ports, port labels, badges or node and connection painters (group frames are drawn as the overview level draws them). It SHALL NOT show selection, hover, previews, presence or diagnostics, and it SHALL take no pointer, wheel or keyboard input: a press over it reaches whatever is beneath it.

#### Scenario: No titles or ports
- **WHEN** the main view is zoomed in so that its nodes show titles and ports
- **THEN** the minimap still draws plain rectangles and strokes

#### Scenario: Selection is not drawn
- **WHEN** nodes are selected in the main view
- **THEN** the minimap draws them like the others

#### Scenario: Input passes through
- **WHEN** the person presses or turns the wheel over the minimap
- **THEN** the view beneath receives it as if the minimap were not there

### Requirement: Minimap adds no second scene
The minimap SHALL paint from the main view's geometry scene and SHALL NOT build a second spatial index, second set of bounds or second set of paths. Its painting cost SHALL grow with the number of entities in the shown area only, and it SHALL paint at most once per frame and only when the viewport, the size or the scene changed.

#### Scenario: One scene
- **WHEN** the minimap is on
- **THEN** the view's geometry statistics report the same scene builds as without it

#### Scenario: Idle costs nothing
- **WHEN** nothing changes for several frames
- **THEN** the minimap is not painted

### Requirement: A dragged node moves in the minimap when the drag ends
While a move preview of the main view is running, the minimap SHALL draw the moved nodes at the positions they had before the drag, and SHALL show them at the new positions after the commit.

#### Scenario: Drag and drop
- **WHEN** a node is dragged in the main view and dropped
- **THEN** the minimap shows it at the old position during the drag and at the new position after the drop

### Requirement: Minimap placement and size
The minimap option SHALL take a placement of `top-left`, `top-right`, `bottom-left` or `bottom-right` (default `bottom-right`) or `none`, an inset from the view's edge in CSS pixels and a width in CSS pixels; the height follows from the main view's shape. The view SHALL offer a call that changes the placement and one that shows or hides the minimap at run time; hiding SHALL stop its painting. Keeping the minimap clear of other things in the corner is up to the app.

#### Scenario: Another corner
- **WHEN** the placement is changed from bottom-right to top-left at run time
- **THEN** the minimap moves to the top-left corner and still shows the main view's area

#### Scenario: None
- **WHEN** the placement is `none`
- **THEN** no minimap is drawn and nothing is painted for it

#### Scenario: Shown again
- **WHEN** the minimap is shown again after being hidden
- **THEN** it shows the main view's current area, not the area from before

### Requirement: Minimap look follows the theme and the view's settings
The minimap's border and background SHALL come from theme tokens (CSS custom properties of the view's container and the theme option), and its nodes and connections SHALL use the same style tokens as the main view, so a per-type colour of the theme shows in both.

#### Scenario: Per-type colour
- **WHEN** the theme gives one node type its own fill
- **THEN** the minimap draws nodes of that type in that fill
