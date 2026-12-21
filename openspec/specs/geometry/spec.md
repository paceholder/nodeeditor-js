# geometry Specification

## Purpose

Defines coordinate spaces, transforms, node and port geometry, spatial indexing, and
two-phase hit-testing. Geometry lives in core so painting, picking, anchors, and culling
share one headless, testable contract.

## Requirements

### Requirement: Named coordinate spaces
Public geometry and input contracts SHALL name node-local, world, viewport CSS-pixel, and device-pixel spaces, and SHALL provide conversion and inverse conversion operations between them.

#### Scenario: Round trip between spaces
- **WHEN** a world point is converted to viewport CSS pixels and back at any supported zoom and pan
- **THEN** the result equals the original point within floating-point tolerance

#### Scenario: Device pixels at DPR 2
- **WHEN** the device pixel ratio is 2
- **THEN** a viewport CSS-pixel point converts to device pixels with coordinates doubled and the inverse restores it

### Requirement: One transform convention
Node drawing, bounds, port anchor positions and normals, and hit tests SHALL use one documented transform convention. Persisted geometry SHALL be stored in world or node-local values, never rounded screen positions.

#### Scenario: Persisted values are world values
- **WHEN** a node is moved at fractional zoom and the model is snapshotted
- **THEN** the stored position is a world coordinate independent of zoom and not rounded to screen pixels

### Requirement: Shared node transform
Movement, quarter-turn rotation, and horizontal mirroring of a node SHALL be expressed as one node transform applied identically to painting, bounds, port anchors, anchor normals, and hit shapes.

#### Scenario: Rotated non-square node
- **WHEN** a 25-by-49 node is rotated by each quarter turn with and without mirroring
- **THEN** for every state the painted outline, hit shape, transformed bounds, and port anchors coincide and anchor normals rotate with the node

#### Scenario: Mirrored anchor normal
- **WHEN** a node whose port faces right is mirrored horizontally
- **THEN** the port's anchor moves to the mirrored position and its normal faces left

### Requirement: Node geometry contract
A node geometry SHALL supply body bounds, a precise hit shape, and port anchor positions with outward normals in node-local space, independently of the painter. It MAY declare the height and the width of a label drawn upright under the body's world box, centred on it; the band SHALL be at least as wide as that box, and the node's painted bounds SHALL include it. Ports MAY be placed anywhere on or inside the outline.

#### Scenario: Custom port positions
- **WHEN** a geometry places three ports at arbitrary points on a non-rectangular outline
- **THEN** anchor queries return those points transformed to world space with their normals

#### Scenario: Node without ports
- **WHEN** a geometry declares no ports
- **THEN** the node is valid, paintable, and pickable

### Requirement: Correct under layout and display changes
Coordinate conversion SHALL remain correct under page scroll, nested container offsets, container resize, fractional zoom, high-DPI displays, and moving the window between displays with different pixel ratios.

#### Scenario: Scrolled page with nested offsets
- **WHEN** the editor sits inside a scrolled page and an offset container and the user clicks a port
- **THEN** the pointer resolves to that port's world position

#### Scenario: Pixel ratio change
- **WHEN** the device pixel ratio changes while the editor is mounted
- **THEN** subsequent conversions and hit tests use the new ratio without remount

### Requirement: Two-phase hit-testing
Picking SHALL run a broad-phase bounds query followed by precise shape or distance tests, supporting non-rectangular nodes, thin and custom paths, bundled lanes, and paths whose endpoints are off-screen.

#### Scenario: Click inside bounds but outside shape
- **WHEN** the pointer is inside a diamond node's bounding box but outside the diamond
- **THEN** the node is not hit

#### Scenario: Path with off-screen endpoints
- **WHEN** a connection crosses the viewport with both endpoints outside it and the user clicks its visible segment
- **THEN** the connection is hit

### Requirement: Hit result identity and order
A hit result SHALL identify the entity kind and ID, and for bundled paths whether the assembly or a specific member was hit. Overlapping candidates SHALL be ordered deterministically by documented interactive order.

#### Scenario: Port over node body
- **WHEN** the pointer is over a port glyph drawn on top of its node
- **THEN** the first hit is the port and the node follows it in the candidate list

#### Scenario: Coincident paths
- **WHEN** two parallel connections share the same path under the pointer
- **THEN** both are returned in a deterministic order so a chooser can disambiguate them

### Requirement: Screen-space tolerances
Capture and hit tolerances configured in screen space SHALL be expressed in CSS pixels and SHALL NOT scale with graph zoom or device pixel ratio.

#### Scenario: Port capture radius at different zooms
- **WHEN** the port capture radius is 8 CSS pixels and the zoom changes from 0.5 to 4
- **THEN** the capture area stays 8 CSS pixels on screen

### Requirement: Finite ranges and degenerate inputs
The library SHALL document supported finite coordinate and zoom ranges and SHALL reject non-finite values and non-invertible transforms. Empty graphs, coincident anchors, and zero-size containers SHALL NOT produce NaN transforms or crashes.

#### Scenario: Zero-size container
- **WHEN** a view is mounted in a container of size zero
- **THEN** no transform contains NaN and the view waits for measurable bounds

#### Scenario: Zoom outside range
- **WHEN** a caller requests a zoom of zero or beyond the documented maximum
- **THEN** the request is rejected or clamped as documented and the transform stays invertible

#### Scenario: Coincident anchors
- **WHEN** a connection's two anchors are at the same world point
- **THEN** routing, bounds, and hit tests complete without NaN

### Requirement: Spatial index contract
Core SHALL provide a spatial index behind a documented interface supporting insert, remove, update, rectangle query, and point query over world-space bounds, with no third-party dependency. Implementations SHALL be swappable without changing callers.

#### Scenario: Rectangle query
- **WHEN** the index holds 10k node bounds and a viewport rectangle is queried
- **THEN** exactly the entries intersecting that rectangle are returned

#### Scenario: Alternative implementation
- **WHEN** a test substitutes a brute-force implementation of the index interface
- **THEN** culling and picking results are identical

### Requirement: Incremental index updates
Moving, adding, or removing an entity SHALL update only its own index entries. Ordinary node movement SHALL NOT rebuild the whole index.

#### Scenario: Drag one node
- **WHEN** one node moves during a drag
- **THEN** only that node's entry and the entries of its incident routes are updated

### Requirement: Indexed culling by painted bounds
Visibility culling SHALL query painted bounds (including shadows, labels, arrowheads, and lanes), so partially visible entities and paths crossing the viewport are drawn while fully off-screen entities are skipped. For a path, the culling bounds SHALL be the union of its per-segment boxes, each grown by the painted margin, so a path is culled when none of its segment boxes intersects the viewport, even if its overall bounding box does.

#### Scenario: Label extends into viewport
- **WHEN** a node's body is off-screen but its label's painted bounds intersect the viewport
- **THEN** the node is included in the draw set

#### Scenario: S-curve beside the viewport
- **WHEN** an S-shaped connection's overall bounding box touches the viewport but its stroke, and every one of its margin-grown segment boxes, lies outside it
- **THEN** the connection is not included in the draw set

### Requirement: Deterministic index results
Index query results consumed for painting or picking SHALL be returned in, or sorted into, a deterministic order independent of insertion history.

#### Scenario: Same graph, different insertion order
- **WHEN** two indexes receive the same entries in different orders
- **THEN** the same query yields the same ordered result

### Requirement: Non-finite bounds never reach the spatial index
The geometry scene is the derived set of node and connection bounds, hit shapes and paths that painting and picking query through a spatial index. The scene SHALL leave out (neither paint nor hit) a node or connection whose computed bounds are not finite, and the built-in spatial indexes SHALL refuse a non-finite box with a misuse error, so one bad entry can never hide the others from queries.

#### Scenario: A geometry that returns NaN bounds
- **WHEN** a geometry supplied by the app returns NaN painted bounds for one node among others
- **THEN** that node is not in the scene and a rectangle query and a pick still find every other node

#### Scenario: Inserting a NaN box
- **WHEN** a caller inserts a box with a NaN coordinate into the AABB tree
- **THEN** a misuse error is raised and earlier entries are still found by queries

### Requirement: Enlarged index boxes shrink with their entries
The AABB tree stores each entry under a box enlarged by a margin, so small moves need no tree change. When an entry's new bounds are much smaller than its stored box (the stored box more than twice the width or height of a fresh enlarged box), the tree SHALL store a fitted box.

#### Scenario: A node resized from very large to small
- **WHEN** an entry's bounds change from 10,000 by 10,000 to 10 by 10 at the same centre
- **THEN** the stored box is the small bounds plus the margin

### Requirement: Geometry may declare content dependencies
A node geometry answers bounds, hit shape and port anchors from the node's record. A geometry SHALL be able to declare which content fields (`title`, `status`, `payload`, `capabilities`) its answers depend on, and the scene SHALL rebuild the node and its connections when one of those fields changes. Changes of undeclared content fields SHALL NOT rebuild the node's geometry.

#### Scenario: A geometry sized from the title
- **WHEN** a geometry supplied by the app that declares `title` sizes the node from its title, and the title changes
- **THEN** the scene's node bounds follow the new title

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

### Requirement: Title band of an image symbol
The image-symbol preset SHALL declare a label band for the node's title, 20 world units high by default. The band SHALL be as wide as the title: a width the app measures, or else an estimate from the title's length that is generous for ordinary letters, since core does not measure text. A rename SHALL update the band and the frame of the node's group.

#### Scenario: A title wider than its symbol
- **WHEN** an image-symbol node in a group is renamed to a title wider than its picture
- **THEN** its painted bounds and the group's frame cover the title, centred under the picture

#### Scenario: A title the app measures
- **WHEN** the app gives the image-symbol preset a measured title width
- **THEN** the band has that width instead of the estimate
