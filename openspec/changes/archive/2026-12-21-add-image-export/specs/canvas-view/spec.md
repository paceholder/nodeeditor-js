# Spec Delta

## ADDED Requirements

### Requirement: PNG export of the graph (SHOULD)
A view SHOULD export its graph as a PNG image of a chosen area: the whole content, the visible area, or the selection. The image SHALL be drawn with the view's painters and theme at full detail whatever the view's zoom is, without selection, hover, gesture previews or presence, on the theme's background colour or a transparent one. Exporting SHALL NOT change the view, its viewport, the model or the history.

#### Scenario: Whole content while zoomed out
- **WHEN** a view zoomed out so far that titles and ports are hidden exports its whole content
- **THEN** the image holds every node, with titles and ports, and the view's viewport is unchanged

#### Scenario: Only the selection
- **WHEN** two connected nodes are selected among others and the selection is exported
- **THEN** the image shows those two nodes and the connection between them, without selection marks, and nothing else

#### Scenario: Transparent background
- **WHEN** an export asks for a transparent background
- **THEN** the pixels outside the drawn entities are transparent

### Requirement: Exported area covers what is drawn (SHOULD)
An export of the whole content or of the selection SHOULD cover everything the painters draw for it, also past the entities' bounds, with the chosen padding around it. An export of the visible area SHALL be exactly the part of the world the view shows.

#### Scenario: Drawing past a node's bounds
- **WHEN** a node's painter draws past the node's bounds, such as a title under an image symbol that is wider than its picture, and the whole content is exported
- **THEN** everything the painter drew is in the image, with the padding around it

#### Scenario: Visible area
- **WHEN** the visible area of a view of 600 by 400 CSS pixels is exported at one image pixel per world unit and zoom 1
- **THEN** the image is 600 by 400 pixels

### Requirement: Exports wait for pictures (SHOULD)
An export SHOULD finish only when every picture its painters ask for has loaded at the sharpness the image needs or has failed, or when a settable time limit has passed. Loading pictures for an export SHALL NOT remove pictures the view is showing from its cache.

#### Scenario: Picture still loading
- **WHEN** an export starts before a node's picture has loaded
- **THEN** the image shows the loaded picture

#### Scenario: Picture never arrives
- **WHEN** a picture has not loaded when the time limit passes
- **THEN** the export finishes and lists that picture as missing

### Requirement: Exports report what is missing (SHOULD)
The result of an export SHOULD list the nodes in the exported area whose HTML content was not drawn, the pictures that failed or did not load in time, and the entities whose painter threw. Empty lists SHALL mean that the image is complete.

#### Scenario: HTML content on a node
- **WHEN** a node in the exported area carries HTML content
- **THEN** the result lists that node

#### Scenario: Complete image
- **WHEN** everything in the area was drawn
- **THEN** every list is empty

### Requirement: Impossible exports are rejected (SHOULD)
An export that cannot produce an image SHOULD return a rejection with a reason and SHALL NOT throw or return a blank image. An image above the size limit SHALL be rejected with the largest scale that fits, and an empty area SHALL be rejected as having nothing to export.

#### Scenario: Image too large
- **WHEN** the area at the requested scale exceeds the size limit
- **THEN** the export is rejected and the rejection gives the largest scale that fits

#### Scenario: Nothing selected
- **WHEN** the selection is exported while nothing is selected
- **THEN** the export is rejected as having nothing to export
