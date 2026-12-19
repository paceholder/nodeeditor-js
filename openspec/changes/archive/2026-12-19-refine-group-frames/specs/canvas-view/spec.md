## MODIFIED Requirements

### Requirement: Group frame painter
Painting a group frame SHALL be its own registration, separate from node painters, port glyphs, geometry, routing and path painters, so an app can replace it without touching any of them. The library SHALL ship a default frame painter that draws a filled rounded rectangle, a border, the title, the pin and the padlock icon, with colors from theme tokens. It SHALL draw the title, the pin and the padlock on the frame's top edge, each in a gap of the border, so the border does not run through them in any state. A frame painter MAY paint its title and icons in a second pass that the view runs above the connections and beneath the nodes; the default painter SHALL draw them there over a halo of the background colour, so a wire that leaves the group through its top edge passes under the title instead of through it. A group's style key SHALL select a named style from the theme, and an unknown key SHALL fall back to the default style without an error. By default frames SHALL paint beneath connections and nodes, and picking SHALL prefer a port, node or connection over a frame at the same point. A selected group, a locked group, and a group about to gain a node SHALL each be distinguishable by more than color. Frames outside the visible area SHALL NOT be painted, and at the overview level of detail a frame SHALL be drawn without its title and icon. A frame painter that throws SHALL be contained and reported like a failing node painter.

#### Scenario: Replace the frame painter
- **WHEN** an app registers its own group frame painter
- **THEN** frames are drawn by it and node, port and connection painting is unchanged

#### Scenario: Frame beneath nodes
- **WHEN** a node lies inside a group's frame and the user presses on the node
- **THEN** the node is picked, not the group

#### Scenario: Unknown style key
- **WHEN** a loaded group carries a style key the theme does not define
- **THEN** the frame is drawn in the default style and no error is raised

#### Scenario: Frame off screen
- **WHEN** a group's frame lies entirely outside the visible area
- **THEN** its painter is not called

#### Scenario: Wire under the title
- **WHEN** a frame painter with a title pass and a connection are painted
- **THEN** the frame is painted first, then the connection, then the title pass, then the nodes

#### Scenario: Title on the border
- **WHEN** a group titled with one word is painted by the default painter
- **THEN** the title's text lies on the frame's top edge and no border is drawn behind it
