## MODIFIED Requirements

### Requirement: View controls
The react entry point SHALL provide a controls panel component that renders the view's controls (the `view-controls` capability: zoom in, zoom out, fit and lock, their commands, availability, lock state, corner placement and smooth presses) and SHALL decide none of that behaviour itself. It SHALL render plain buttons with stable class names and no required stylesheet, SHALL default to a bottom-left corner placement over the view, and apps MAY restyle, reposition, omit single buttons, replace the icons with their own elements, add buttons of their own as children, or replace it. The icons SHALL be inline vector graphics rather than text glyphs.

#### Scenario: Fit button
- **WHEN** the user presses the fit control with nodes outside the visible area
- **THEN** the viewport changes to show all nodes with the configured padding

#### Scenario: Lock toggle
- **WHEN** the user presses the lock control
- **THEN** the view becomes locked, the control shows the pressed state, and pressing it again restores editing

#### Scenario: Zoom buttons follow the limits
- **WHEN** the zoom reaches the configured maximum, by the button or by the zoom command
- **THEN** the zoom-in button is disabled with the reason "Already at the maximum zoom", and the zoom-out button stays enabled

#### Scenario: Zoom limits respected
- **WHEN** the zoom control is pressed repeatedly at the configured maximum zoom
- **THEN** the zoom stays at the maximum

#### Scenario: App button
- **WHEN** an app passes a button of its own as a child of the panel
- **THEN** it appears after the built-in buttons in the same panel and works like them

#### Scenario: Same behaviour as the plain panel
- **WHEN** the component is used on a view
- **THEN** its buttons enable, disable, press and ease exactly as the view's own controls do

#### Scenario: Replaced icon
- **WHEN** an app passes its own element for the fit icon
- **THEN** the fit button shows it and still runs the fit command

## ADDED Requirements

### Requirement: Minimap prop
The mounting component SHALL take a `minimap` prop with the options of the view's minimap (placement, inset and width), or `false`, and SHALL create, update and remove the minimap with the view. Changing the placement through the prop SHALL move the minimap without remounting the view, and the minimap SHALL survive a re-render and a Strict Mode remount like the rest of the view.

#### Scenario: Placement through the prop
- **WHEN** the prop changes the placement from bottom-right to top-left
- **THEN** the minimap moves and the viewport, selection and history are unchanged

#### Scenario: Off
- **WHEN** the prop is `false` or absent
- **THEN** no minimap is created
