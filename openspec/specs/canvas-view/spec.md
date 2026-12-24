# canvas-view Specification

## Purpose

Defines the browser view: Canvas2D rendering with stacked dirty-driven layers, independent
painter and extension registrations, themes and z-order, rendering profiles, the image asset
service, built-in node presets, and DOM overlay and presence slots.

## Requirements

### Requirement: Independent extension contracts
Node painters, port glyph painters, node geometry, connection-path painters and pickers, routing, themes, overlays, and interaction tools SHALL be registered through independent typed contracts. Changing one SHALL NOT require changing another.

#### Scenario: New port glyph only
- **WHEN** an app registers a new port glyph painter for one port type
- **THEN** node-body painters, connection painters, and geometry are unchanged and the new glyph is drawn

#### Scenario: Reuse painter with new geometry
- **WHEN** an app registers a new node geometry and reuses an existing node painter
- **THEN** the node is drawn and picked according to the new geometry

### Requirement: Renderer objects stay behind the boundary
DOM elements, Canvas contexts, Path2D objects, GPU handles, and image objects SHALL NOT appear in the headless model or in snapshots. Renderer-specific objects SHALL remain inside the view layer.

#### Scenario: Snapshot after painting
- **WHEN** a mounted view has painted nodes with image assets and a snapshot is taken
- **THEN** the snapshot is JSON-compatible and contains asset references only, no image or canvas objects

### Requirement: Shared viewport and input ownership
Drawn content and DOM overlays SHALL share one viewport transform and explicit pointer and focus ownership. Invisible or inactive overlays SHALL NOT intercept unrelated graph input.

#### Scenario: Overlay follows pan and zoom
- **WHEN** a focused DOM editor is open on a node and the user zooms
- **THEN** the editor stays aligned with the node's drawn position

#### Scenario: Hidden overlay does not block input
- **WHEN** an overlay is closed or hidden
- **THEN** pointer events at its former position reach the canvas

### Requirement: Targeted invalidation
The view SHALL receive dirty notifications distinguishing geometry, style, content, and asset changes. Theme and value changes SHALL NOT invalidate unrelated topology or routes.

#### Scenario: Theme change
- **WHEN** the theme's selection color changes
- **THEN** the scene repaints without recomputing any route or rebuilding any index

#### Scenario: Status decoration update
- **WHEN** one node's status decoration changes
- **THEN** only that node's painted region is invalidated

### Requirement: Rendering profiles
The view SHALL publish capabilities and limits for a symbol profile (drawn nodes, no per-node DOM) and a React-content profile (interactive React node bodies over drawn connections). Both SHALL use the same model, command, policy, and snapshot contracts; switching profiles SHALL NOT change identities or history.

#### Scenario: Same document, both profiles
- **WHEN** one document is shown in a symbol-profile view and a React-content-profile view
- **THEN** both show the same IDs and connections and edits in either produce the same patches

### Requirement: Image export (SHOULD)
The library SHALL provide PNG and SVG export or an export adapter with bounds and asset-readiness checks. Unsupported custom content SHALL be reported, and React-only bodies SHALL NOT be silently omitted from an export claimed complete. Not an R1 release gate.

#### Scenario: Export with React content
- **WHEN** a view containing React node bodies is exported to PNG
- **THEN** the result reports which bodies were not rendered

### Requirement: Canvas2D stacked layers
The default view SHALL render with Canvas2D using stacked canvases: a background layer (grid), a scene layer (connections, nodes, ports), and an interaction layer (previews, marquee, candidate highlights). Each layer SHALL repaint independently.

#### Scenario: Drag preview repaints only interaction layer
- **WHEN** a connection is being dragged from a port and no committed state changes
- **THEN** only the interaction layer repaints each frame

#### Scenario: Pan repaints background and scene
- **WHEN** the user pans the viewport
- **THEN** the background and scene layers repaint and the model is not touched

### Requirement: Dirty-driven frame scheduling
Repaints SHALL be requested only by dirty notifications and coalesced to at most one per animation frame per layer. Once dirty work and intentional animations finish, no render loop or polling SHALL keep running.

#### Scenario: Many changes in one frame
- **WHEN** ten model changes arrive before the next animation frame
- **THEN** each affected layer repaints once in that frame

#### Scenario: Idle editor
- **WHEN** no input, change, or animation occurs for several seconds
- **THEN** no animation frames are requested

### Requirement: Culled painting
The scene layer SHALL paint only entities whose painted bounds intersect the viewport, using the spatial index, and SHALL draw visible paths whose endpoints are off-screen.

#### Scenario: Large graph navigation
- **WHEN** the viewport shows 1k of 10k nodes
- **THEN** only the visible nodes and the paths intersecting the viewport are painted

### Requirement: Level of detail
The view SHALL support detail levels selected by zoom. Low detail MAY suppress nonessential text and decorations but SHALL preserve attachment and junction distinctions, selection, and discoverable errors. Ports keep a constant on-screen size, so below a configurable port-hiding zoom threshold the view SHALL neither draw ports nor offer them as pick or connection-capture targets, so that a press there pans, selects or moves instead of starting a connection; the threshold MAY be set to zero to always show ports. The lowest level, overview, MAY additionally draw nodes as plain outlines and connections as simplified strokes. At every level connection endpoints SHALL still meet their nodes at the port positions, and selected nodes and connections, error and status indicators, and junction markers SHALL remain visible.

#### Scenario: Zoomed far out
- **WHEN** the zoom drops below the low-detail threshold
- **THEN** labels are hidden while selected nodes, junction markers, and error indicators remain visible

#### Scenario: Ports hidden when zoomed out
- **WHEN** the zoom is below the port-hiding threshold and the user presses where a port anchor lies on an unselected node
- **THEN** no port glyph is drawn there, the pick result contains no port, and the press does not start a connection

#### Scenario: Overview keeps what matters
- **WHEN** the zoom drops below the overview threshold in F-LARGE with one selected node, one selected connection, and one node in error
- **THEN** port glyphs are not drawn, while the selected node and connection are distinguishable and the error indicator is visible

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

### Requirement: Z-order and interactive order
The view SHALL define a default z-order for routes, nodes, ports, labels, groups, decorations, and overlays, with explicit overrides. Picking SHALL follow the documented interactive order.

#### Scenario: Override z-order
- **WHEN** an app configures connections to draw above nodes
- **THEN** connections paint above nodes and picking prefers them where they overlap

### Requirement: Body, painted, and hit bounds
The view SHALL distinguish body bounds, painted bounds, and hit bounds. Painted bounds SHALL include shadows, labels, arrowheads, and bundle lanes and SHALL be used for culling.

#### Scenario: Shadow outside body
- **WHEN** a node paints a shadow beyond its body
- **THEN** its painted bounds include the shadow and its hit bounds do not

### Requirement: Alignment and snap guides (SHOULD)
The library SHALL offer alignment, equal spacing, and snap guides as explicit undoable commands, and an external layout engine MAY propose a batch of positions as one change. Not an R1 release gate.

#### Scenario: Align left
- **WHEN** three selected nodes are aligned left
- **THEN** one patch moves them and one undo restores their positions

### Requirement: Asset service with a resolver from the app
The view SHALL load node images through an asset service that resolves asset references via an app-provided resolver. Painters SHALL reference assets by ID and SHALL NOT load images themselves. The library SHALL NOT fetch any resource without a configured resolver.

#### Scenario: Painter draws an asset
- **WHEN** a painter requests asset `pump-symbol` in a rectangle
- **THEN** the service obtains it through the app's resolver and draws it when ready

#### Scenario: No resolver configured
- **WHEN** no resolver is configured and a node references an asset
- **THEN** no network request is made and a missing-asset placeholder is drawn

### Requirement: Zoom-bucketed bitmap cache
The asset service SHALL rasterize vector (SVG) and raster (PNG, JPEG, WebP) assets into bitmaps per zoom-and-pixel-ratio bucket and reuse them across frames. While a sharper bucket is prepared, the nearest cached bitmap SHALL be drawn.

#### Scenario: Repeated frames reuse bitmaps
- **WHEN** a scene with 500 copies of one SVG symbol is panned
- **THEN** the SVG is rasterized once for the current bucket and frames only copy bitmaps

#### Scenario: Zoom crosses a bucket
- **WHEN** zoom moves into a new bucket
- **THEN** the previous bitmap is drawn scaled until the new one is ready, then the scene repaints sharp

### Requirement: Bounded asset memory
The bitmap cache SHALL be bounded and evict least-recently-used entries. Disposing a view SHALL release its cached bitmaps.

#### Scenario: Cache limit reached
- **WHEN** the cache exceeds its configured budget
- **THEN** the least recently drawn bitmaps are released first

### Requirement: Asset failure states
Missing, failed, or unsafe assets SHALL produce a visible bounded placeholder with a diagnostic and SHALL NOT trigger unbounded retries or alter the document.

#### Scenario: Asset load fails
- **WHEN** the resolver rejects an asset
- **THEN** affected nodes show a placeholder with a diagnostic and their payloads are unchanged

#### Scenario: Active SVG content
- **WHEN** an SVG asset contains scripts or external references and no safe policy of the app resolves it
- **THEN** it is rejected and a placeholder is drawn

### Requirement: Image-symbol node preset
The library SHALL ship an image-symbol node preset: a node drawn as a vector or raster picture with ports placed anywhere on its outline, supporting rotation and mirroring, and labeled independently of the picture.

#### Scenario: Rotated symbol with ports
- **WHEN** an image-symbol node with four outline ports is rotated a quarter turn
- **THEN** the picture, ports, and anchors rotate together and connections follow

### Requirement: Card node preset
The library SHALL ship a card node preset with a title, optional secondary label, and labeled ports in horizontal or vertical layout, as a secondary example built on the same geometry and painter contracts. The card SHALL draw its header in its own fill with a divider line under it, the title in the theme font at weight 600, port labels and the secondary label in the secondary text colour and font, and a hovered node's border in the hover border colour.

#### Scenario: Card with labeled ports
- **WHEN** a card node is created with three labeled ports that carry signatures, and a `sideOf` rule places them on its sides
- **THEN** it is drawn with a title and port labels and its ports are pickable

#### Scenario: Header and hover
- **WHEN** a card is painted, then painted again while hovered
- **THEN** its header is filled with the header fill token and divided by a line in the divider token, and the hovered card's border uses the hover border token

### Requirement: DOM overlay slot
The view SHALL provide a DOM overlay layer, aligned to the viewport transform, for focused editors, app menus, tooltips, and later React node bodies. An overlay element SHALL be anchorable to a world point, to a node, or to a fixed viewport point that stays in place while the view pans and zooms. Overlay content SHALL be created only on explicit mount and SHALL be removed on dispose. Controls in overlay content and overlays that keep every press SHALL handle their own pointer and keyboard input: they SHALL NOT start graph gestures or run graph shortcuts and clipboard commands. Which parts of an overlay take pointer input SHALL follow its pointer mode (see the overlay pointer modes rule).

#### Scenario: Inline editor on a node
- **WHEN** the app opens a text editor overlay for a node
- **THEN** it appears at the node's screen position and is removed when closed or the view is disposed

#### Scenario: Menu fixed on screen
- **WHEN** an app attaches a menu element at the viewport position reported by a context-menu event and the user then zooms with the wheel
- **THEN** the menu stays at the same viewport position, and a click on one of its items starts no graph gesture

#### Scenario: Menu following the graph
- **WHEN** an app attaches a menu at the world position of a context-menu event and the user pans the view
- **THEN** the menu stays at that world position on screen

### Requirement: Presence overlay hook
The view SHALL provide a hook for drawing app-supplied presence data, such as remote cursors and selections, in world coordinates. Presence data SHALL NOT enter the model, patches, snapshots, or history.

#### Scenario: Remote cursor
- **WHEN** the app supplies a remote user's cursor position in world coordinates
- **THEN** it is drawn at that world position, follows pan and zoom, and no model change occurs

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

### Requirement: Initial fit and zoom limits
The view SHALL accept an initial fit option (with padding and maximum fit zoom) that fits the content once, after the container is first measurable, unless an initial viewport is given. When the model has no nodes at that moment, the view SHALL wait and fit once when the first content arrives, from any change origin, unless the user has panned or zoomed in the meantime. The view SHALL accept per-view minimum and maximum zoom, honoured by wheel and pinch zoom, programmatic zoom, and fit commands, within the absolute bounds of the core viewport. The limits SHALL be changeable at runtime, and a zoom outside the new range SHALL be pulled back inside it.

#### Scenario: Fit on first load
- **WHEN** a view is mounted with a model of nodes spread beyond the container and an initial fit
- **THEN** after the first layout all nodes are visible with the padding and the fit happened exactly once

#### Scenario: Document arrives after mount
- **WHEN** a view with an initial fit is mounted on an empty model and a document with nodes spread beyond the container is then synced
- **THEN** the view fits that content once, when it arrives, and a later sync does not fit again

#### Scenario: The user moved first
- **WHEN** the user pans or zooms before the first content arrives
- **THEN** the arriving content is not fitted

#### Scenario: Zoom limits
- **WHEN** the limits are 0.1 and 2 and the user wheel-zooms far in and far out
- **THEN** the zoom never leaves that range, and fit never zooms in past the maximum

#### Scenario: Limits change at runtime
- **WHEN** the limits change from 0.1 to 2 into 0.5 to 1 while the zoom is 1.5
- **THEN** the zoom becomes 1, one viewport notification is raised, and later wheel and fit stay inside the new range

### Requirement: View lock
A view SHALL have a view-local lock state, settable at mount and at runtime, observable by the app. While locked, editing gestures and editing commands SHALL be unavailable with a stated reason; pan, zoom, fit, selection, inspection and hover SHALL keep working. The lock SHALL NOT relax adapter permissions, SHALL NOT produce history entries, and SHALL NOT be serialized.

#### Scenario: Locked view ignores editing gestures
- **WHEN** the view is locked and the user drags a node or a port
- **THEN** nothing is submitted, and the view can still pan, zoom and select

#### Scenario: Unlock restores editing
- **WHEN** the view is unlocked again
- **THEN** editing gestures and commands behave as before

#### Scenario: Locking ends a gesture, unlocking ends none
- **WHEN** the view is locked while a gesture is open, or unlocked while a pan or selection drag is open
- **THEN** the locked case ends the gesture without committing, and the unlocked case lets the open gesture carry on

### Requirement: Painter failures stay contained
A painter is a function the view calls to draw one entity or layer (node, connection, port glyph, background or interaction painter). When a painter throws, the view SHALL restore the canvas state from before the call, SHALL paint the rest of the frame, and SHALL start every later layer paint from a reset canvas state.

#### Scenario: A clipping painter throws once
- **WHEN** a node painter clips the canvas to its node and then throws during one frame
- **THEN** the other visible nodes are painted in that frame and in every later frame, outside that clip

#### Scenario: A throwing layer does not stop the frame
- **WHEN** the scene layer throws during a frame in which the interaction layer is also due
- **THEN** the interaction layer is still painted in that frame

### Requirement: Painter errors are reported
The view SHALL report an error caught from a painter through a `paint-error` view event carrying the layer name and the error, at most once per layer per frame, and SHALL rethrow the error asynchronously when no listener is registered.

#### Scenario: Throwing node painter with a listener
- **WHEN** a node painter throws for two nodes in one frame and a `paint-error` listener is registered
- **THEN** the listener is called once for the scene layer with the first error

### Requirement: Asset cache keeps the visible set
The asset cache holds bitmaps of pictures from the app under a byte budget. A bitmap drawn or stored in the frame being painted or the last painted one is pinned and SHALL NOT be evicted. Evicting an asset's last bitmap SHALL keep its decoded source, so a later draw SHALL NOT call the resolver. Still over budget, it SHALL release whole assets drawn in neither of those frames, least recently drawn first.

#### Scenario: Visible pictures exceed the budget
- **WHEN** eight 512 by 512 pictures stay visible for 120 frames under a 4 MiB budget
- **THEN** the resolver is called eight times and each picture is rasterized once

#### Scenario: An evicted bitmap is drawn again
- **WHEN** an asset's only bitmap was evicted to make room and the asset is drawn again
- **THEN** it is rasterized again from its kept source without a new resolver call

### Requirement: Over-budget visible set is reported
When the pinned bitmaps and the sources of the assets drawn in those two frames alone exceed the asset budget, the cache SHALL keep them, exceeding the budget, and SHALL report in its statistics that it is over budget and how many bytes the frame pins.

#### Scenario: Budget too small for the frame
- **WHEN** the pictures one frame draws need 8 MiB of bitmaps under a 4 MiB budget
- **THEN** the statistics report over budget with at least 8 MiB pinned, and nothing the frame drew is evicted

### Requirement: Asset invalidation
The view SHALL let the app invalidate one asset by reference, or every asset: their cached bitmaps and decoded sources SHALL be released, their failure state cleared, the scene repainted, and the next draw SHALL ask the app's resolver again. A rasterization that fails SHALL also release every other cached size of that asset.

#### Scenario: Swapping a symbol library
- **WHEN** a ready asset is invalidated after the app changed what its resolver returns for it
- **THEN** the next frame calls the resolver again and the new picture is drawn

#### Scenario: Failed rasterization
- **WHEN** rasterizing one size of an asset fails while another size is cached
- **THEN** the asset reads as failed and none of its sizes stays in the cache

### Requirement: Resize without a blank frame
When the view's container changes size, the view SHALL repaint every layer before the browser presents the next frame, so no frame shows the cleared canvases.

#### Scenario: Container resized
- **WHEN** the container grows and no animation frame runs before the browser paints
- **THEN** the background and scene canvases already show the content at the new size

### Requirement: Device-pixel backing store
Each canvas's backing store SHALL take the exact device-pixel size of the container where the browser reports it, and otherwise the CSS size times the device pixel ratio, rounded. The backing area of a canvas SHALL NOT exceed 16 777 216 pixels; above that the view SHALL lower the effective pixel ratio so the area fits and SHALL paint with that ratio.

#### Scenario: Fractional pixel ratio
- **WHEN** the browser reports a device-pixel box that differs from the rounded CSS size times the ratio
- **THEN** the backing store takes the device-pixel box

#### Scenario: Very large container
- **WHEN** a 10 000 by 10 000 CSS-pixel container is shown at pixel ratio 2
- **THEN** each canvas's backing area is at most 16 777 216 pixels and the reported pixel ratio is lowered to match

### Requirement: Grid lines on device pixels
The built-in background grid SHALL place each one-device-pixel line on the center of a device pixel at every pixel ratio.

#### Scenario: Pixel ratio 1.5
- **WHEN** the grid is drawn at a pixel ratio of 1.5
- **THEN** every line's device coordinate is an integer plus one half

### Requirement: Hover repaint on request
A change of the hovered entity SHALL repaint the scene layer only when the node entering or leaving hover is drawn by a node painter that declares it repaints on hover. Painters SHALL always receive the current hover state when the scene paints.

#### Scenario: No painter uses hover
- **WHEN** the pointer moves from one node to another and no node painter declares it repaints on hover
- **THEN** the scene layer is not repainted

#### Scenario: A painter asks for hover
- **WHEN** the pointer enters a node whose painter declares it repaints on hover
- **THEN** the scene repaints and that painter sees the node as hovered

### Requirement: Accessible name option
The view's mount options SHALL include a label that becomes the accessible name of the view's root element, the name assistive technology announces for the editor. Without the option the name SHALL be "Node editor".

#### Scenario: Label given at mount
- **WHEN** a view is mounted with the label "Circuit diagram"
- **THEN** its root's accessible name is "Circuit diagram"

#### Scenario: No label
- **WHEN** a view is mounted without a label
- **THEN** its root's accessible name is "Node editor"

### Requirement: Group frame painter
Painting a group frame SHALL be its own registration, separate from node painters, port glyphs, geometry, routing and path painters, so an app can replace it without touching any of them. The library SHALL ship a default frame painter that draws a filled rounded rectangle, a border, the title, the pin and the padlock icon, with colors from theme tokens. It SHALL draw the title, the pin and the padlock on the frame's top edge, each in a gap of the border, so the border does not run through them in any state. A frame painter MAY paint its title and icons in a second pass that the view runs above the connections and beneath the nodes; the default painter SHALL draw them there over a halo of the background colour, so a wire that leaves the group through its top edge passes under the title instead of through it. A group's style key SHALL select a named style from the theme, and an unknown key SHALL fall back to the default style without an error. By default frames SHALL paint beneath connections and nodes, and picking SHALL prefer a port, node or connection over a frame at the same point. A selected group, a locked group, and a group about to gain a node SHALL each be distinguishable by more than color. Frames outside the visible area SHALL NOT be painted, and at the overview level of detail a frame SHALL be drawn without its title. The pin and the padlock on a frame SHALL be shown exactly while both port labels and ports are shown: below the zoom at which either is hidden, a frame SHALL be drawn without them and without the gap in its border that holds them, and a press where they would be SHALL NOT toggle the pin or the lock. A frame painter that throws SHALL be contained and reported like a failing node painter.

#### Scenario: Replace the frame painter
- **WHEN** an app registers its own group frame painter
- **THEN** frames are drawn by it and node, port and connection painting is unchanged

#### Scenario: Frame beneath nodes
- **WHEN** a node lies inside a group's frame and the user presses on the node
- **THEN** the node is picked, not the group

#### Scenario: Unknown style key
- **WHEN** a loaded group carries a style key the theme does not define
- **THEN** the frame is drawn in the default style and no error is raised

#### Scenario: Frame off screen
- **WHEN** a group's frame lies entirely outside the visible area
- **THEN** its painter is not called

#### Scenario: Wire under the title
- **WHEN** a frame painter with a title pass and a connection are painted
- **THEN** the frame is painted first, then the connection, then the title pass, then the nodes

#### Scenario: Title on the border
- **WHEN** a group titled with one word is painted by the default painter
- **THEN** the title's text lies on the frame's top edge and no border is drawn behind it

### Requirement: Tinted monochrome icons
The asset service SHALL accept an optional tint colour with an asset reference and cache the drawn image by reference, tint and zoom bucket. In an SVG asset `currentColor` SHALL take the tint; without a tint the asset is drawn as it is, a raster asset ignores the tint, and a tint that is not a plain CSS colour is ignored. The resolver SHALL be called once per reference, and invalidating a reference SHALL drop all its tints.

#### Scenario: Two themes, one resolver call
- **WHEN** an SVG icon drawn with `currentColor` is drawn with a light tint and then with a dark tint
- **THEN** the two images have the two colours and the resolver was called once

#### Scenario: Theme change swaps colours only
- **WHEN** the theme's icon tint changes while the nodes keep their asset references
- **THEN** the next frame draws every icon in the new colour and no asset is resolved again

#### Scenario: No tint
- **WHEN** an asset is drawn without a tint
- **THEN** it looks as it does today, and `currentColor` in it is drawn as the browser draws it in an image

#### Scenario: Unsafe tint
- **WHEN** the tint is `red;" onload="x` or any text that is not a plain CSS colour
- **THEN** the asset is drawn without a tint and its markup is unchanged

#### Scenario: Invalidate drops tints
- **WHEN** a reference drawn with two tints is invalidated
- **THEN** both tinted images are released and the next draw asks the resolver again

### Requirement: Padlock inside the title area
A selected node the current drag cannot move SHALL show, during the gesture, the group frame's padlock icon at its on-screen size and line width, without a disc, inside the body's top-right corner, so it covers no other node. It SHALL turn with the node and SHALL be drawn at every detail level.

#### Scenario: Blocked node shows a padlock during the drag
- **WHEN** the user drags a selection in which one node cannot be moved
- **THEN** that node stays in place and shows a padlock inside its top-right corner until the drag ends, and no dashed outline is drawn around it

#### Scenario: Pointer moves do not repaint the scene
- **WHEN** the pointer moves during that drag
- **THEN** only the interaction layer is repainted; the scene layer repaints when the drag starts and when it ends

#### Scenario: Same padlock as a group
- **WHEN** a blocked node and a locked group are painted at any zoom
- **THEN** the node's padlock and the group's padlock are the same icon with the same on-screen size and line width

#### Scenario: Padlock turns with the node
- **WHEN** a blocked node is rotated
- **THEN** its padlock sits inside the rotated body's corner

### Requirement: No dots at connection ends
The preset connection painter SHALL draw only the connection's line. Ports show whether they are connected, so no dot SHALL be drawn at a connection's ends.

#### Scenario: Plain line
- **WHEN** a connection is drawn with the preset painter
- **THEN** nothing is drawn at its ends beyond the line itself

### Requirement: Overlay pointer modes
An overlay anchor SHALL accept a pointer mode, `"controls"` or `"all"`. In `"all"` mode the overlay element SHALL take every pointer event that lands on it. In `"controls"` mode only controls inside it SHALL take pointer events: form fields, buttons, links, editable content, and elements marked with the `data-nodeeditor-control` attribute, including anything inside them. A press, a wheel turn, a context-menu press or a pointer move on any other part of a `"controls"` overlay SHALL act as if it landed on the canvas at that point, and a press there SHALL give the editor focus. Node anchors SHALL default to `"controls"`; world and viewport anchors SHALL default to `"all"`. Keys from overlay content SHALL NOT run graph shortcuts in either mode.

#### Scenario: Drag a node by the padding of its control
- **WHEN** a node carries a `"controls"` overlay with a slider and padding around it, and the user presses on the padding and drags
- **THEN** the node is selected and moves, as a press on the node's body would

#### Scenario: The control keeps its press
- **WHEN** the user drags the slider in that overlay
- **THEN** the slider moves and the node stays where it is

#### Scenario: Wheel over node content
- **WHEN** the user turns the wheel over the padding of a `"controls"` overlay
- **THEN** the view zooms

#### Scenario: A menu keeps every press
- **WHEN** an app menu made of plain `div` items is attached at a viewport point and the user clicks an item
- **THEN** no graph gesture starts

#### Scenario: Overriding the default
- **WHEN** a node overlay is attached with `pointer: "all"` and the user presses on its padding
- **THEN** no graph gesture starts

### Requirement: Default icon tint
A theme without an icon tint SHALL tint monochrome icons with its text colour, so an SVG drawn in `currentColor` is visible on the theme's background without a setting. A theme or override that sets the icon tint SHALL win.

#### Scenario: Default theme
- **WHEN** an SVG icon drawn in `currentColor` is painted with the default theme and no icon tint is set
- **THEN** it is drawn in the theme's text colour

#### Scenario: Own tint wins
- **WHEN** the theme or the node's override sets an icon tint
- **THEN** the icon is drawn in that tint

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

### Requirement: Design tokens as CSS custom properties
Every scalar look token of the theme (colours, line widths, radii, the font, the port shape, the connection dash, the grid spacing) SHALL have one CSS custom property whose name is the prefix `--nodeeditor-` and the token's key in kebab-case. A view SHALL read these properties from its own element, not from the document root, so that two views on one page can have different themes. A colour property MAY use any CSS colour syntax, including `var()`, `color-mix()` and `light-dark()`; a number property takes a plain number or a length in pixels. A property that is undefined, or whose value is not valid for its token (a colour that is not a colour, a size that is negative or zero where that makes no sense, a font that is not a font), SHALL be ignored for that token. Tokens that tune behaviour rather than looks, and the per-type, per-entity and group override tables, SHALL stay settable in code only.

#### Scenario: A variable sets a token
- **WHEN** the element of a view has `--nodeeditor-node-fill: #fff` and `--nodeeditor-connection-width: 3`
- **THEN** the view paints node bodies white and connections three pixels wide

#### Scenario: An app's own tokens flow in
- **WHEN** the page defines `--surface: #202830` and the editor's element sets `--nodeeditor-node-fill: var(--surface)`
- **THEN** nodes are painted with `#202830`

#### Scenario: Two views, two themes
- **WHEN** two views sit in containers that set different values of `--nodeeditor-background-color`
- **THEN** each paints its own background

#### Scenario: An icon takes the theme's tint
- **WHEN** the element sets `--nodeeditor-icon-tint: color-mix(in oklch, red, blue)` and a node paints a monochrome SVG icon
- **THEN** the icon is drawn in that colour, not untinted, and a change of the property redraws it in the new colour

#### Scenario: Invalid or missing values
- **WHEN** a property holds text that is not a colour, or is not defined
- **THEN** that token keeps the layer below it and no error is raised

### Requirement: Layers of the theme
The theme a view paints with SHALL be built in this order, each layer replacing the tokens it sets: the built-in default, then the CSS custom properties, then the theme given in code (the `theme` option and `setTheme`). A `setTheme` with the replace option SHALL discard the earlier code patches and keep the CSS layer. A scalar set to `undefined` in code SHALL remove the code value for that token, so the layers below apply again. The CSS layer SHALL be switchable off with the `cssTheme` option, which is read when the view is mounted.

#### Scenario: Undefined removes a code value
- **WHEN** the app calls `setTheme({ selectionColor: "blue" })` and later `setTheme({ selectionColor: undefined })` while the CSS sets `--nodeeditor-selection-color: red`
- **THEN** the selection is painted red

#### Scenario: Code wins
- **WHEN** the CSS sets `--nodeeditor-selection-color: red` and the app calls `setTheme({ selectionColor: "blue" })`
- **THEN** the selection is painted blue, and after `setTheme({}, { replace: true })` it is painted red

#### Scenario: No variables, no change
- **WHEN** no `--nodeeditor-` property is defined for a view
- **THEN** it is painted with the built-in default theme as before

#### Scenario: The CSS layer is off
- **WHEN** a view is mounted with `cssTheme: false`
- **THEN** the properties are not read, whatever the page defines

### Requirement: The theme follows the page
A view SHALL read the CSS custom properties again, and repaint when a token changed, when the system colour scheme, contrast preference or forced colours change, when a class, the inline style, or one of the attributes `data-theme`, `data-color-mode`, `data-bs-theme`, `data-mantine-color-scheme` or `data-mode` changes on its element or one of its ancestors (a shadow root counts as part of the chain up to its host), when the view's container first has a size, and when the app calls `refreshTheme`. Several triggers in one turn SHALL cause one read. A re-read that finds no change SHALL repaint nothing, and SHALL cost no more than reading the property values when none of them changed. The first read SHALL happen when the view is mounted, before its first frame, whenever the element is attached; and a change of the effective theme SHALL raise one `"theme"` event.

#### Scenario: Dark mode switches
- **WHEN** the page switches from light to dark by changing a class on the document, and the CSS sets different values for the two
- **THEN** the view repaints with the new values without any call from the app

#### Scenario: Nothing changed
- **WHEN** a class that matters to no property is toggled on the document
- **THEN** no repaint happens and no `"theme"` event is raised

#### Scenario: A stylesheet is swapped
- **WHEN** an app replaces a stylesheet that defines the properties and calls `refreshTheme`
- **THEN** the view repaints with the new values

### Requirement: Installing a theme takes one step
A theme SHALL be installable in one step by an app in either of two forms that carry the same tokens: a block of CSS custom properties (a stylesheet or a class, with no code) or a theme object passed as the `theme` option or to `setTheme`. The two forms of one theme SHALL paint the same.

#### Scenario: Installing a theme in CSS
- **WHEN** an app adds a class that sets the `--nodeeditor-` properties to the container of a view
- **THEN** the view takes the theme without a call into the library

#### Scenario: Both forms paint the same
- **WHEN** one example theme is installed once as CSS and once as a theme object
- **THEN** the painted pixels of the two views are the same

#### Scenario: Installing a theme in code
- **WHEN** an app passes a theme object as the `theme` option of a view
- **THEN** the view is painted with it

### Requirement: Fonts are tokens
The font SHALL be a theme token with a CSS custom property like the colours. A view SHALL ask the browser to load the font the theme names, because a font that only a canvas uses is never fetched otherwise, and SHALL repaint and measure text again when the font is ready.

#### Scenario: A web font only the canvas uses
- **WHEN** the theme names a web font that no element of the page uses
- **THEN** the view asks the browser to load it

#### Scenario: A web font arrives late
- **WHEN** the theme names a web font that is not loaded yet and the font then loads
- **THEN** the view repaints its text with the loaded font

### Requirement: Token reference
The guide SHALL list every CSS-settable token with its CSS name, its kind, its default and its unit where it has one, and a test SHALL fail when the list in the guide and the library's tokens disagree.

#### Scenario: A token is added without a reference entry
- **WHEN** a scalar token is added to the theme and is neither CSS-settable nor listed as code-only
- **THEN** a test fails

#### Scenario: The guide and the library disagree
- **WHEN** the guide lists a variable that no token has, or leaves out one that a token has
- **THEN** a test fails

### Requirement: An icon does not blink when its tint changes
While a monochrome SVG icon with a new tint is being prepared, the view SHALL keep drawing the icon in the tint it showed before, and SHALL draw the new tint as soon as it is ready. A tint that failed to load SHALL be reported as failed and SHALL NOT be covered by the previous one. The previous tint SHALL be released when the cache budget needs the room and the new one is on screen.

#### Scenario: Accent colour changes
- **WHEN** the page changes the tint property of a view that shows an SVG icon, several times in a row
- **THEN** the icon is on screen in every frame, in the previous tint until the next one is ready

#### Scenario: A tint that cannot load
- **WHEN** the new tint fails to prepare
- **THEN** the icon is reported as failed, not drawn in the old tint

### Requirement: A selected connection is a plain outline
A selected connection SHALL be drawn as the connection's own line, unchanged, over a wider line in the theme's selection colour whose width is the connection width plus the selection width on each side. A connection whose ends lie on one point, for which no wire is drawn, SHALL show a selection outline around its ports instead. Neither SHALL have no blur, glow or shadow. The guides SHALL describe it this way.

#### Scenario: Selected connection
- **WHEN** a connection is selected
- **THEN** its own line keeps its colour, width and dash, and a solid line in the selection colour is visible on both sides of it, with no soft edge

### Requirement: Background grid patterns
The built-in background SHALL draw the grid in the pattern the theme's grid pattern token selects: lines (the default), dots, crosses, or none (only the background colour). A major point has both grid coordinates multiples of the step between levels. Dots SHALL draw a small square at each minor point and a larger one at each major point; crosses SHALL draw the same small square at minor points and a cross at major points, all in the theme's mark colour.

#### Scenario: Default theme
- **WHEN** a view paints with the default theme
- **THEN** the background shows grid lines as before, with no dots or crosses

#### Scenario: Dots
- **WHEN** the grid pattern is dots, the spacing is 20 world units and the step between levels is 5, at zoom 1
- **THEN** a square of 2 CSS pixels in the mark colour is drawn at world point (100, 100), a square of 1 CSS pixel in the same colour at (20, 100), and no line joins them

#### Scenario: Crosses
- **WHEN** the grid pattern is crosses, the spacing is 20 world units and the step between levels is 5, at zoom 1
- **THEN** a cross with arms of 4 CSS pixels is drawn at world point (100, 100), a square of 1 CSS pixel at (20, 100), and the space between the points shows the background colour

#### Scenario: None
- **WHEN** the grid pattern is none
- **THEN** the background layer is filled with the background colour and nothing else

#### Scenario: Set from CSS
- **WHEN** the element of a view has `--nodeeditor-grid-pattern: dots` and `--nodeeditor-grid-mark-color: #b8b8c0`
- **THEN** the view paints dots in `#b8b8c0`; a pattern that is not lines, dots, crosses or none is ignored and the token keeps the layer below it

### Requirement: Grid density at every zoom
For every pattern, the gap between drawn grid positions SHALL be the grid spacing times the step between levels raised to the smallest whole power, negative, zero or positive, that keeps the gap at least 8 CSS pixels on screen; a step of 1 steps by 2. Minor lines and marks SHALL be invisible at a gap of 8 CSS pixels, fully drawn from 16, and fade linearly in between. Major lines and marks SHALL always be fully drawn.

#### Scenario: Zooming out
- **WHEN** the spacing is 20, the step between levels is 5 and the zoom falls from 1 to 0.3
- **THEN** the drawn positions are 100 world units apart, so each fifth position of the finer level remains, and the major positions are 500 apart

#### Scenario: Zooming in
- **WHEN** the zoom rises from 0.3 back to 1
- **THEN** the finer level with positions 20 world units apart is drawn again

#### Scenario: Zooming in past the spacing
- **WHEN** the spacing is 20, the step between levels is 5 and the zoom rises to 4
- **THEN** the drawn positions are 4 world units apart (16 CSS pixels), every fifth one on the 20-unit positions, and at zoom 1000 they are 0.032 world units apart (32 CSS pixels)

#### Scenario: Default look unchanged
- **WHEN** the base spacing is between 8 and 40 CSS pixels apart on screen (zoom 0.4 to just under 2 with the defaults)
- **THEN** the drawn level is the base spacing

#### Scenario: Fading in
- **WHEN** the drawn positions are 12 CSS pixels apart on screen
- **THEN** the minor lines or marks are drawn at half opacity

### Requirement: Grid marks on device pixels
The built-in background SHALL place the centre of each dot and each cross on the centre of a device pixel at every pixel ratio. A dot SHALL be a square of a whole number of device pixels with its edges on device pixel edges, and a cross SHALL be drawn with lines one device pixel wide.

#### Scenario: Dots at pixel ratio 1.5
- **WHEN** dots are drawn at a pixel ratio of 1.5
- **THEN** a minor dot is 2 by 2 device pixels, a major dot 3 by 3, and every dot edge has a whole device coordinate

#### Scenario: Crosses at pixel ratio 1.5
- **WHEN** crosses are drawn at a pixel ratio of 1.5
- **THEN** every cross centre's device coordinates are an integer plus one half, and each arm ends on a device pixel edge

### Requirement: A node covers the ports beneath it
While ports directly follow nodes in the layer order, as by default, each node SHALL be painted with its own ports, so it hides the ports and labels of nodes painted beneath it. Picking SHALL NOT return a port whose center lies strictly inside a node painted above its own. A port on such a node's edge SHALL stay pickable. With any other layer order no node covers ports.

#### Scenario: Overlapping nodes
- **WHEN** one node lies over a port of another and the user presses there
- **THEN** the port is neither drawn nor picked and the node on top is picked

#### Scenario: Touching nodes
- **WHEN** a port's center lies on the edge of a node above its own
- **THEN** the port is still picked

#### Scenario: Ports configured above all nodes
- **WHEN** the layer order places ports somewhere other than directly after nodes
- **THEN** ports are drawn as one layer and no node covers them

### Requirement: Selected nodes lie on top
The view SHALL draw and pick selected nodes, with their ports, above the nodes that are not selected, keeping the paint order among each. A node SHALL stay on top after a drag for as long as it stays selected and SHALL return to its own place when deselected. This SHALL NOT change the document or add a history entry.

#### Scenario: Dragged under another node's place
- **WHEN** a node is dragged onto a node painted later and released
- **THEN** it stays drawn and picked on top until it is deselected

### Requirement: A failing painter is skipped until something changes
When a node, connection or port painter throws for an entity, the view SHALL NOT call that painter for that entity again until the entity changes, the painter is replaced or the theme changes, and SHALL draw the entity in an error state in the meantime. Other entities SHALL keep rendering with their painters.

#### Scenario: A painter that fails on every call
- **WHEN** a node painter throws on every call and the scene is painted for several frames
- **THEN** the painter was called once, the node shows an error state, and the other nodes are painted

#### Scenario: A fresh try
- **WHEN** the theme changes or the failing painter is replaced
- **THEN** the new painter, or the same painter under the new theme, is called again for that entity

#### Scenario: A failing connection painter
- **WHEN** a connection painter throws on every call
- **THEN** it is called once and the wire is drawn as an error

### Requirement: Views of one model share one geometry scene
A view SHALL be mountable on the geometry scene of another view of the same model, so that the two views build one set of bounds, paths and one spatial index. The view that shares SHALL use the registrations (geometry, routes and layer order) of the view it shares with, and a mismatching option SHALL be rejected at mount. Each view SHALL keep its own viewport, theme, selection and hover. The scene SHALL stay alive until the last view using it is disposed, and disposing any one view SHALL NOT disturb the others. A change of the model SHALL update the scene once, however many views use it, and SHALL mark every view that uses it for repaint.

#### Scenario: Two views, one build
- **WHEN** a second view is mounted on the scene of the first and a node is added to the model
- **THEN** the scene updates once and both views repaint

#### Scenario: Own selection
- **WHEN** a node is selected in the first view
- **THEN** it is selected only in the first view, and the second view paints it unselected

#### Scenario: Mismatching registrations
- **WHEN** a second view asks to share a scene and also passes its own geometry registry
- **THEN** the mount is rejected with a misuse error

#### Scenario: One view goes first
- **WHEN** the first of two views sharing a scene is disposed
- **THEN** the second keeps painting and picking correctly

#### Scenario: Last view disposes the scene
- **WHEN** the last view using a scene is disposed
- **THEN** the scene releases its model subscriptions

### Requirement: Render settings are per view and of one kind
A view, a view sharing another view's scene and the minimap SHALL take the same kind of render settings: the theme (tokens, per-type overrides, CSS custom properties) and the detail thresholds. Each SHALL hold its own values, so two views of one model can differ, and a setting SHALL be changed in one place and affect only the view it belongs to. The minimap's defaults SHALL be the overview level; every other setting it has SHALL be one a view has.

#### Scenario: Two views, two themes
- **WHEN** two views share a scene and one gets a dark theme
- **THEN** only that view repaints in the dark theme

#### Scenario: The minimap takes a view setting
- **WHEN** the minimap is given a theme with a per-type fill
- **THEN** it draws that type in that fill and the main view's colours are unchanged

### Requirement: One accent colour
The default theme SHALL use one accent colour for selection, the marquee, focus, alignment guides and the group a dragged node is about to join, and SHALL draw plain connections in a neutral colour, so the only other hues are error, warning and the app's own.

#### Scenario: Defaults
- **WHEN** a view is mounted without a theme
- **THEN** the selection colour is the accent blue, the alignment guides and a group about to be joined use it too, and the connection colour is a grey

### Requirement: Finer theme values are derived from the core ones
A theme SHALL be complete with its core values: background, node fill, node border, text and selection colours and the font. Each finer value it leaves unset SHALL be worked out from them in one place: the card header fill, divider and hover border, the secondary text colour and font, the port colour, the icon tint, the group border and title colours, the callout's fill and text, the alignment guide colour and the group join colour. A value the theme or an override sets SHALL win over the derived one, and a derived value SHALL follow the values after the overrides. Painters SHALL receive the finished values, so none mixes colours of its own.

#### Scenario: Only core colours
- **WHEN** a theme sets only the background, node, text and selection colours
- **THEN** the card header is the text colour laid over the node fill at 5%, port labels are the text colour at 72% in a font 90% of the title's size, and the guides use the selection colour

#### Scenario: A set value wins
- **WHEN** a theme sets the card header fill
- **THEN** the header is painted in that colour

#### Scenario: An override's own fill
- **WHEN** a node type overrides the node fill and leaves the header fill unset
- **THEN** that type's header is tinted from its own fill

#### Scenario: A tie written in CSS
- **WHEN** the element sets `--nodeeditor-port-fill: var(--nodeeditor-text-color)` and `--nodeeditor-text-color: #123456`
- **THEN** port fills are painted `#123456`

### Requirement: A selected node's border shows the selection
A selected node SHALL be outlined on its own body outline, with no gap, in the selection colour at the selection width, with no glow or shadow, and SHALL NOT get a second ring.

#### Scenario: Selected node
- **WHEN** a node is selected
- **THEN** the selection outline is traced on the node's body box with no gap

### Requirement: Connected ports are filled and free ports hollow
The default port glyph SHALL be filled when the port has at least one connection and drawn as a ring when it has none, with the same outer radius in both states. Both SHALL be drawn in the port's one colour, which defaults to the node's border colour, with nothing around them: a connected port is a solid disc and a free port a ring around the node's fill. The port paint input SHALL say whether the port is connected.

#### Scenario: Same size, different fill
- **WHEN** one port of a node is connected and another is free
- **THEN** the connected one is filled, the free one is a ring, and both have the same outer radius

### Requirement: A hovered port grows around its anchor
The view SHALL draw the port under the pointer at 1.4 times its size around its anchor, for any port glyph, at once and without waiting for any backend answer, and SHALL show a crosshair cursor over a port. Nothing SHALL be drawn around it. A glyph MAY draw its hovered state itself instead; the built-in glyph SHALL grow its mark and leave its label's size and place unchanged.

#### Scenario: Custom glyph
- **WHEN** the pointer is over a port drawn by an app's glyph
- **THEN** the glyph is painted with a scale of 1.4 about the anchor

#### Scenario: Label stays
- **WHEN** the pointer is over a port drawn by the built-in glyph with a label
- **THEN** its mark is drawn 1.4 times its size and its label keeps its size and place

#### Scenario: Nothing around it
- **WHEN** the pointer is over a port
- **THEN** the port is drawn grown and nothing is drawn around it

### Requirement: Widths and port radii follow the zoom
By default the theme's line widths, selection width and port radii SHALL be world units, so wires, borders and ports grow and shrink with the scene, and below zoom 0.5 they SHALL keep half their size on screen. A theme setting SHALL instead keep them their size in CSS pixels at every zoom. Icons such as the padlock and the pin SHALL keep their size on screen at every zoom.

#### Scenario: Zoomed in
- **WHEN** the view zooms from 1 to 4 with the default theme
- **THEN** a 2-unit wire is drawn 8 pixels wide and a 4-unit port 16 pixels in radius

#### Scenario: Zoomed far out
- **WHEN** the view zooms to 0.1 with the default theme
- **THEN** a 2-unit wire is drawn 1 pixel wide

### Requirement: Labels under symbols stay readable
The image-symbol preset SHALL draw its label over a halo of the background colour, so a wire passing under the text does not run through it.

#### Scenario: Wire under a label
- **WHEN** an image-symbol label is painted
- **THEN** its text is stroked in the background colour before it is filled

### Requirement: The answer at a port is put into words in one callout
When the port under the end of the connection being drawn rejects it, is waiting for the backend's answer, or needs a choice, the preview SHALL say so in one callout, and a rejected port SHALL be outlined in the error colour. No icon SHALL be drawn, in the callout or by the port. The callout SHALL:
- have no border and a fill one step off the canvas colour;
- have a small triangle pointing at the port;
- hold text only: for a rejection "Can't connect" and, when known, the reason on a second line; "Checking…" while the backend decides; "Several ways to connect" when a choice is needed;
- open below the port when the wire comes from above it, and above it otherwise;
- be kept inside the view, flipping to the other side or moving sideways when it would not fit.

An accepted port SHALL get no callout and no outline: its growth is its answer.

#### Scenario: Reason shown away from the wire
- **WHEN** a wire drawn from above is rejected at a port with a reason
- **THEN** the port is outlined in the error colour and the callout is drawn below it, inside the view, with both lines and no icon

#### Scenario: Waiting and choosing
- **WHEN** the end of the wire is on a port whose backend answer has not arrived, then on one that needs a choice
- **THEN** the callout says "Checking…", then "Several ways to connect", and neither port is outlined

#### Scenario: Near the view's edge
- **WHEN** the port lies near the bottom edge of the view
- **THEN** the callout flips above the port, and near the right edge it moves left to stay inside

### Requirement: Overrides by kind of key, a port after its node
The theme SHALL keep one override table per kind of key: node types, port types, connection kinds, nodes, ports and connections, so a name used for two kinds of key never shares an entry. An entity's style SHALL be the theme, then its type's or kind's override, then its own. A port's style SHALL take its node's layers first, then its own type's and its own, so a port follows a node that sets its own fill or border unless the port sets them.

#### Scenario: One name, two kinds of key
- **WHEN** the theme overrides the port type "signal" and the connection kind "signal" with different colours
- **THEN** ports of that type and connections of that kind each take their own colour

#### Scenario: A port follows its node
- **WHEN** a node type sets its own border and fill and its ports set nothing
- **THEN** its ports are drawn in that border colour with that fill inside, while a port type's own colour still wins over the node's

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
