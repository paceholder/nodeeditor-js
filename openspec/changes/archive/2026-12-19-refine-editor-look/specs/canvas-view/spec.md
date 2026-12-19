## MODIFIED Requirements

### Requirement: Card node preset
The library SHALL ship a card node preset with a title, optional secondary label, and labeled ports in horizontal or vertical layout, as a secondary example built on the same geometry and painter contracts. The card SHALL draw its header in its own fill with a divider line under it, the title in the theme font at weight 600, port labels and the secondary label in the secondary text colour and font, and a hovered node's border in the hover border colour.

#### Scenario: Card with labeled ports
- **WHEN** a card node is created with three labeled ports that carry signatures, and a `sideOf` rule places them on its sides
- **THEN** it is drawn with a title and port labels and its ports are pickable

#### Scenario: Header and hover
- **WHEN** a card is painted, then painted again while hovered
- **THEN** its header is filled with the header fill token and divided by a line in the divider token, and the hovered card's border uses the hover border token

## ADDED Requirements

### Requirement: One accent colour
The default theme SHALL use one accent colour for selection, the marquee, focus, alignment guides and the group a dragged node is about to join, and SHALL draw plain connections in a neutral colour, so the only other hues are error, warning and the app's own.

#### Scenario: Defaults
- **WHEN** a view is mounted without a theme
- **THEN** the selection colour is the accent blue, the alignment guides and a group about to be joined use it too, and the connection colour is a grey

### Requirement: Finer theme values are derived from the core ones
A theme SHALL be complete with its core values: background, node fill, node border, text and selection colours and the font. Each finer value it leaves unset SHALL be worked out from them in one place: the card header fill, divider and hover border, the secondary text colour and font, the port colour, the icon tint, the group border and title colours, the callout's fill and text, the alignment guide colour and the group join colour. A value the theme or an override sets SHALL win over the derived one, and a derived value SHALL follow the values after the overrides. Painters SHALL receive the finished values, so none mixes colours of its own.

#### Scenario: Only core colours
- **WHEN** a theme sets only the background, node, text and selection colours
- **THEN** the card header is the text colour laid over the node fill at 5%, port labels are the text colour at 72% in a font 90% of the title's size, and the guides use the selection colour

#### Scenario: A set value wins
- **WHEN** a theme sets the card header fill
- **THEN** the header is painted in that colour

#### Scenario: An override's own fill
- **WHEN** a node type overrides the node fill and leaves the header fill unset
- **THEN** that type's header is tinted from its own fill

#### Scenario: A tie written in CSS
- **WHEN** the element sets `--nodeeditor-port-fill: var(--nodeeditor-text-color)` and `--nodeeditor-text-color: #123456`
- **THEN** port fills are painted `#123456`

### Requirement: A selected node's border shows the selection
A selected node SHALL be outlined on its own body outline, with no gap, in the selection colour at the selection width, with no glow or shadow, and SHALL NOT get a second ring.

#### Scenario: Selected node
- **WHEN** a node is selected
- **THEN** the selection outline is traced on the node's body box with no gap

### Requirement: Connected ports are filled and free ports hollow
The default port glyph SHALL be filled when the port has at least one connection and drawn as a ring when it has none, with the same outer radius in both states. Both SHALL be drawn in the port's one colour, which defaults to the node's border colour, with nothing around them: a connected port is a solid disc and a free port a ring around the node's fill. The port paint input SHALL say whether the port is connected.

#### Scenario: Same size, different fill
- **WHEN** one port of a node is connected and another is free
- **THEN** the connected one is filled, the free one is a ring, and both have the same outer radius

### Requirement: A hovered port grows around its anchor
The view SHALL draw the port under the pointer at 1.4 times its size around its anchor, for any port glyph, at once and without waiting for any backend answer, and SHALL show a crosshair cursor over a port. Nothing SHALL be drawn around it. A glyph MAY draw its hovered state itself instead; the built-in glyph SHALL grow its mark and leave its label's size and place unchanged.

#### Scenario: Custom glyph
- **WHEN** the pointer is over a port drawn by an app's glyph
- **THEN** the glyph is painted with a scale of 1.4 about the anchor

#### Scenario: Label stays
- **WHEN** the pointer is over a port drawn by the built-in glyph with a label
- **THEN** its mark is drawn 1.4 times its size and its label keeps its size and place

#### Scenario: Nothing around it
- **WHEN** the pointer is over a port
- **THEN** the port is drawn grown and nothing is drawn around it

### Requirement: Widths and port radii follow the zoom
By default the theme's line widths, selection width and port radii SHALL be world units, so wires, borders and ports grow and shrink with the scene, and below zoom 0.5 they SHALL keep half their size on screen. A theme setting SHALL instead keep them their size in CSS pixels at every zoom. Icons such as the padlock and the pin SHALL keep their size on screen at every zoom.

#### Scenario: Zoomed in
- **WHEN** the view zooms from 1 to 4 with the default theme
- **THEN** a 2-unit wire is drawn 8 pixels wide and a 4-unit port 16 pixels in radius

#### Scenario: Zoomed far out
- **WHEN** the view zooms to 0.1 with the default theme
- **THEN** a 2-unit wire is drawn 1 pixel wide

### Requirement: Labels under symbols stay readable
The image-symbol preset SHALL draw its label over a halo of the background colour, so a wire passing under the text does not run through it.

#### Scenario: Wire under a label
- **WHEN** an image-symbol label is painted
- **THEN** its text is stroked in the background colour before it is filled

### Requirement: The answer at a port is put into words in one callout
When the port under the end of the connection being drawn rejects it, is waiting for the backend's answer, or needs a choice, the preview SHALL say so in one callout, and a rejected port SHALL be outlined in the error colour. No icon SHALL be drawn, in the callout or by the port. The callout SHALL:
- have no border and a fill one step off the canvas colour;
- have a small triangle pointing at the port;
- hold text only: for a rejection "Can't connect" and, when known, the reason on a second line; "Checking…" while the backend decides; "Several ways to connect" when a choice is needed;
- open below the port when the wire comes from above it, and above it otherwise;
- be kept inside the view, flipping to the other side or moving sideways when it would not fit.

An accepted port SHALL get no callout and no outline: its growth is its answer.

#### Scenario: Reason shown away from the wire
- **WHEN** a wire drawn from above is rejected at a port with a reason
- **THEN** the port is outlined in the error colour and the callout is drawn below it, inside the view, with both lines and no icon

#### Scenario: Waiting and choosing
- **WHEN** the end of the wire is on a port whose backend answer has not arrived, then on one that needs a choice
- **THEN** the callout says "Checking…", then "Several ways to connect", and neither port is outlined

#### Scenario: Near the view's edge
- **WHEN** the port lies near the bottom edge of the view
- **THEN** the callout flips above the port, and near the right edge it moves left to stay inside

## REMOVED Requirements

### Requirement: Tokens are independent
**Reason**: It contradicted values that already followed others (the icon tint, the minimap's colours). A theme is now complete with its core values and the finer ones are derived from them ("Finer theme values are derived from the core ones"), so setting the text colour changes the derived values it leaves unset.
**Migration**: A theme that wants a finer value fixed sets it; a tie written in CSS with `var()` still works.
