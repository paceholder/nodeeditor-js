# Spec Delta

## MODIFIED Requirements

### Requirement: Node geometry contract
A node geometry SHALL supply body bounds, a precise hit shape, and port anchor positions with outward normals in node-local space, independently of the painter. It MAY declare the height and the width of a label drawn upright under the body's world box, centred on it; the band SHALL be at least as wide as that box, and the node's painted bounds SHALL include it. Ports MAY be placed anywhere on or inside the outline.

#### Scenario: Custom port positions
- **WHEN** a geometry places three ports at arbitrary points on a non-rectangular outline
- **THEN** anchor queries return those points transformed to world space with their normals

#### Scenario: Node without ports
- **WHEN** a geometry declares no ports
- **THEN** the node is valid, paintable, and pickable

## ADDED Requirements

### Requirement: Title band of an image symbol
The image-symbol preset SHALL declare a label band for the node's title, 20 world units high by default. The band SHALL be as wide as the title: a width the app measures, or else an estimate from the title's length that is generous for ordinary letters, since core does not measure text. A rename SHALL update the band and the frame of the node's group.

#### Scenario: A title wider than its symbol
- **WHEN** an image-symbol node in a group is renamed to a title wider than its picture
- **THEN** its painted bounds and the group's frame cover the title, centred under the picture

#### Scenario: A title the app measures
- **WHEN** the app gives the image-symbol preset a measured title width
- **THEN** the band has that width instead of the estimate
