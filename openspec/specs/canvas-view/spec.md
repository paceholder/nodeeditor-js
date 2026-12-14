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

### Requirement: Gesture bitmap reuse (SHOULD)
The view SHOULD offer an option, off by default, that during a pan or zoom gesture with a large visible set redraws the last painted scene frame translated and scaled to the current viewport instead of repainting every entity, and repaints exactly once the viewport has not changed for a short settle time. While the option is on, picking, selection and committed model changes SHALL behave exactly as without it, and any model change or selection change SHALL trigger an exact repaint. Reuse SHALL stay within a bounded zoom ratio and uncovered area; beyond either, the frame is exact.

#### Scenario: Option off by default
- **WHEN** a view is mounted without the option
- **THEN** every scene frame during pan and zoom is an exact repaint

#### Scenario: Settle repaint
- **WHEN** the option is on and a zoom gesture over F-LARGE at fit-all stops
- **THEN** the scene is repainted exactly within the settle time, and no further frames are requested afterwards

#### Scenario: Long continuous gesture
- **WHEN** the option is on and a zoom or pan continues without pause
- **THEN** exact frames are painted whenever the bounds are exceeded, so the view is never more than the bounded zoom ratio away from an exact frame

#### Scenario: Change during a gesture
- **WHEN** the option is on and a model change arrives during a pan
- **THEN** the next frame is an exact repaint that shows the change

### Requirement: Theme tokens and overrides
Each view instance SHALL accept theme tokens with per-type and per-entity overrides for colors, line widths, connection dash patterns, fonts, port shapes, selection, and diagnostics. A connection's dash pattern SHALL be settable as a default for all connections, per connection kind and per connection, like its colour and width. It SHALL be measured in world units, so it scales with the zoom; an empty or absent pattern draws a solid line, and a pattern that is not a list of finite, non-negative numbers SHALL be ignored. No CSS framework SHALL be required of the app.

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
The library SHALL ship a card node preset with a title, optional secondary label, and labeled ports in horizontal or vertical layout, as a secondary example built on the same geometry and painter contracts.

#### Scenario: Card with labeled ports
- **WHEN** a card node is created with two inputs and one output
- **THEN** it is drawn with a title and port labels and its ports are pickable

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
A node overlay anchor SHALL accept a placement relative to the node's body bounds (top-left default; above, below, left and right outside the body and centred on that edge; the other three corners pinning the element's same corner to the node's corner; centred) with a pixel offset, and the view SHALL report a node's on-screen rectangle as a plain value shaped like a `DOMRect` (position, size and the four edges) so popover libraries can use it as a reference without an adapter. Overlay content SHALL stay aligned during pan, zoom, and node moves. The wheel and pointer presses over a control in overlay content, or over an overlay that keeps every press, SHALL NOT zoom the canvas or start a canvas gesture; over the empty overlay area, and over the other parts of a `"controls"` overlay, they SHALL act on the canvas.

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
Painting a group frame SHALL be its own registration, separate from node painters, port glyphs, geometry, routing and path painters, so an app can replace it without touching any of them. The library SHALL ship a default frame painter that draws a filled rounded rectangle, a border, the title, and the padlock icon, with colors from theme tokens. A group's style key SHALL select a named style from the theme, and an unknown key SHALL fall back to the default style without an error. By default frames SHALL paint beneath connections and nodes, and picking SHALL prefer a port, node or connection over a frame at the same point. A selected group, a locked group, and a group about to gain a node SHALL each be distinguishable by more than color. Frames outside the visible area SHALL NOT be painted, and at the overview level of detail a frame SHALL be drawn without its title and icon. A frame painter that throws SHALL be contained and reported like a failing node painter.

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

### Requirement: Node badges
The scene layer SHALL draw a node's badges after its painter, in the node's own space, at every detail level. Badges SHALL be round, filled, of constant on-screen size, in one row starting centred on the body's top-right corner. An error or warning status SHALL show that badge. A selected node the current drag cannot move SHALL show, during the gesture, a padlock badge holding the group frame's padlock at its on-screen size. Badges SHALL differ by shape and size.

#### Scenario: Blocked node shows a padlock badge during the drag
- **WHEN** the user drags a selection in which one node cannot be moved
- **THEN** that node stays in place and shows a padlock badge on its top-right corner until the drag ends, and no dashed outline is drawn around it

#### Scenario: Pointer moves do not repaint the scene
- **WHEN** the pointer moves during that drag
- **THEN** only the interaction layer is repainted; the scene layer repaints when the drag starts and when it ends

#### Scenario: One row with a constant size
- **WHEN** a node has a padlock badge and an error badge and the view is zoomed in or out
- **THEN** both badges lie on the body's top edge in one row starting at the top-right corner without overlapping, with the same sizes and gaps on screen at every zoom

#### Scenario: Same padlock as a group
- **WHEN** a blocked node and a locked group are painted at any zoom
- **THEN** the node's padlock and the group's padlock are the same icon with the same on-screen size and line width

#### Scenario: Badges turn with the node
- **WHEN** a blocked node is rotated
- **THEN** its badges sit on the rotated body's top-right corner

#### Scenario: Different by shape
- **WHEN** a padlock badge and a warning badge are drawn in the same colour
- **THEN** the padlock badge is a larger disc carrying the padlock icon and the warning badge is a small plain dot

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
