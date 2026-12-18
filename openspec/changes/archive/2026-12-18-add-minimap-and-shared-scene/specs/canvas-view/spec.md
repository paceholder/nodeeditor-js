## ADDED Requirements

### Requirement: Views of one model share one geometry scene
A view SHALL be mountable on the geometry scene of another view of the same model, so that the two views build one set of bounds, paths and one spatial index. The view that shares SHALL use the registrations (geometry, routes and layer order) of the view it shares with, and a mismatching option SHALL be rejected at mount. Each view SHALL keep its own viewport, theme, selection and hover. The scene SHALL stay alive until the last view using it is disposed, and disposing any one view SHALL NOT disturb the others. A change of the model SHALL update the scene once, however many views use it, and SHALL mark every view that uses it for repaint.

#### Scenario: Two views, one build
- **WHEN** a second view is mounted on the scene of the first and a node is added to the model
- **THEN** the scene updates once and both views repaint

#### Scenario: Own selection
- **WHEN** a node is selected in the first view
- **THEN** it is selected only in the first view, and the second view paints it unselected

#### Scenario: Mismatching registrations
- **WHEN** a second view asks to share a scene and also passes its own geometry registry
- **THEN** the mount is rejected with a misuse error

#### Scenario: One view goes first
- **WHEN** the first of two views sharing a scene is disposed
- **THEN** the second keeps painting and picking correctly

#### Scenario: Last view disposes the scene
- **WHEN** the last view using a scene is disposed
- **THEN** the scene releases its model subscriptions

### Requirement: Render settings are per view and of one kind
A view, a view sharing another view's scene and the minimap SHALL take the same kind of render settings: the theme (tokens, per-type overrides, CSS custom properties) and the detail thresholds. Each SHALL hold its own values, so two views of one model can differ, and a setting SHALL be changed in one place and affect only the view it belongs to. The minimap's defaults SHALL be the overview level; every other setting it has SHALL be one a view has.

#### Scenario: Two views, two themes
- **WHEN** two views share a scene and one gets a dark theme
- **THEN** only that view repaints in the dark theme

#### Scenario: The minimap takes a view setting
- **WHEN** the minimap is given a theme with a per-type fill
- **THEN** it draws that type in that fill and the main view's colours are unchanged
