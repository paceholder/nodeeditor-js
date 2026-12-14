# Spec Delta

## MODIFIED Requirements

### Requirement: Theme tokens and overrides
Each view instance SHALL accept theme tokens with per-type and per-entity overrides for colors, line widths, connection dash patterns, fonts, port shapes, selection, and diagnostics. A connection's dash pattern SHALL be settable as a default for all connections, per connection kind and per connection, like its colour and width. It SHALL be measured in world units, so it scales with the zoom; an empty or absent pattern draws a solid line, and a pattern that is not a list of finite, non-negative numbers SHALL be ignored. No CSS framework SHALL be required of the app.

#### Scenario: Two themes on one model
- **WHEN** two views of one model use different themes
- **THEN** each paints with its own tokens and neither affects the other

#### Scenario: One pattern for all connections
- **WHEN** the theme sets the dash pattern 6 and 3 and the view is zoomed to 2
- **THEN** every connection is drawn with 12 units on and 6 off on the screen, and an empty pattern turns the dashes off

#### Scenario: Dashed connection kind
- **WHEN** the theme sets a dash pattern for the connection kind "signal"
- **THEN** connections of that kind are drawn dashed and connections of other kinds stay solid

#### Scenario: Invalid dash pattern
- **WHEN** a theme gives a dash pattern with a negative number
- **THEN** the pattern is ignored and the connection is drawn solid

### Requirement: Initial fit and zoom limits
The view SHALL accept an initial fit option (with padding and maximum fit zoom) that fits the content once, after the container is first measurable, unless an initial viewport is given. When the model has no nodes at that moment, the view SHALL wait and fit once when the first content arrives, from any change origin, unless the user has panned or zoomed in the meantime. The view SHALL accept per-view minimum and maximum zoom, honoured by wheel and pinch zoom, programmatic zoom, and fit commands, within the absolute bounds of the core viewport. The limits SHALL be changeable at runtime, and a zoom outside the new range SHALL be pulled back inside it.

#### Scenario: Fit on first load
- **WHEN** a view is mounted with a model of nodes spread beyond the container and an initial fit
- **THEN** after the first layout all nodes are visible with the padding and the fit happened exactly once

#### Scenario: Document arrives after mount
- **WHEN** a view with an initial fit is mounted on an empty model and a document with nodes spread beyond the container is then synced
- **THEN** the view fits that content once, when it arrives, and a later sync does not fit again

#### Scenario: The user moved first
- **WHEN** the user pans or zooms before the first content arrives
- **THEN** the arriving content is not fitted

#### Scenario: Zoom limits
- **WHEN** the limits are 0.1 and 2 and the user wheel-zooms far in and far out
- **THEN** the zoom never leaves that range, and fit never zooms in past the maximum

#### Scenario: Limits change at runtime
- **WHEN** the limits change from 0.1 to 2 into 0.5 to 1 while the zoom is 1.5
- **THEN** the zoom becomes 1, one viewport notification is raised, and later wheel and fit stay inside the new range
