## ADDED Requirements

### Requirement: Port orientation in degrees
A port placement SHALL be a point on the node (fractions of the unrotated body box) with an optional `orientation`: the direction in degrees in which a wire leaves the port, 0 pointing right and 90 pointing down. Without an orientation the port SHALL face outward from the body at its point. The orientation SHALL replace the outward normal vector in a stored placement. Node rotation and mirroring SHALL apply to the point and the orientation.

#### Scenario: Orientation set by the app
- **WHEN** a port at the middle of the right edge declares `orientation: 90`
- **THEN** wires leave that port downward

#### Scenario: Orientation omitted
- **WHEN** a port at the middle of the left edge declares no orientation
- **THEN** wires leave it to the left

#### Scenario: Rotated node
- **WHEN** a node with a port oriented at 0 is rotated by a quarter turn
- **THEN** wires leave the port downward

### Requirement: The card places a port at its own placement
The card preset SHALL place a port that has a placement of its own at that point of the whole card, title bar included, with its orientation. A port without one follows the rule of the app and then the model-order default.

#### Scenario: Pin at a point of the card
- **WHEN** a card has a port with placement `{ x: 1, y: 0.5, orientation: 0 }`
- **THEN** its anchor is at the middle of the right edge and wires leave to the right

### Requirement: Default anchors come from model order
A port without a placement SHALL get its default anchor from the node type's placement, if any, and otherwise from model order alone: the presets SHALL alternate such ports between the two sides of their layout (left and right, or top and bottom), starting with the first side. No library geometry SHALL read a port's signature. A change of a port's `type`, `name`, `label`, `signature` or `placement` SHALL rebuild the node's geometry, so a rule of the app that reads any of them takes effect at once; a change of the `limit` alone SHALL NOT.

#### Scenario: Unplaced ports alternate
- **WHEN** a horizontal card has three ports without a placement
- **THEN** the first and third are on the left and the second on the right

#### Scenario: Signature change re-places the port
- **WHEN** a card's `sideOf` rule reads the signature and a port's signature changes from `in` to `out`
- **THEN** the port moves to the other side at once

#### Scenario: Any field a rule reads re-places the port
- **WHEN** a card's `sideOf` rule reads the port's `type`, `name` or `label` and `setPorts` changes that field
- **THEN** the port moves to the other side at once, while a change of the `limit` alone does not rebuild the node

### Requirement: App rule for the side of a port on a card
The card preset SHALL accept an optional function `sideOf(port, index)` that returns `left`, `right`, `top`, `bottom` or nothing. A port without a placement SHALL go to the side the function names. A port the function leaves out SHALL follow the model-order default. The function SHALL receive the full port record, so an app can decide from the signature.

#### Scenario: Sides chosen from signatures
- **WHEN** an app's function returns `left` for ports whose signature is `in` and `right` for the others, on a card with two `in` ports and one other
- **THEN** the two `in` ports are on the left and the other on the right, in model order

#### Scenario: Different sides on one card
- **WHEN** the function returns `top` for ports whose signature is `in` and `right` for the others
- **THEN** the `in` ports are spread along the top edge and the others along the right edge, each in model order

#### Scenario: Ports the rule leaves out
- **WHEN** a card has the ports A, B, C and D in this order, the function returns `left` for A and B, `right` for D and nothing for C
- **THEN** C is placed by the default, which alternates the ports without a side and starts on the first side, so C goes to the left below A and B

#### Scenario: A placement of its own wins
- **WHEN** the function returns `left` for a port that has a placement of its own
- **THEN** the port is drawn at its own placement

### Requirement: Ports on a card side keep their spacing
The ports of one side of a card SHALL keep model order and the card's fixed row pitch, so stretching the card does not move them relative to each other.

#### Scenario: Stretching keeps spacing
- **WHEN** such a card is made taller
- **THEN** the distance between its left ports is unchanged
