## ADDED Requirements

### Requirement: Background grid patterns
The built-in background SHALL draw the grid in the pattern the theme's grid pattern token selects: lines (the default), dots, crosses, or none (only the background colour). A major point has both grid coordinates multiples of the step between levels. Dots SHALL draw a small square at each minor point and a larger one at each major point; crosses SHALL draw the same small square at minor points and a cross at major points, all in the theme's mark colour.

#### Scenario: Default theme
- **WHEN** a view paints with the default theme
- **THEN** the background shows grid lines as before, with no dots or crosses

#### Scenario: Dots
- **WHEN** the grid pattern is dots, the spacing is 20 world units and the step between levels is 5, at zoom 1
- **THEN** a square of 2 CSS pixels in the mark colour is drawn at world point (100, 100), a square of 1 CSS pixel in the same colour at (20, 100), and no line joins them

#### Scenario: Crosses
- **WHEN** the grid pattern is crosses, the spacing is 20 world units and the step between levels is 5, at zoom 1
- **THEN** a cross with arms of 4 CSS pixels is drawn at world point (100, 100), a square of 1 CSS pixel at (20, 100), and the space between the points shows the background colour

#### Scenario: None
- **WHEN** the grid pattern is none
- **THEN** the background layer is filled with the background colour and nothing else

#### Scenario: Set from CSS
- **WHEN** the element of a view has `--nodeeditor-grid-pattern: dots` and `--nodeeditor-grid-mark-color: #b8b8c0`
- **THEN** the view paints dots in `#b8b8c0`; a pattern that is not lines, dots, crosses or none is ignored and the token keeps the layer below it

### Requirement: Grid density at every zoom
For every pattern, the gap between drawn grid positions SHALL be the grid spacing times the step between levels raised to the smallest whole power, negative, zero or positive, that keeps the gap at least 8 CSS pixels on screen; a step of 1 steps by 2. Minor lines and marks SHALL be invisible at a gap of 8 CSS pixels, fully drawn from 16, and fade linearly in between. Major lines and marks SHALL always be fully drawn.

#### Scenario: Zooming out
- **WHEN** the spacing is 20, the step between levels is 5 and the zoom falls from 1 to 0.3
- **THEN** the drawn positions are 100 world units apart, so each fifth position of the finer level remains, and the major positions are 500 apart

#### Scenario: Zooming in
- **WHEN** the zoom rises from 0.3 back to 1
- **THEN** the finer level with positions 20 world units apart is drawn again

#### Scenario: Zooming in past the spacing
- **WHEN** the spacing is 20, the step between levels is 5 and the zoom rises to 4
- **THEN** the drawn positions are 4 world units apart (16 CSS pixels), every fifth one on the 20-unit positions, and at zoom 1000 they are 0.032 world units apart (32 CSS pixels)

#### Scenario: Default look unchanged
- **WHEN** the base spacing is between 8 and 40 CSS pixels apart on screen (zoom 0.4 to just under 2 with the defaults)
- **THEN** the drawn level is the base spacing

#### Scenario: Fading in
- **WHEN** the drawn positions are 12 CSS pixels apart on screen
- **THEN** the minor lines or marks are drawn at half opacity

### Requirement: Grid marks on device pixels
The built-in background SHALL place the centre of each dot and each cross on the centre of a device pixel at every pixel ratio. A dot SHALL be a square of a whole number of device pixels with its edges on device pixel edges, and a cross SHALL be drawn with lines one device pixel wide.

#### Scenario: Dots at pixel ratio 1.5
- **WHEN** dots are drawn at a pixel ratio of 1.5
- **THEN** a minor dot is 2 by 2 device pixels, a major dot 3 by 3, and every dot edge has a whole device coordinate

#### Scenario: Crosses at pixel ratio 1.5
- **WHEN** crosses are drawn at a pixel ratio of 1.5
- **THEN** every cross centre's device coordinates are an integer plus one half, and each arm ends on a device pixel edge
