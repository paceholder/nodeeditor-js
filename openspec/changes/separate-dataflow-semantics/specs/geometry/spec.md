# Spec Delta

## ADDED Requirements

### Requirement: Side placement of ports
A port placement SHALL be either a point (fractions of the unrotated body box, with an optional outward normal) or a side of the body: `left`, `right`, `top` or `bottom`. The card and image-symbol presets SHALL spread the ports that name one side evenly along it in model port order, with the normal pointing out of that side. Node transforms SHALL apply to side placements as to points.

#### Scenario: Two ports on the top side
- **WHEN** an image-symbol node declares two ports with placement `{ side: "top" }`
- **THEN** their anchors lie on the top edge at one third and two thirds of its length, in model order, with normals facing up

#### Scenario: Output on the left of a card
- **WHEN** a card node has a port with role `output` and placement `{ side: "left" }`
- **THEN** the port is drawn and picked on the left edge

### Requirement: Default anchors ignore roles
A port without a placement SHALL get its default anchor from model order alone: the presets SHALL alternate such ports between the two sides of their layout (left and right, or top and bottom), starting with the first side. No library geometry SHALL read a port's role, and a role change SHALL NOT rebuild a node's geometry.

#### Scenario: Unplaced ports alternate
- **WHEN** a horizontal card has three ports without a placement, with roles `input`, `input` and `output`
- **THEN** the first and third are on the left and the second on the right

#### Scenario: Role change does not move anchors
- **WHEN** an unplaced port's role changes
- **THEN** no anchor of its node moves and the node's geometry is not rebuilt
