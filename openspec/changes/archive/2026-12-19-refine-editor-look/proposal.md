# Proposal

## Why

A review of the editor in its light and dark schemes found that its look works against its use:

- The selection colour (orange) and the wire colour (blue) are arbitrary and compete with the colours an app gives its port types.
- A selected node gets a second ring with a gap, so it reads as two shapes.
- Card borders are bright, the header is a translucent wash of the border colour, and the port labels are small and as loud as the title.
- Connected and free ports look the same.
- Wires and ports keep their screen width at every zoom, so a zoomed-in scene has hair-thin wires and tiny ports.
- Hovering a port gives no answer.
- While a wire is dragged, nothing near the pointer says where it can go until the pointer is on a port.
- A wire's grab cue stops short of the port and leaves a selected wire's outline bright.
- A rejection shows a red cross and a line of text in a box that looks like a node.
- Labels under image-symbol nodes are lost where a wire crosses them.
- The minimap keeps its own colours in either scheme.

## What Changes

- **Accent and roles**: blue is the editor's one accent (selection, marquee, focus); red and amber stay for errors and warnings. Plain wires are a neutral grey, so the app's port-type colours are the only other hues.
- **Selection**: a selected node's own border turns the accent, 2 units wide; there is no second ring.
- **Zoom**: line widths, the selection width and port radii follow the zoom like the rest of the scene, down to half their size below zoom 0.5; a theme setting keeps them in CSS pixels instead. Icons keep their screen size.
- **Card**:
  - borders are softer;
  - the header is its own tint with a divider line;
  - the title is 13 px semibold, and port labels are 12 px in a quieter text colour;
  - rows have 18 world units above the first and below the last;
  - a hovered node shows a stronger border;
  - colours a theme leaves unset are derived from the fill, border and text colours.
- **Ports**:
  - a port is drawn in one colour, the node border's by default: a solid disc when connected, a ring when free, with the same outer radius;
  - a hovered port is drawn 1.4 times its size around its anchor, for any glyph, with nothing around it;
  - the cursor is a crosshair over a port;
  - the pointer target of a port is 24 px across.
- **While a wire is dragged**:
  - the ports near the pointer (a bounded screen radius, a bounded count) are checked with the local rules;
  - those that fail are faded;
  - the nearest passing port grows with closeness, up to 1.8 times, and the wire's loose end turns towards its direction, so the wire does not jump onto the port;
  - the backend is still asked only about the port under the pointer;
  - the port under the wire's end shows no icons: a rejecting port is outlined in red, and anything to say is in the callout.
- **Callout**: a single text-only callout replaces the boxed text and the state icons. It has no frame, its fill is a step off the canvas colour, and a small triangle points at the port. A rejection reads "Can't connect" in semibold, then the reason; a pending answer "Checking…"; a needed choice "Several ways to connect". It is placed away from the incoming wire and kept inside the view.
- **Grab cue**: the faded part of a grabbed wire reaches the port's edge and covers a selected wire's outline.
- **Labels under symbols**: a halo of the background colour behind the text.
- **Minimap**: its fill, border and frame colours default to colours derived from the scheme's background, node border and accent.
- **Defaults**:
  - new dark default values;
  - corner radii on one scale (2 square port, 4 controls, 6 node and callout, 10 group);
  - the system font stack;
  - the demos' light scheme follows the same rules.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `canvas-view`: default look, selection outline, card header and type, port states, hover, sizes that follow the zoom, label halo, rejection callout.
- `interaction`: invitations while a wire is dragged, port pointer target, grab cue.
- `minimap`: colours derived from the scheme by default.

## Requirements

Refined: "Card node preset" (canvas-view); "A grab point like a port on a wire that can be pulled off" (interaction); "Minimap look follows the theme and the view's settings" (minimap). Removed: "Tokens are independent" (canvas-view). Added: "One accent colour", "Finer theme values are derived from the core ones", "A selected node's border shows the selection", "Connected ports are filled and free ports hollow", "A hovered port grows around its anchor", "Widths and port radii follow the zoom", "Labels under symbols stay readable", "The answer at a port is put into words in one callout" (canvas-view); "Nearby ports answer while a wire is dragged", "A port's pointer target is 24 pixels across" (interaction).

## Impact

- Theme: new optional tokens `nodeHeaderFill`, `nodeDividerColor`, `nodeHoverStroke`, `secondaryTextColor`, `secondaryFont`, `calloutFill`, `calloutTextColor`, derived when unset, and `alignmentGuideColor`, `groupStroke`, `groupTitleColor`, `groupJoinColor` and `iconTint` derived too; painters read finished values from the resolved theme; `nodeShadowColor`; `portFill` defaults to the node border colour and `portStroke` is removed; `screenSpaceLines` is replaced by `scaleWithZoom`; new default values; the token registry, the token list and the theming reference.
- Painters: card, port glyph, selection decoration, symbol label, connect preview, grab cue, minimap; every painter that sizes lines by the theme.
- Port paint input gains `connected` and `hovered`; group frame paint input gains `px`.
- Tools: the connect tool's nearby check and its cache.
- Thresholds: port pick tolerance.
- Demos: the light scheme in the gallery's page style and the themes demo.
- Tests, docs (view guide, theming reference), changelog with breaking notes (default colours, port colour, sizes that follow the zoom).
- Out of scope: obstacle-aware routing; animation of any kind.
