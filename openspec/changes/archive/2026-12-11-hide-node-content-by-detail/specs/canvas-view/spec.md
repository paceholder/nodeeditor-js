## ADDED Requirements

### Requirement: Node content follows the level of detail
An overlay anchor SHALL accept a minimum level of detail, one of the levels the painters use (full, reduced, minimal, overview). An attached element SHALL be shown only while the view's level of detail is at that level or above, and SHALL be hidden, taking no input, below it. Node anchors SHALL default to full detail, so content on a node goes away at the zoom where painters drop their text; world and viewport anchors SHALL default to overview, so menus and popovers show at every zoom.

#### Scenario: Zooming out hides node content
- **WHEN** a control is attached to a node with no minimum level and the user zooms out below full detail
- **THEN** the control is hidden, and it shows again when the user zooms back in

#### Scenario: A popover beside a node stays
- **WHEN** a popover is attached to a node with the minimum level overview and the user zooms out
- **THEN** the popover stays shown

#### Scenario: Menus show at every zoom
- **WHEN** a menu is attached at a world or viewport point and the user zooms out to overview
- **THEN** the menu stays shown
