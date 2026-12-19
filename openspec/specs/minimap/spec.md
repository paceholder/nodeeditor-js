# minimap Specification

## Purpose

The minimap is an opt-in small view in a corner of the main view that shows the whole document, scaled down, with a frame that marks the area the main view shows. Dragging the frame, or pressing the picture, moves the main view and nothing else. It adds no second geometry scene.

## Requirements

### Requirement: Minimap adds no second scene
The minimap SHALL paint from the main view's geometry scene and SHALL NOT build a second spatial index, second set of bounds or second set of paths. It SHALL paint at most once per frame, and the nodes and connections SHALL be painted only when the scene, the box's size, the theme or the fitted area changed; moving the frame while the fitted area is unchanged SHALL repaint no node or connection.

#### Scenario: One scene
- **WHEN** the minimap is on
- **THEN** the view's geometry statistics report the same scene builds as without it

#### Scenario: Idle costs nothing
- **WHEN** nothing changes for several frames
- **THEN** the minimap is not painted

#### Scenario: Pan inside the document
- **WHEN** the main view pans while it still shows part of the document
- **THEN** the frame moves and the minimap's nodes are not painted again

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
The minimap's border and background SHALL come from theme tokens (CSS custom properties of the view's container and the theme option), and its nodes and connections SHALL use the same style tokens as the main view, so a per-type colour of the theme shows in both. When the theme does not set them, the minimap's fill SHALL be the background colour, its border the node border colour and its frame the selection colour, so it follows a light or dark scheme without settings.

#### Scenario: Per-type colour
- **WHEN** the theme gives one node type its own fill
- **THEN** the minimap draws nodes of that type in that fill

#### Scenario: Derived colours
- **WHEN** the theme sets a light background and no minimap colours
- **THEN** the minimap's fill is that background and its frame is drawn in the selection colour

### Requirement: Minimap draws plain rectangles without details
The minimap SHALL draw nodes and connections at the overview level at every zoom: nodes as plain rectangles in their style colours (an image-symbol node in its icon colour), connections as simple strokes, with no titles, ports, port labels, badges or node and connection painters (group frames are drawn as the overview level draws them). It SHALL NOT show selection, hover, previews, presence or diagnostics. It SHALL take pointer input only as the requirement on the frame says, and no wheel or keyboard input.

#### Scenario: No titles or ports
- **WHEN** the main view is zoomed in so that its nodes show titles and ports
- **THEN** the minimap still draws plain rectangles and strokes

#### Scenario: Selection is not drawn
- **WHEN** nodes are selected in the main view
- **THEN** the minimap draws them like the others

### Requirement: Minimap shows the whole document and the main view's frame
With the minimap option set, the view SHALL show a small picture in a corner of the view. The picture SHALL have the main view's shape (width to height) and the configured width, and SHALL show every node and connection of the model, scaled by one factor and centred, so that the whole document and the area the main view shows are both inside the picture with a small margin. A frame SHALL mark the area the main view shows, at the same relative position and size as that area has in the picture. The frame SHALL follow every change of the main view's viewport and size, and the picture SHALL follow every committed change of the model; an empty model shows only the frame. The frame SHALL never leave the picture, and the minimap SHALL NOT keep a viewport of its own.

#### Scenario: Whole document in the picture
- **WHEN** the model's nodes lie far apart and the main view shows only some of them
- **THEN** the minimap shows all nodes, and the frame covers the part the main view shows

#### Scenario: The frame follows the main view
- **WHEN** the person pans or zooms the main view
- **THEN** the frame moves and changes size to match in the next frame

#### Scenario: The main view looks away from the document
- **WHEN** the main view is panned so far that it shows only empty space
- **THEN** the picture grows to hold both the document and the frame, and the frame is still inside it

#### Scenario: Size does not jump
- **WHEN** nodes are added far from the others
- **THEN** the minimap's box keeps its size and the picture scales down to hold them

#### Scenario: Follows a resize
- **WHEN** the main view's container becomes taller
- **THEN** the minimap becomes taller in the same proportion and the frame still marks the main view's area

#### Scenario: Follows the model
- **WHEN** a node is added to the model
- **THEN** the minimap shows it after the commit

### Requirement: Dragging the frame pans the main view
The minimap SHALL take pointer input: a drag that starts on the frame SHALL move the main view's viewport so that the frame follows the pointer, and a press on the picture outside the frame SHALL centre the main view on that place and then continue as a drag of the frame. A press that centres the view SHALL ease the viewport like the smooth zoom commands do and jump when the person prefers reduced motion. While a drag runs, the scale and the position of the picture SHALL NOT change, so the frame stays under the pointer. Input on the minimap SHALL NOT reach the main view's tools or change the model, the selection or the history, and SHALL work while the view is locked or read only, since it only moves the viewport.

#### Scenario: Drag the frame
- **WHEN** the person presses on the frame and moves the pointer by 20 pixels in the minimap
- **THEN** the main view's viewport moves by the matching amount, the frame stays under the pointer, and nothing in the model changes

#### Scenario: Press outside the frame
- **WHEN** the person presses on the picture outside the frame
- **THEN** the main view eases until that place is at its centre, and moving the pointer afterwards drags the frame

#### Scenario: The picture holds still during a drag
- **WHEN** the frame is dragged beyond the document's edge
- **THEN** the picture neither rescales nor shifts until the pointer is released, and then it fits again

#### Scenario: The main view's tools do not see it
- **WHEN** the person drags on the minimap while a move or marquee tool is active in the main view
- **THEN** the tool does not start, no node moves and the selection does not change

#### Scenario: The wheel does not reach the view
- **WHEN** the person turns the wheel over the minimap
- **THEN** the main view does not zoom or pan

#### Scenario: Locked view
- **WHEN** the view is locked and the person drags the frame
- **THEN** the main view pans

### Requirement: The frame's look follows the theme
The frame's fill and border SHALL come from the theme tokens `minimapFrameFill` and `minimapFrameStroke` (custom properties of the view's container and the minimap's theme option), like the box's own colours.

#### Scenario: Themed frame
- **WHEN** the theme sets a frame colour
- **THEN** the frame is drawn in that colour in the next frame
