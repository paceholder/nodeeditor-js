# view-controls Specification

## Purpose

A view can show a small panel of buttons for zoom in, zoom out, fit and lock. The behaviour is the view's, written once, and every rendering of the panel (plain DOM or a framework component) follows it.

## Requirements

### Requirement: The controls panel
The view SHALL offer a controls panel with four buttons: zoom in, zoom out, fit the whole graph, and a lock toggle. The panel SHALL be opt-in, SHALL sit over the view in a corner of its choice (`top-left`, `top-right`, `bottom-left`, `bottom-right`, default `bottom-left`) or not be shown, and SHALL let an app leave out single buttons, set the accessible name of each button and choose the zoom step of one press (default 1.4, so two presses roughly double the zoom). Every rendering of the panel SHALL take its buttons, names, availability and state from the same controller, so no rendering decides behaviour of its own.

#### Scenario: Default panel
- **WHEN** the panel is turned on with no options
- **THEN** it shows zoom in, zoom out, fit and lock in the bottom-left corner

#### Scenario: A button left out
- **WHEN** the lock button is switched off in the options
- **THEN** the panel shows the other three

#### Scenario: Another corner
- **WHEN** the corner is changed at run time
- **THEN** the panel moves there and keeps its state

### Requirement: The panel looks like the view
Every rendering of the panel SHALL by default draw its buttons in the view's theme: the node fill as background, the node border colour as outline, the text colour for the icons, and the selection colour for keyboard focus and a pressed lock. The look SHALL follow theme changes (the app's `setTheme` and the page's custom properties) and SHALL need no stylesheet from the app. Any CSS rule of the app on the panel's class names SHALL win over that look.

#### Scenario: Theme change
- **WHEN** the app changes the theme's node fill while the panel is shown
- **THEN** the buttons take the new fill

#### Scenario: App CSS wins
- **WHEN** the page sets a background on the buttons' class name
- **THEN** the buttons show that background, not the theme's

### Requirement: Controls run the view's commands
Zoom in, zoom out and fit SHALL run the registered view commands with the smooth option, so a button is unavailable exactly when its command is: zoom in at the maximum zoom, zoom out at the minimum, with the command's reason as the tooltip; they SHALL keep working while the view is locked. The fit button SHALL show all nodes with the configured padding.

#### Scenario: Fit button
- **WHEN** the person presses fit with nodes outside the visible area
- **THEN** the viewport eases to show all nodes with the configured padding

#### Scenario: Zoom buttons follow the limits
- **WHEN** the zoom reaches the configured maximum, by the button or by a command
- **THEN** zoom in is disabled with the reason "Already at the maximum zoom" and zoom out stays enabled

#### Scenario: Zoom while locked
- **WHEN** the view is locked and the person presses zoom in
- **THEN** the view zooms

### Requirement: The lock toggle shows and changes the lock
The lock button SHALL switch the view's lock state and show it as pressed or released from the view's lock event, so it follows a lock set by anything else, and its icon SHALL differ between the two states.

#### Scenario: Lock toggle
- **WHEN** the person presses the lock button
- **THEN** the view becomes locked, the button shows pressed, and pressing it again restores editing

#### Scenario: Locked by the app
- **WHEN** the app locks the view through the view's API
- **THEN** the lock button shows pressed

### Requirement: Presses stay on the panel
A press, a drag or a wheel turn on a button SHALL NOT pan, zoom, select or start any gesture of the view beneath, and the panel SHALL be reachable and operable from the keyboard with an accessible name on every button.

#### Scenario: Press does not pan
- **WHEN** the person presses and drags on a button
- **THEN** the viewport does not change

#### Scenario: Keyboard
- **WHEN** the person tabs to the zoom-in button and presses Enter
- **THEN** the view zooms in
