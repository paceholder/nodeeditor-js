# Spec Delta

## ADDED Requirements

### Requirement: Design tokens as CSS custom properties
Every scalar look token of the theme (colours, line widths, radii, the font, the port shape, the connection dash, the grid spacing) SHALL have one CSS custom property whose name is the prefix `--nodeeditor-` and the token's key in kebab-case. A view SHALL read these properties from its own element, not from the document root, so that two views on one page can have different themes. A colour property MAY use any CSS colour syntax, including `var()`, `color-mix()` and `light-dark()`; a number property takes a plain number or a length in pixels. A property that is undefined, or whose value is not valid for its token (a colour that is not a colour, a size that is negative or zero where that makes no sense, a font that is not a font), SHALL be ignored for that token. Tokens that tune behaviour rather than looks, and the per-type, per-entity and group override tables, SHALL stay settable in code only.

#### Scenario: A variable sets a token
- **WHEN** the element of a view has `--nodeeditor-node-fill: #fff` and `--nodeeditor-connection-width: 3`
- **THEN** the view paints node bodies white and connections three pixels wide

#### Scenario: An app's own tokens flow in
- **WHEN** the page defines `--surface: #202830` and the editor's element sets `--nodeeditor-node-fill: var(--surface)`
- **THEN** nodes are painted with `#202830`

#### Scenario: Two views, two themes
- **WHEN** two views sit in containers that set different values of `--nodeeditor-background-color`
- **THEN** each paints its own background

#### Scenario: An icon takes the theme's tint
- **WHEN** the element sets `--nodeeditor-icon-tint: color-mix(in oklch, red, blue)` and a node paints a monochrome SVG icon
- **THEN** the icon is drawn in that colour, not untinted, and a change of the property redraws it in the new colour

#### Scenario: Invalid or missing values
- **WHEN** a property holds text that is not a colour, or is not defined
- **THEN** that token keeps the layer below it and no error is raised

### Requirement: Layers of the theme
The theme a view paints with SHALL be built in this order, each layer replacing the tokens it sets: the built-in default, then the CSS custom properties, then the theme given in code (the `theme` option and `setTheme`). A `setTheme` with the replace option SHALL discard the earlier code patches and keep the CSS layer. A scalar set to `undefined` in code SHALL remove the code value for that token, so the layers below apply again. The CSS layer SHALL be switchable off with the `cssTheme` option, which is read when the view is mounted.

#### Scenario: Undefined removes a code value
- **WHEN** the app calls `setTheme({ selectionColor: "blue" })` and later `setTheme({ selectionColor: undefined })` while the CSS sets `--nodeeditor-selection-color: red`
- **THEN** the selection is painted red

#### Scenario: Code wins
- **WHEN** the CSS sets `--nodeeditor-selection-color: red` and the app calls `setTheme({ selectionColor: "blue" })`
- **THEN** the selection is painted blue, and after `setTheme({}, { replace: true })` it is painted red

#### Scenario: No variables, no change
- **WHEN** no `--nodeeditor-` property is defined for a view
- **THEN** it is painted with the built-in default theme as before

#### Scenario: The CSS layer is off
- **WHEN** a view is mounted with `cssTheme: false`
- **THEN** the properties are not read, whatever the page defines

### Requirement: The theme follows the page
A view SHALL read the CSS custom properties again, and repaint when a token changed, when the system colour scheme, contrast preference or forced colours change, when a class, the inline style, or one of the attributes `data-theme`, `data-color-mode`, `data-bs-theme`, `data-mantine-color-scheme` or `data-mode` changes on its element or one of its ancestors (a shadow root counts as part of the chain up to its host), when the view's container first has a size, and when the app calls `refreshTheme`. Several triggers in one turn SHALL cause one read. A re-read that finds no change SHALL repaint nothing, and SHALL cost no more than reading the property values when none of them changed. The first read SHALL happen when the view is mounted, before its first frame, whenever the element is attached; and a change of the effective theme SHALL raise one `"theme"` event.

#### Scenario: Dark mode switches
- **WHEN** the page switches from light to dark by changing a class on the document, and the CSS sets different values for the two
- **THEN** the view repaints with the new values without any call from the app

#### Scenario: Nothing changed
- **WHEN** a class that matters to no property is toggled on the document
- **THEN** no repaint happens and no `"theme"` event is raised

#### Scenario: A stylesheet is swapped
- **WHEN** an app replaces a stylesheet that defines the properties and calls `refreshTheme`
- **THEN** the view repaints with the new values

### Requirement: Installing a theme takes one step
A theme SHALL be installable in one step by an app in either of two forms that carry the same tokens: a block of CSS custom properties (a stylesheet or a class, with no code) or a theme object passed as the `theme` option or to `setTheme`. The two forms of one theme SHALL paint the same.

#### Scenario: Installing a theme in CSS
- **WHEN** an app adds a class that sets the `--nodeeditor-` properties to the container of a view
- **THEN** the view takes the theme without a call into the library

#### Scenario: Both forms paint the same
- **WHEN** one example theme is installed once as CSS and once as a theme object
- **THEN** the painted pixels of the two views are the same

#### Scenario: Installing a theme in code
- **WHEN** an app passes a theme object as the `theme` option of a view
- **THEN** the view is painted with it

### Requirement: Tokens are independent
Each token SHALL have its own built-in default, and setting one token, in CSS or in code, SHALL NOT change the value of another. A theme that wants one colour to follow another SHALL say so in CSS with `var()`; the library SHALL do no colour arithmetic.

#### Scenario: Setting the text colour changes nothing else
- **WHEN** the CSS or the code sets the text colour and nothing for ports and groups
- **THEN** port fills, port outlines and group colours keep their built-in values

#### Scenario: A tie written in CSS
- **WHEN** the element sets `--nodeeditor-port-fill: var(--nodeeditor-text-color)` and `--nodeeditor-text-color: #123456`
- **THEN** port fills are painted `#123456`

### Requirement: Fonts are tokens
The font SHALL be a theme token with a CSS custom property like the colours. A view SHALL ask the browser to load the font the theme names, because a font that only a canvas uses is never fetched otherwise, and SHALL repaint and measure text again when the font is ready.

#### Scenario: A web font only the canvas uses
- **WHEN** the theme names a web font that no element of the page uses
- **THEN** the view asks the browser to load it

#### Scenario: A web font arrives late
- **WHEN** the theme names a web font that is not loaded yet and the font then loads
- **THEN** the view repaints its text with the loaded font

### Requirement: Token reference
The guide SHALL list every CSS-settable token with its CSS name, its kind, its default and its unit where it has one, and a test SHALL fail when the list in the guide and the library's tokens disagree.

#### Scenario: A token is added without a reference entry
- **WHEN** a scalar token is added to the theme and is neither CSS-settable nor listed as code-only
- **THEN** a test fails

#### Scenario: The guide and the library disagree
- **WHEN** the guide lists a variable that no token has, or leaves out one that a token has
- **THEN** a test fails

### Requirement: An icon does not blink when its tint changes
While a monochrome SVG icon with a new tint is being prepared, the view SHALL keep drawing the icon in the tint it showed before, and SHALL draw the new tint as soon as it is ready. A tint that failed to load SHALL be reported as failed and SHALL NOT be covered by the previous one. The previous tint SHALL be released when the cache budget needs the room and the new one is on screen.

#### Scenario: Accent colour changes
- **WHEN** the page changes the tint property of a view that shows an SVG icon, several times in a row
- **THEN** the icon is on screen in every frame, in the previous tint until the next one is ready

#### Scenario: A tint that cannot load
- **WHEN** the new tint fails to prepare
- **THEN** the icon is reported as failed, not drawn in the old tint
