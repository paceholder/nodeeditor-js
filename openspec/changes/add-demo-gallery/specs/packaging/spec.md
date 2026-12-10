## ADDED Requirements

### Requirement: Demo gallery
The repository SHALL contain a demo gallery: an index page and one small page per feature area, each built only on the public entry points. The live demo site SHALL serve the gallery index at its root and link the performance demo from it, and SHALL serve no page that lacks the gallery's explanation of what it shows. A browser test SHALL mount every gallery demo and fail on any console error.

#### Scenario: Every demo mounts cleanly
- **WHEN** the browser tests run
- **THEN** each demo in the catalog mounts, paints and disposes without a console error and leaves its container empty

#### Scenario: Public API only
- **WHEN** a gallery file imports from the library's source folder instead of a package entry point
- **THEN** a test fails and names the file

#### Scenario: Index lists every demo
- **WHEN** the index page is opened
- **THEN** it links every demo in the catalog and the performance demo

### Requirement: Demo pages explain themselves
Each gallery demo page SHALL show, beside the editor, a short description, steps to try, a link to its source, and, where the demo has them, settings that change it live with a line of explanation each and a legend for what the picture shows.

#### Scenario: A setting changes the demo
- **WHEN** a visitor changes a setting in a demo's side panel
- **THEN** the editor shows the change at once, and the line beside the setting says what it does

### Requirement: README shows the editor
The README SHALL open with a picture of the editor, referenced by an absolute address, that links to the live demo, and SHALL name the live demo address and say that the demo is built from `main`.

#### Scenario: Picture and link
- **WHEN** the README is read on npm or GitHub
- **THEN** a picture of the editor is shown above the first section and links to the live demo
