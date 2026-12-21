# Changelog

All notable changes to `@paceholder/nodeeditor-js` are listed here. The project follows
[semantic versioning](https://semver.org/); while the version is 0.x, a minor version may
contain breaking changes.

## Unreleased

## 0.10.0

- Fixed: a status border, and any decoration on a node's outline, has the node's rounded corners instead of square ones. The outline is the body with the corner radius of the node's style when its hit shape is the body's rectangle, and the hit shape as declared otherwise, such as a picture's polygon.
- Fixed: a group's frame no longer shrinks while its members are dragged and grows back on release when a member's title is wider than its symbol. A preview now builds a frame with the scene's own rule, `membersFrame` (the members' bodies with their titles and the wires between them), and moves the dragged nodes with `translateNodeEntry`, which moves every world box of a node entry, both new in core.
- Fixed: a group's frame covers the title under an image symbol also when the title is wider than the picture. The band under the symbol is centred and as wide as the title, estimated from its length (`labelFontSize`, 13 by default) unless you pass a measured `labelWidth(node)` to `createImageSymbolGeometry`; a rename resizes it. A node geometry of your own can declare the width with `labelWidth`.
- Added: `view.exportImage(options)` draws the graph into a PNG `Blob`: the whole content, the visible area or the selection, with the view's painters and theme at full detail whatever the zoom, and without selection, hover, previews or presence. `scale` sets image pixels per world unit (2 by default), `background` the theme's colour or transparent. The content and the selection cover everything the painters draw, so a title wider than its symbol is not cut. It waits for pictures still loading (up to `timeoutMs`, 10 seconds by default) using a cache of its own, so the view's pictures stay cached. The result lists what the image leaves out: nodes with HTML content, pictures that failed or came late, and entities whose painter threw. An empty area is rejected as `nothing-to-export`, an image over the browser's canvas limit as `image-too-large` with the largest scale that fits. The library starts no download; the guide shows how to save or copy the image. The icons and symbols demo has a Save as PNG button.
- Added: the error callback of the scene layer's painters (`fault` in `view/advanced`) also gets the ID of the node, port, connection or group being painted.
- Changed: the zoom, fit and lock buttons (`mountViewControls` and `<ViewControls />`) are drawn in the view's theme instead of as bare browser buttons, in light and dark, and follow theme changes. Your CSS on the `nodeeditor-controls` class names still wins. `applyControlsLook` in `view/advanced` gives the same look to a panel of your own.
- Fixed: a group's frame no longer touches the title drawn under an image-symbol member. A node geometry may declare a label band under its body (`labelBelow`); the image-symbol preset declares one for its title (`labelHeight`, 20 world units by default, 0 for none), and a group frame and the node's painted bounds include it, so `paintedMargin` is no longer needed to keep the title from being culled.
- Changed (breaking): the settings for how the pointer behaves moved from `input.toolOptions` to a mount option of their own, `interaction`, next to `theme`; the React prop has the same name. `view.toolOptions()` and `view.setToolOptions()` are now `view.interactionOptions()` and `view.setInteractionOptions()`, the types `ToolOptions` and `ToolOptionsInput` are `InteractionOptions` and `InteractionOptionsInput`, `DEFAULT_TOOL_OPTIONS` is `DEFAULT_INTERACTION_OPTIONS`, and `resolveToolOptions` in `view/advanced` is `resolveInteractionOptions`. The options themselves and their defaults are unchanged, and the old names are gone.
- Changed (breaking): your own painters on the interaction layer are now added with `view.interactionPainters.add` (was `view.interaction.add`), so `interaction` means only the options above. Repaint them with `view.invalidate("interaction")`, as for the other layers; `view.interaction.invalidate()` is gone. In `view/advanced`, `InteractionLayer` is `InteractionPainters` and `createInteractionLayer` is `createInteractionPainters`.
- Changed (breaking): more names say what a thing is. The mount option and `view.routes` are `routers`, with `RouterRegistry`, `RouterRegistryOptions` and `createRouterRegistry`, since they hold a router per connection kind. The mount option `viewState` and its type `ViewState` are `itemState` and `ItemState`. The snapping mode `"off"` is `"free"`, since port snapping works with it. The type `SceneLayer` is `SceneItemKind`, the geometry scene's option `layerOrder` is `zOrder`, like the view's, and `creationRefusal` of `CommandEnvironment` is `creationRejection`. Nothing behaves differently.
- Removed (breaking): the `gestureBitmap` mount option, its type `GestureBitmapOptions` and the React prop of the same name. A view no longer draws the last frame stretched while you pan or zoom; every scene frame is an exact repaint. `renderStats().scenePaints` is now the number of scene frames painted instead of `{ exact, reused }`.
- Fixed: the outline where ports snap together, the fade where a wire can be grabbed and the point at a wire's loose end follow the port's own shape, size and colour (`portShape`, `portRadius`, `portFill` of its type or the port itself) instead of the theme's. The snap outline also stays outside the port when zoomed in. Each entry of a move preview's `snaps` now names its two ports, `moving` and `target`.
- Added: hold to connect. With the interaction option `holdToConnect` (an object; off by default) next to `portSnapping`, dragging a node until its ports lie on another node's ports and holding it there for `holdMs` (400 ms by default, 0 for at once; an outline around the ports fills meanwhile) joins them; the release connects them, together with the move in one history entry, also when the node has been pulled away again in the same drag. Ports that are already connected to each other are left alone. The connection policy and the connection validator decide: while one pair is rejected or unanswered, none connects, and its reason is shown. Releasing earlier only moves the node.
- Added: the command `moveAndConnect` moves nodes and joins ports in one edit, all or nothing.
- Added: the tool contract has a `tick` input and an optional `needsTicks(state)` for a gesture that waits for time to pass, the effect `request-verdicts` for several pairs, and `plan(command)` on the tool context.
- Changed: a connection whose two ends lie on the same point is no longer drawn as a wire. A joint mark takes its place: the glyphs of its two ports, your own included, filled in the colour of its kind, with an outline in the ports' shape around it while the connection is selected, and its decorations are not drawn. The wire is back when the ends part.
- Fixed: Alt pressed or let go while the pointer rests during a node drag switches snapping at once, also when only the release reports it. Key inputs of the tool contract carry a `time`, as pointer inputs do.
- Added: `endsCoincide(path)` tells whether the two ends of a wire are one point, where no wire is drawn. Picking finds such a connection at that point only.
- Added: a custom ports demo, with a port shape and colour each for water, power, heat and signals.

## 0.9.1

- Fixed: copying a box selection that also took a wire running between two unselected nodes no longer makes a fragment that every paste rejects. Such a wire is left out of the fragment and reported as excluded.
- Changed: zoomed out to the level where nodes are drawn as plain blocks, a picture node is outlined in its icon colour and filled with it at 20%, instead of a solid block of it, so a picture of thin lines weighs about as much as a card.
- Fixed: the `minZoom` fit option is honoured; the view replaced it with its own zoom limit, so `initialFit: { minZoom }` and a fit command with it zoomed out further than asked.
- Fixed: zoomed out to the level where nodes are drawn as plain blocks, a large graph no longer slows to a few frames a second. Since decorations were added, every visible node and connection was set up for decorations even when it had none; now only those with a decoration shown are (10,000 nodes: about 300 ms a frame down to 14 ms).
- Fixed: while a group title is edited in place, the canvas no longer draws the old title under the field, so a shorter text shows no old letters behind it. View state and group painters gain `isEditing` and `state.editing`; an app with its own title editor can set it too.

## 0.9.0

- Changed (breaking): `typeOverrides` and `entityOverrides` are replaced by one table per kind of key: `nodeTypeOverrides`, `portTypeOverrides`, `connectionKindOverrides`, `nodeOverrides`, `portOverrides` and `connectionOverrides`, so a port type and a connection kind of the same name no longer share an entry. A port now takes its node's style first, then its type's and its own, so ports on a node with its own border and fill follow that node. `resolveStyle` and `StyleKey` are replaced by `resolveNodeStyle`, `resolvePortStyle` (which takes the port's node) and `resolveConnectionStyle`, and `Styled`.
- Fixed: port labels on a rotated node turn with the node's title, so labels on its top or bottom edge no longer run into each other. Port glyph painters receive `textDirection`, the way the node's text runs on screen.
- Changed (breaking): new default colours. Blue (`#4ea1f3`) is the one accent for selection and alignment guides; plain wires are a neutral grey (`#7a8396`); the canvas, node fill and node border are darker and softer. The default font is the system font stack. `nodeShadowColor` sets the card shadow.
- Changed (breaking): a theme is complete with its background, node, text and selection colours and its font; every finer value is optional and derived when unset, in one place of the theme layer. New: `nodeHeaderFill`, `nodeDividerColor`, `nodeHoverStroke`, `secondaryTextColor` and `secondaryFont` (port labels and a card's secondary label, 12 px for the default 13), `calloutFill`, `calloutTextColor`. Now derived instead of fixed: `alignmentGuideColor` and `groupJoinColor` (the selection colour, so the join cue is the accent instead of green), `groupStroke` (the node border), `groupTitleColor` (the text colour at 80%). A derived value follows the overrides, so a node type with its own fill gets a header tinted from it. The paint frame and a painter's `style` carry resolved values, so a painter of your own reads finished values; `resolveTheme` is new in `view/advanced`, and `iconTintOf` is gone (read `style.iconTint`). Titles are the font made semibold, the callout and presence labels use the font's family, and a presence label's text is black or white, whichever reads on the person's colour.
- Changed (breaking): wires, borders, the selection and ports follow the zoom like the rest of the scene, the wire being drawn included; below zoom 0.5 they keep half their size so the overview and the minimap stay readable. The theme setting `screenSpaceLines` is replaced by `scaleWithZoom`: on (the default) sizes follow the zoom, off keeps them in CSS pixels. Icons keep their size on screen; group frame painters receive `px` for them.
- Changed (breaking): a port is drawn in one colour, `portFill`, which defaults to the node's border colour: a connected port is a solid disc, a free port a ring around the node fill, both with the same outer edge; a square port has corners of 2. `portStroke` is gone. Port glyph painters receive `connected` and `hovered`. The point at a wire's loose end is drawn as a connected port.
- Added: the port under the pointer grows by 1.4 about its anchor, whatever its glyph, and lifts its node's border; nothing is drawn around it. A glyph that sets `drawsHover` draws that state itself; the built-in glyph grows its mark and not its label.
- Changed: a port's default pointer target is 24 pixels across (`DEFAULT_CAPTURE_RADIUS_PX` is 12, was 8), whatever its glyph's size.
- Changed: while a wire is dragged, the ports within 80 screen pixels of the pointer answer before it reaches them: those the policy rejects fade, and the nearest accepted one grows within 40 pixels, up to 1.8 times, while the wire's loose end turns towards its direction, so the wire no longer jumps when it reaches the port. The port under the wire's end shows no icons any more: the check, cross, ring, padlock, hourglass and fork badges are gone, as are the ring around it and the point the wire's end drew on top of it. Connect and reconnect previews carry the new `nearby` list.
- Changed: a port under a dragged wire's end that rejects it is outlined in the error colour, and a text-only callout pointing at the port says "Can't connect" and the policy's reason; it also says "Checking…" while a validator decides and "Several ways to connect" when a choice is needed. It opens away from the wire, stays inside the view and replaces the outlined text box. The cursor stays a crosshair for the whole drag; it no longer turns into "not allowed", and `"not-allowed"` is gone from `CursorKind` (breaking).
- Changed: the card preset has a tinted header closed by a divider, a semibold title, quieter port labels at 12 units, a soft shadow at full detail and a brighter border under the pointer. The card geometry's new `rowTop` option (default 18) sets the distance from the title bar to the first row's centre, which was half a row (12).
- Changed: a selected node's own border turns the selection colour, `selectionWidth` wide; the second ring with a gap around it is gone.
- Changed: a symbol's label is outlined in the canvas colour, so a wire crossing it no longer hides it. Every resolved style now carries `backgroundColor`, which a type or entity override may set.
- Fixed: a wire's grab cue fades the wire right up to the port's edge and over a selected wire's outline; it used to stop short of the port and leave the outline bright.
- Changed: the minimap's `minimapFill`, `minimapStroke`, `minimapFrameFill` and `minimapFrameStroke` have no fixed default; left unset they follow the scheme (the background colour, the node border colour and the selection colour), so the minimap fits a light page too.
- Changed: a group frame holds its members and the wires between them, grown by the same padding on every side; the title strip no longer adds to the top. The title, the pin and the padlock sit on the frame's top edge in gaps of the border, and the title strip is a band centred on that edge (`titleHeight` now defaults to 20 and sets its height). The title editor opens over the title there, as wide as its text. The frame painter has an optional second method, `paintLegend`, which the view runs above the connections and beneath the nodes; the default painter draws the title and icons there over a halo, so a wire leaving through the top edge passes under the title.
- Changed: a wire from a group member to a node outside the group carries the group's frame in its route end (the new `frame` field), so an orthogonal wire leaves the frame, turns outside it and does not cross it again. An orthogonal route from a port inside its end's body runs to the body's edge before the clearance counts. Wires inside one group are unchanged. New in core: `exitFrame`, which tells the frame an end leaves; straight and curved routers ignore it.
- Added: decorations. The view option `decorations` takes a decoration policy that, given a node with its ports and connections, or a connection with its two ports, two nodes and direction, answers the marks to draw as `{ key, anchor, data? }`. Anchors are points inside a node's body (corners and edge middles), its outline, a port, a wire's end named by its port, a point along a wire, or the whole wire; several at one anchor stand in a row in the policy's order. Painters registered by key in `painters.decorations` draw them after the node and wire painters; each says how far it reaches, how much room it takes and which built-in element it follows as the zoom falls (`icon`, `port`, `title`, `secondary-text` or `always`). Answers are kept until the entity or a neighbour changes; `view.invalidateDecorations(ids)` asks again for policies that read app state. A policy that throws for an entity, or a direction policy that throws for a connection, is reported as a `paint-error` and leaves that entity undecorated until it changes; the rest of the frame is drawn. `defaultDecorations` draws the status border, `arrowsAtHeads` puts arrows at a connection's heads, and the painters `"status-border"` and `"arrow"` are registered. The React editor takes the same `decorations` prop.
- Added: connection direction. The model option `connectionDirection` (on `createGraphModel` and `createSyncedModel`) works out which way a connection runs from its kind, ports and nodes: one way from a tail port to a head port, both ways, or none. It is never stored; `model.directionOf(id)` and `model.directionOfProposal(ends, kind)` read it, and it is worked out again only when the connection, its ports or their nodes change. The dataflow entry has the rule from an output to an input, `dataflow.direction`.
- Changed (breaking): a node's `status` is `{ level: "error" | "warning", message? }` instead of a free string, in records, commands (`null` clears it), snapshots and documents. Another level or key fails as `invalid-shape`.
- Changed (breaking): a node's status is shown as a border on its outline (solid in the error colour, dashed in the warning colour) at every detail level, and no longer as dots on its top edge. The padlock of a node a drag cannot move is the group frame's icon inside the body's top-right corner, without a disc. Node painters no longer get `state.diagnostics`, the type `DiagnosticBadge` is gone, and the detail policy has no `diagnostics` or `endpoints` flag.
- Changed (breaking): the preset connection painter draws only the line: the dots at both ends and the `arrowhead` option are gone. An arrow at a wire's head is a decoration driven by the connection direction.
- Added: the loose end of a wire being drawn or moved shows the same port-shaped point as the grab cue while it is off a port, and the wire takes its direction and decorations once the pointer is on a port that accepts it (a moved wire keeps its own from the start).
- Added: a decorations demo, and arrows on the wires of the dataflow demos.
- Added: every gallery page has a light, dark and system switch in its header, kept for the next page.

## 0.8.0

- Added: `view.minimap.setOptions(options | false)` replaces the minimap's placement, inset, width and theme at run time (a field left out returns to its default). The React `minimap` prop now applies all of them without a remount, and `<ViewControls corner="none" />` shows no panel.
- Added: the controls panel for a plain view, `mountViewControls(view, options)` (zoom in, zoom out, fit and lock in a corner or `none`, left-out buttons, names, zoom step; plain buttons with stable class names, inline icons, no stylesheet), and the controller every rendering shares, `createControlsController` in `view/advanced`. The React `ViewControls` now only draws that controller, so both panels behave the same. Changed: one press of a zoom button is now a step of 1.4 (was 1.25; `zoomFactor` still sets it) and zoom and fit buttons ease the viewport. The types `ControlsCorner`, `ControlsButtonName` and `ControlsIcon` are exported from `@paceholder/nodeeditor-js/view` and no longer from the React entry.
- Added: smooth zoom and fit. The commands `view.zoomIn`, `view.zoomOut`, `view.fitAll` and `view.fitSelection` take `smooth: true` and ease the viewport there over a few frames on the view's frame clock (zoom and centre together); quick presses add up, any other change of the viewport (a pan, the wheel, an app call) stops the movement where it is, and with reduced motion the viewport jumps. Without `smooth` they jump as before.
- Added: an opt-in minimap, the view option `minimap` and the handle `view.minimap` (`setPlacement` with a corner or `none`, `setVisible`). It is a small picture in a corner of the view that shows exactly the area the view shows, with the same shape and every node in the same relative place, drawn at the overview level (plain rectangles and wires, no titles, ports or node painters) from the view's own geometry scene, so it builds no second index. It shows no selection or hover and takes no input, a node being dragged stays at rest in it until the drop, and it paints only when the viewport, the size, the theme or the model changes. Options: `placement` (default `"bottom-right"`), `inset`, `width` and a `theme` of the same kind as the view's. New theme tokens `minimapFill` and `minimapStroke` (`--nodeeditor-minimap-fill`, `--nodeeditor-minimap-stroke`) colour its box. The frame scheduler has a fourth layer, `"minimap"`, and the view's `canvases` and `renderStats().layers` have a `minimap` entry. It shows the whole document: every node and wire is fitted into the box, which keeps the main view's shape and width, and a frame marks the area the main view shows. The minimap takes pointer input: dragging the frame pans the main view, and pressing elsewhere on the picture centres the main view there (eased, or at once with reduced motion) and continues as a drag. It never changes the model, the selection or the history, and the wheel over it does nothing; presses over it do not reach the view beneath. Moving the frame repaints no node. The theme tokens `minimapFrameFill` and `minimapFrameStroke` (`--nodeeditor-minimap-frame-fill`, `--nodeeditor-minimap-frame-stroke`) colour the frame. The geometry scene has `contentBounds()`, a box that holds every node, wire and group frame.
- Added: the view option `shareSceneWith` mounts a view on the geometry scene of another view of the same model, so the two build one set of node bounds, port positions, wire paths and one spatial index instead of two. Each view keeps its own viewport, theme, selection and hover; the view takes `geometry`, `routes` and `zOrder` from the one it shares with, and passing them as well throws. The scene is released when the last view that uses it is disposed. The scene has a new `withRaised(raised)` that gives a view its own order of selected nodes over the shared data. The themes demo now mounts its second view this way.
- Changed (breaking): the port field `typeKey` is now `type`, in port records, node type port specs, patches, intents, snapshots and the docs. Nothing else changes.
- Changed (breaking): a connection stores its two ends as `ends`, a pair in the order they were drawn, instead of `from` and `to`. This holds for records, patches, proposals, plans, commands (`reconnect` takes `end: "first" | "second"`), snapshots and paste intents; `model.connect(first, second)` keeps two arguments. The router input has `first` and `second` too.
- Changed: at the overview zoom level an image-symbol node is drawn in its icon colour instead of the card colours. A node painter of your own gets the same with `overviewColor: "icon"`.
- Added: the `hover` event carries `rect` for a port target too: the bounding square of its capture circle, in client pixels, so a popover can be placed at a pin without a second query. `view.portRect(node, port)` answers the same at any time.
- Changed (breaking): ports no longer have a direction; `direction` and the type `PortDirection` are gone. A port may carry a free `signature` (any JSON value) that the library stores, copies and restores and never reads, and an optional `name`, unique within its node; `findPort(reader, node, name)` finds a port by its name. A port without a limit is now unlimited (inputs no longer default to 1). Ports without a placement alternate between the two sides in model order. A snapshot port entry with `direction` fails as an unknown field.
- Added: the optional entry point `@paceholder/nodeeditor-js/dataflow`, which gives ports the meaning input and output. `inputPort` and `outputPort` make port specs with the signature `{ flow: "input" }` and a limit of one, or `{ flow: "output" }` and no limit; `policy()` is the default connection policy with a rule that joins an output to an input of the same type, drawn from either end, lets two ports without a flow join each other, and refuses two inputs, two outputs, or a port with a flow next to one without, as `incompatible` (the rule alone is `compatible`); `card()` puts inputs on the left and outputs on the right, or on any sides, or top and bottom with `layout: "vertical"`; `outputOf`, `inputOf`, `inputsOf`, `outputsOf` and `flowOf` read the graph by flow. It depends on core only, and core, view and react never import it.
- Changed (breaking): the type `Orientation` (`"horizontal" | "vertical"`, the card's `layout`) is renamed `CardLayout`, since an orientation is now a port's angle in degrees.
- Changed (breaking): in snapshots, documents and clipboard text, a port entry has `type` (once `typeKey`) and may have `name`, `signature`, `limit` and `placement`; a connection entry has `ends`, two endpoints in the order drawn, instead of `from` and `to`. An entry with an old key fails as an unknown field.
- Changed (breaking): the default connection policy is generic: equal types, no self-loop, no duplicate in either order, and the limits. It keeps the order in which the ends were drawn and never turns a connection round. The new option `compatible(first, second)` decides whether two ports may meet and replaces the type check; its reason becomes a rejection with the new code `incompatible`. The code `direction-mismatch` is gone. A connection validator must answer the same for both orders of the two ports.
- Changed (breaking): a port placement is a point and an optional `orientation` in degrees (clockwise as seen on screen, 0 to the right, 90 down) instead of the `normal` vector. Its `x` and `y` must be fractions between 0 and 1, checked on creation, on `setPorts` and on load. A snapshot placement with `normal` fails as an unknown field. Port anchors gain `orientation` next to `normal`, and the card places a port that has a placement of its own at that point of the whole card.
- Added: the card geometry takes `sideOf(port, index)`, which names the side (`left`, `right`, `top` or `bottom`) of each port without a placement, for example from its signature. The ports of a side keep model order; left and right keep the fixed row pitch below the title bar, top and bottom spread along the edge. Ports it leaves out alternate between the two sides.
- Changed (breaking): a rectangle selection with Shift now starts a new selection instead of adding to it. The primary modifier still toggles, and Shift with the primary modifier adds.
- Added: the default connection policy takes an optional `kindOf(first, second)` that names the kind of a new connection from its two ports when the proposal names none, and `kindFromSharedType` is a ready-made one (the shared port type, or `default` when the types differ). A theme then colours wires with one `typeOverrides` entry per kind. Nothing changes without the option: the kind stays `default`.
- Changed: selected nodes are drawn and picked above the others, so a dragged node no longer drops behind others on release. The document's paint order is unchanged.
- Changed: the grab cue of a connection is a solid port-like point on the wire by the pointer, with the wire faded only from there to the port; it starts 12 CSS pixels from the wire, and the cursor no longer turns into a hand.
- Fixed: the grab cue of a wire (its faded end and the drag point) stayed where it was on the screen when the view zoomed or panned under a resting pointer. It now moves and scales with the wire and is worked out again for the point now under the pointer, and the cursor of a resting pointer is updated the same way.
- Fixed: a node now covers the ports and port labels of the nodes beneath it, and a covered port can no longer be pressed.
- Added: the tool option `snapMode` (`"grid"` by default, or `"off"`) chooses which snapping the pointer uses. `"off"` stops snapping of moves, resizes and dragged-in items while `gridStep` still sets the arrow-key step. Nothing changes for an app that does not set it.
- Added: the snapping mode `"alignment"`: while a node or group is dragged, a port of the moved nodes levels with a port of another node close to it (a horizontal port levels y, a vertical one x), with a guide line in the new theme token `alignmentGuideColor` (`--nodeeditor-alignment-guide-color`). The tool option `alignmentReach` (default 1) sets how far from the moved nodes to look.
- Added: the tool option `portSnapping` (`false` by default, or `{ radiusPx: 12 }`), a separate option that works with every snapping mode: a moved port is pulled onto a port of another node that comes within the radius, and the pair is ringed. It only moves the node and connects nothing. Its `minAngle` (degrees, default 45) is the smallest angle between the orientations of two ports that may snap, the smaller way round, so ports that face the same way do not snap and `minAngle: 0` lets every pair snap. A port without an orientation snaps with any.

## 0.7.0

Background patterns (dots and crosses) and a grid with levels at every zoom; a `themeKey` prop for the
React editor; polish for drawing connections. Minor version: nothing breaking. The grid now shows
finer lines when zoomed in beyond about 2, and a theme with a light background should set the new
`gridMarkColor` if it uses dots or crosses.

- Changed: the connection being drawn takes the colour of its kind (through `typeOverrides`) as soon as the kind is known: from the first frame when a wire end is moved, and for a new connection once the pointer is on a port that gives a plan.
- Added: a ring in the wire's colour at the end of the solid part of the grab cue of a connection, so the cue shows with a dashed theme too.
- Added: `replacing`, the ID of the connection a reconnect replaces, in the proposal a connection validator receives (and in the `missing` list of an `unverified` result); a reconnect and a new connection have separate verdicts.
- Added: a `themeKey` prop on the React `NodeEditor`; when it changes, the view reads the page's `--nodeeditor-*` custom properties again after the commit, so an app needs no component that calls `refreshTheme()`.
- New: background patterns. The theme token `gridPattern` (CSS `--nodeeditor-grid-pattern`) draws
  the grid as `lines` (the default), `dots` (a small square at each grid point, a larger one at
  each major point), `crosses` (the same small squares, with a small cross at each major point)
  or `none`. Dots and crosses take the new colour `gridMarkColor`
  (`--nodeeditor-grid-mark-color`) and are drawn in whole device pixels. The type `GridPattern`
  is exported from `view`. The themes demo has a background setting.
- Changed: the grid has levels in both directions, for every pattern. It draws the finest level,
  `gridSpacing` times `gridMajorEvery` to any whole power, whose lines or points are at least 8 CSS
  pixels apart; zooming out, the finer level fades out, and zooming in, a finer level fades in.
  Before, the grid never got finer than `gridSpacing`, so far in it became sparse. With the
  defaults the lines look the same up to a zoom of about 2; beyond it finer lines appear.

## 0.6.0

Design tokens: the editor takes its theme from CSS custom properties, with a theming guide; a drop
target for content that an app drags in from outside the view; a dash for connections; fit on
first content. Minor version: breaking for code that sets the seven renamed theme keys, for code
that names the rejection code `host-refused`, and for TypeScript code that names `StoreOptions`
(the first three entries).

- Changed (breaking): seven theme keys have a `Color` suffix, so the CSS names are even:
  `background` is `backgroundColor`, `gridMinor` is `gridMinorColor`, `gridMajor` is
  `gridMajorColor`, `selection` is `selectionColor`, `error` is `errorColor`, `warning` is
  `warningColor` and `groupJoin` is `groupJoinColor`. Code that sets them in `theme` or
  `setTheme`, or reads them from `view.theme()`, must use the new names. No old names are kept.
- Changed (breaking): the rejection code `host-refused` is `backend-rejected`.
- Changed (breaking for TypeScript code that names it): the exported type `StoreOptions` is
  `GraphStructureOptions`. The graph container inside a model is now called the graph structure
  (`GraphStructure`), not the store; this has no other public effect.
- New: design tokens. Every scalar theme token has a CSS custom property, `--nodeeditor-` and the
  key in kebab-case (`nodeFill` is `--nodeeditor-node-fill`), read from the view's own element or
  any ancestor. A colour may use `var()`, `color-mix()`, `light-dark()` or any colour space; the
  view converts it to sRGB. The theme is the built-in default, then these properties, then the
  `theme` option and `setTheme`, which win. The view follows a change of the colour scheme, of the
  contrast preference, of a class, the inline style or a theme attribute on an ancestor of its
  element, and of the fonts; `view.refreshTheme()` covers the rest. New option `cssTheme` (`false`
  turns the layer off) and new view event `"theme"`. The new theming guide explains it, lists
  every property and shows how to use your own design system.
- New: the font is a theme token. The view loads it, repaints when it is ready, and measures text
  again, so a web font that arrives late is handled.
- New: `view.dropTarget` for content that an app drags in from outside the view: `update`,
  `release` and `cancel`. The view draws a ghost (icon and title, snapped like a node move),
  reports early whether a drop would be refused, and raises one `"drop"` event with the app's
  payload and the node's centre and top-left corner. New types `DropTarget`, `DropItem`,
  `DropResult` and `DropEvent`.
- New: the theme token `connectionDash`, a dash pattern for connections in world units, for all
  connections, one connection kind or one connection (`--nodeeditor-connection-dash: 6 3`).
- Changed: `initialFit` on a view whose model is empty at the first layout now waits and fits once
  when the first nodes arrive (a document synced after mount), unless the user panned or zoomed
  first. It did nothing useful before.
- Changed: `setTheme(patch, { replace: true })` returns to the default plus the page's custom
  properties (the same as before when no `--nodeeditor-*` property is defined), and a scalar set
  to `undefined` in a patch takes that code value away instead of setting the token to
  `undefined`.
- Changed: documentation, messages and comments say backend and app code where they said host.
- Fixed: a monochrome SVG icon blinked when its tint changed. It keeps its previous tint on
  screen until the new one is ready.

## 0.5.0

HTML controls on nodes, node content that follows the zoom level, a clearer name for the model
whose document a backend keeps, group pin and a padlock badge. Minor version: breaking for code
that uses the old names of that model, of the ID counters or of the `history` value (see the
first entries), for saved files that have the field `idCursor`, and for node content that must stay visible at every zoom
(pass `minDetail: "overview"`).

- Changed (breaking): the synced model's option value `history: "host"` is `history: "backend"`
  (the backend keeps the undo history). The old value throws an error that names the new one.
- Changed (breaking): the ID generator's state is called the ID counters instead of the ID
  cursor. The saved snapshot field `idCursor` is `idCounters`, and so is the patch field;
  `IdCursor` is `IdCounters` and `EMPTY_CURSOR` is `EMPTY_ID_COUNTERS`; the model's
  `idCursor()` is `idCounters()`; an ID generator's `next` returns `{ id, counters }` instead
  of `{ id, cursor }`, and `observe` and `merge` take and return ID counters. Loading a
  snapshot that still has `idCursor` fails with an error at `idCursor` that names the new
  field; the old field is not read. No old names are kept.
- Fixed: a painter that throws was called again on every frame. It is now skipped for that
  node, connection or port until the entity changes, the painter is replaced or the theme
  changes. A failed node shows a dashed outline in the theme's `error` colour with an error
  badge, and a failed connection a dashed line in that colour. The `paint-error` event is sent
  once, not on every frame.
- Fixed: exporting or saving a synced model wrote edits the backend had not confirmed yet. It
  now writes the confirmed state; the model has `confirmedReader()` for it.
- Changed (breaking): the model whose document a backend keeps has new names.
  `createSnapshotModel` is `createSyncedModel`, `SnapshotModel` is `SyncedModel`,
  `SnapshotModelOptions` is `SyncedModelOptions`, and `pushSnapshot(snapshot, revision)` is
  `syncGraph(graph, revision)`; `PushResult`, `PushOutcome` and `QueuedPush` are `SyncResult`,
  `SyncOutcome` and `QueuedSync`; the option `pushLimits` is `syncLimits`;
  `SnapshotAdapterBaseOptions`, `SnapshotCreationOptions` and `SnapshotHistoryOptions` are
  `SyncAdapterBaseOptions`, `SyncCreationOptions` and `SyncHistoryOptions`; `HostAnswer` is
  `BackendAnswer` and `HostHistoryRequest` is `BackendHistoryRequest`. Behaviour is the same,
  and no old names are kept.
- Changed: HTML content on a node follows the level of detail like the painters: a node
  anchor (and React `NodeOverlay`) shows its element at full detail only. Overlay anchors take
  `minDetail`; `"overview"` shows the element at every zoom. World and viewport anchors keep
  showing at every zoom.
- Changed: HTML content on a node (`overlay.attach` with a `node` anchor, React
  `NodeOverlay`) no longer blocks the node. Only controls in it take a press (form fields,
  buttons, links, editable text, elements marked `data-nodeeditor-control`); a press, wheel
  turn or hover anywhere else acts on the canvas, so the node can be selected and dragged
  through its content. Overlay anchors and `NodeOverlay` take `pointer: "controls" | "all"`;
  `"all"` keeps every press, and stays the default for world and viewport anchors (menus,
  popovers). New type `OverlayPointerMode`.
- Changed: only fields that take typed text keep the editor from taking focus and keys. After
  a click on a checkbox, radio button, slider or button in the page, a press on the canvas
  gives the editor focus and its shortcuts work.
- Changed: the default connection policy's messages name ports by label and nodes by title
  ("Input "in" of Output is full") instead of IDs; codes and entity IDs are unchanged.
- New: rejection code `host-refused` for a validator's own reason; the connect preview shows
  it as an incompatible target with the host's message, not as a padlock.
- Changed: a `currentColor` icon in an image-symbol node takes the theme's `textColor` when
  the theme sets no `iconTint`, instead of black.
- Changed: a selected node that a drag cannot move shows a padlock badge on its top-right
  corner (the group frame's padlock at the same size, on a disc in the warning colour), in one row with the error and warning badges, for as long as the drag lasts; the
  dashed outline the move preview drew around it is gone. Painters see it as
  `state.blocked`, and a host view state can supply `isBlocked`. The padlock and the pin are
  drawn by one shared module, `drawPadlock` and `drawPin` in `view/advanced`.
- Changed: a drag on the empty interior of a group's frame moves the group instead of
  panning; Shift or Ctrl/Cmd still start a marquee there.
- Changed: a member leaves its group by drag only while Ctrl (Cmd on Apple systems) is held,
  judged by the node's centre; a plain drag keeps it in and the frame follows. Dropping a free
  node on a frame still joins it.
- New: group pin, a click on the icon beside the padlock or `setGroupPinned`. A pinned group
  is not moved by hand; dragging it scrolls the view. Group records and snapshots gain
  `pinned`, frame picking the part `pin`, the frame painter input `pinBox`, and core
  `groupPinBox`.
- Tool contract (unstable): the active gesture receives `key-down` and `key-up` of Control
  and Meta.
- Fix: when zoomed out to the overview level, dragging nodes (a selection or a locked group)
  no longer leaves copies of them drawn at their old places until the drop.

## 0.4.0

Reconnecting a wire's end, model-wide capability defaults, tinted icons, corner snapping and
clipboard routing to the host. Minor version: breaking for hosts with delegated node
creation (duplicate is its own intent) and for code that switches over the public tool
types.

- Changed: a port that has reached its attachment limit no longer starts a new connection by
  drag, since the default policy could only refuse the drop. The check uses the port's
  `limit` alone, before the policy is asked, so a host policy that accepts a connection to a
  full port (for example by removing the old wire) can no longer start one from it by drag.
  With the `reconnect` option on, a press on a full port with one wire pulls that wire off;
  otherwise the press selects or moves the node.
- New: reconnecting a wire's end. With the `reconnect` tool option on (`toolOptions: {
  reconnect: {} }`; off by default), dragging a connection near one of its ends (a quarter
  of its length) pulls that end off and moves it to another port as one `reconnect` command
  that keeps the connection's ID. Hovering such a place fades that end of the wire and shows
  a grab point; while dragging, the stored wire is hidden. A press on a port with room still
  draws a new connection; a full port with one wire pulls that wire off instead. Option:
  `onEmptyDrop` (`"cancel"` or `"delete"`). `ReconnectOptions` is exported from `view` and
  `reconnectTool` from `view/advanced`.
- Tool contract (unstable): `ToolContext` gains `evaluateReconnect` and `canDetach`, and
  the `request-verdict` and `validate-wait` effects take an optional `command`.
- Breaking for code that reads the public tool types: `ToolPreview` has a new `reconnect`
  member, so an exhaustive `switch` over `preview.kind` needs a case for it, and the
  resolved `ToolOptions` has a required `reconnect` field (`ReconnectOptions` or `false`).
  `ToolOptionsInput` takes it as optional.
- Model option `capabilityDefaults`: capabilities for every node (for example
  `{ resize: false }`), below the type's and the record's, and `create: false`, which refuses
  create, paste and duplicate for the whole model with `not-creatable` before a delegated
  host is asked. A type with `creatable: true` is exempt. New type `CapabilityDefaults`.
- Monochrome SVG icons can be tinted: `drawAsset(ref, rect, tint)` draws `currentColor` in
  the tint, and the image-symbol painter takes the colour from the new `iconTint` theme token.
  Each tint is cached separately from one resolver call per reference. Raster pictures and
  colours other than plain hex, `rgb()` or `hsl()` forms are drawn untinted.
- Change: with `gridStep` set, a node move snaps the top-left corner of the node's displayed
  box to the grid instead of its centre, so nodes of any size and rotation line up by their
  corner.
- Fix: an overlay anchored to a node now follows the node while it is dragged, instead of
  staying at the old place until the drop.
- Fix: the browser's copy, cut and paste events follow the keymap. A clipboard command
  with no bound chord no longer runs from its native event, so a host that unbinds
  Mod+X no longer loses the selection on Ctrl+X, Shift+Delete or Edit > Cut. With the
  default keymap nothing changes.
- `native: true` on a binding only applies to `edit.copy`, `edit.cut` and `edit.paste`;
  on any other command the key-down runs that command like any other binding.
- The command context has an optional `pointer`: the world position of a mouse or pen
  pointer over the view. A host that replaces `edit.paste` or `edit.duplicate` uses it to
  place the copy.
- Taking over a clipboard command by registering a command under its ID is now a
  documented, tested way to route copy, cut, paste or duplicate to the host. Removing the
  replacement does not bring the built-in back.
- Breaking for hosts with `nodeCreation: "delegated"`: a duplicate reaches `onDelegate` as
  a new `duplicate` intent (node IDs, connection IDs, the IDs of copied groups and the
  offset) instead of a `create-fragment` intent, so the backend can copy the records in
  one operation. Answer plain `accepted`; no placeholder is shown. Paste still sends
  `create-fragment`.

## 0.3.0

Groups: frames around nodes, stored in the document. Minor version: several public unions
and records gained a group member.

- Groups are model records (`GroupRecord`) and a node names its group (`NodeRecord.group`),
  so group edits are undoable patches, go to a host that owns the document, are saved,
  and look the same in every view. A node is in at most one group; a group is never empty.
- Commands `groupNodes`, `ungroup`, `addToGroup`, `removeFromGroup`, `renameGroup`,
  `setGroupLocked`; `moveNodes` can carry membership changes and `deleteEntities` takes
  groups. A locked group moves only as a whole (rejection code `group-locked`).
- In the view: select and drag a frame by its title strip or border, drop a node on a
  frame to add it, drag a member clear of the frame to remove it, click the padlock to
  lock, double-click the title or press F2 to rename, Ctrl/Cmd+G to group and
  Ctrl/Cmd+Shift+G to ungroup. Options under `toolOptions.groups`.
- The frame painter is its own registration (`painters.group`) with theme tokens and
  named group styles.
- Snapshots carry `groups` and a node's `group`; the format version is unchanged and
  documents without groups are written as before.
- Breaking for exhaustive host code: `PatchOp`, `EntityKind`, `HitCandidate`,
  `ContextMenuTarget`, `HoverTarget` and `SelectedEntity` gained a group member;
  `ChangedIds`, `EntityIds`, `SelectionState` and `ScenePaintStats` gained a `groups`
  field; `ThemeTokens` gained the group tokens; `GraphReader` gained `getGroup`, `groups`
  and `groupMembers`.
- New guide `docs/guide-groups.md`.

## 0.2.0

A host application can now own the document. Minor version: painter inputs changed.

- Snapshot model (`createSnapshotModel`): the host keeps the document in its own store.
  The editor shows each edit at once, hands it to the host as an intent (move, resize,
  rotate, mirror, create, delete, connect, disconnect, reconnect) and waits for the answer.
  A rejected edit is rolled back; an unanswered one ends as unknown after `timeoutMs`.
- Pushed snapshots are applied as incremental changes: selection, viewport, history and
  gestures on untouched entities survive. A push with an older revision is ignored.
- Undo can stay local or be owned by the host (`history: "host"`).
- Delegated node creation: when the host names nodes and ports, a placeholder marks the
  drop position until the host answers. Paste and duplicate are handed over as one
  fragment intent.
- Connections are always named by the client. The host must reject a connection between
  ports that are already connected and an ID already in use; both are rolled back.
- `decodeIntents` turns a committed patch into intents; `conflict` and `resync-requested`
  events; the `unconfirmed` flag per entity and the placeholders list for painters.
- Breaking for custom painters: node, port and connection painters receive a required
  `unconfirmed` field, and interaction painters get the view state as a third argument.
- New guide `docs/guide-host-authority.md` and a runnable example in
  `examples/host-authority/`.

## 0.1.0 (2026-11-10)

First release.

- Headless core: graph model with stable IDs, ports and connections, patches and history,
  commands with policy checks, graph snapshots, geometry and a spatial index.
- Canvas2D view: pan and zoom, selection, moving, connecting, resizing, orthogonal routing
  with segment editing, overlays, an image-symbol node preset with rotate and mirror, a
  connection chooser and a context-menu hook.
- React bindings: mount component, provider and hooks, a node-anchored overlay and view
  controls. React 19 is an optional peer dependency.
- ESM only, Node 20 or later, with type declarations for four entry points.
