## MODIFIED Requirements

### Requirement: Theme tokens and overrides
Each view instance SHALL accept theme tokens with overrides for colors, line widths, connection dash patterns, fonts, port shapes, selection, and diagnostics. A connection's dash pattern SHALL be settable as a default for all connections, per connection kind and per connection, like its colour and width. It SHALL be measured in world units, so it scales with the zoom; an empty or absent pattern draws a solid line, and a pattern that is not a list of finite, non-negative numbers SHALL be ignored. No CSS framework SHALL be required of the app.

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

## ADDED Requirements

### Requirement: Overrides by kind of key, a port after its node
The theme SHALL keep one override table per kind of key: node types, port types, connection kinds, nodes, ports and connections, so a name used for two kinds of key never shares an entry. An entity's style SHALL be the theme, then its type's or kind's override, then its own. A port's style SHALL take its node's layers first, then its own type's and its own, so a port follows a node that sets its own fill or border unless the port sets them.

#### Scenario: One name, two kinds of key
- **WHEN** the theme overrides the port type "signal" and the connection kind "signal" with different colours
- **THEN** ports of that type and connections of that kind each take their own colour

#### Scenario: A port follows its node
- **WHEN** a node type sets its own border and fill and its ports set nothing
- **THEN** its ports are drawn in that border colour with that fill inside, while a port type's own colour still wins over the node's
