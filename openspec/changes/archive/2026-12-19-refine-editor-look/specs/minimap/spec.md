## MODIFIED Requirements

### Requirement: Minimap look follows the theme and the view's settings
The minimap's border and background SHALL come from theme tokens (CSS custom properties of the view's container and the theme option), and its nodes and connections SHALL use the same style tokens as the main view, so a per-type colour of the theme shows in both. When the theme does not set them, the minimap's fill SHALL be the background colour, its border the node border colour and its frame the selection colour, so it follows a light or dark scheme without settings.

#### Scenario: Per-type colour
- **WHEN** the theme gives one node type its own fill
- **THEN** the minimap draws nodes of that type in that fill

#### Scenario: Derived colours
- **WHEN** the theme sets a light background and no minimap colours
- **THEN** the minimap's fill is that background and its frame is drawn in the selection colour
