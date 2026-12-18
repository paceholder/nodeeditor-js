## ADDED Requirements

### Requirement: Smooth zoom and fit
The zoom in, zoom out and fit commands SHALL accept a smooth option. With it, the view SHALL ease the viewport (zoom and pan together) towards the target over a short time instead of jumping: zoom commands zoom about the centre of the view, and a further zoom press during the movement SHALL add one more step to the same target; fit eases to the viewport that shows all nodes; the movement SHALL stop at the zoom limits, and any pan, wheel zoom, other fit or viewport change by the person or the app SHALL cancel it. When the person prefers reduced motion, the view SHALL ignore the option and zoom in one step. Without the option the commands SHALL behave as before. The zoom commands SHALL keep working while the view is locked.

#### Scenario: Repeated presses add up
- **WHEN** zoom in with the smooth option runs twice within the time of one movement
- **THEN** the zoom ends two steps above where it started, without stopping in between

#### Scenario: Limits
- **WHEN** a smooth zoom in is under way and the target would pass the maximum zoom
- **THEN** the zoom stops at the maximum

#### Scenario: The person takes over
- **WHEN** the person pans or turns the wheel during a smooth zoom
- **THEN** the smooth zoom stops and the viewport follows the person

#### Scenario: Fit eases
- **WHEN** fit runs with the smooth option and nodes lie outside the visible area
- **THEN** zoom and pan change together over several frames and end on the viewport that shows all nodes

#### Scenario: Reduced motion
- **WHEN** the person prefers reduced motion and zoom in runs with the smooth option
- **THEN** the viewport changes by one step at once
