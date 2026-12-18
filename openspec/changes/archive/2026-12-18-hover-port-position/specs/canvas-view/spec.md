## MODIFIED Requirements

### Requirement: Overlay placement and node rectangle
A node overlay anchor SHALL accept a placement relative to the node's body bounds (top-left default; above, below, left and right outside the body and centred on that edge; the other three corners pinning the element's same corner to the node's corner; centred) with a pixel offset, and the view SHALL report a node's on-screen rectangle as a plain value shaped like a `DOMRect` (position, size and the four edges) so popover libraries can use it as a reference without an adapter. The view SHALL report a port's rectangle in the same shape, as the bounding square of its capture circle, the same size at every zoom, and nothing for an absent port. Overlay content SHALL stay aligned during pan, zoom, and node moves. The wheel and pointer presses over a control in overlay content, or over an overlay that keeps every press, SHALL NOT zoom the canvas or start a canvas gesture; over the empty overlay area, and over the other parts of a `"controls"` overlay, they SHALL act on the canvas.

#### Scenario: Placement above a node
- **WHEN** an element is attached to a node with the "top" placement and the view is zoomed
- **THEN** the element stays centred above the body bounds at the offset distance

#### Scenario: Corner placement
- **WHEN** an element is attached to a node with the bottom-right placement
- **THEN** the element's bottom-right corner sits on the body's bottom-right corner

#### Scenario: Node rectangle as a value
- **WHEN** an app asks for the rectangle of a node
- **THEN** it receives the client-space rectangle of the body bounds with its four edges as well as its position and size, and nothing for an absent node

#### Scenario: Wheel over overlay content
- **WHEN** the pointer is over an attached element that keeps every press, or over a control in a `"controls"` element, and the wheel turns
- **THEN** the canvas does not zoom; over the empty part of the overlay layer, or over the rest of a `"controls"` element, the same wheel zooms

#### Scenario: Port rectangle as a value
- **WHEN** an app asks for the rectangle of a port after the view was zoomed
- **THEN** it receives a square of the same size as before, centred on the port's anchor, and nothing for an absent port
