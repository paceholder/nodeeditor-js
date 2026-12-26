# Guide: rendering a model in the browser

Audience: application developers who show a model in the browser.

This page answers how to show a [model](../glossary.md#model) in the browser: mount a
[view](../glossary.md#view), give node types a look, theme it, load pictures, put HTML on
it, and follow what the user does.

Everything here uses two entry points: `@paceholder/nodeeditor-js` for the model, geometry
and other core names, and `@paceholder/nodeeditor-js/view` for the browser view. Each name
has exactly one import path. The building blocks the view is assembled from (frame
scheduler, DOM input, tool router, layer painters, fallback painters) are in
`@paceholder/nodeeditor-js/view/advanced`; mounting and customizing an editor never needs
them.

Related pages: [using the model](using-the-model.md) for the model side,
[architecture](../concepts/architecture.md) for how the parts fit together,
[geometry](../reference/geometry.md) for coordinate spaces and picking, and
[interaction](../reference/interaction.md) for tools, gestures and shortcuts.

## 1. Mounting a view

This section answers how to put a model on the page and take it off again.

```ts
import { createGraphModel } from "@paceholder/nodeeditor-js";
import { mountView } from "@paceholder/nodeeditor-js/view";

const model = createGraphModel();
const container = document.getElementById("editor");
if (!container) throw new Error("#editor is missing");

const view = mountView(container, {
  model,
  initialViewport: { zoom: 1, panX: 130, panY: 90 },
});
```

`mountView(container, options)` fills `container` with its own DOM and returns a
`ViewHandle`. Give the container a size (a block with a height, or a flex child). A
zero-size container is allowed: it paints nothing until it has a size.

All options are optional:

| Option            | Meaning |
| ----------------- | ------- |
| `model`           | Anything with the graph [reader](../glossary.md#reader) plus `change` and `reset` events (a `GraphModel` or a synced model fits). Without it the scene stays empty. |
| `geometry`        | A `GeometryRegistry` (outline, hit shape, port anchors per node type). A fresh one is created if omitted. |
| `painters`        | A `PainterRegistries` set (node, port glyph, connection, group frame and background painters). A fresh one with fallbacks is created if omitted. |
| `theme`           | A theme patch applied over `DEFAULT_THEME` ([section 4](#4-themes-and-overrides)). |
| `assets`          | `{ resolve, budgetBytes?, maxSvgChars? }`: your asset resolver and the cache budget ([section 5](#5-assets-pictures-without-the-library-fetching-anything)). |
| `zOrder`          | Paint order of `"connection"`, `"node"`, `"port"`, bottom to top. Default: connections, nodes, ports. While ports directly follow nodes, each node is painted with its own ports and covers those beneath it. |
| `itemState`       | `{ isSelected(id), isHovered(id), isHidden?(id), isUnconfirmed?(id), isBlocked?(id), placeholders?() }`, merged with the view's own selection and hover, and with what a synced model reports as unconfirmed. Default: nothing extra. |
| `interaction`     | How the view behaves under the pointer: snapping, reconnecting, marquee, wheel, auto-pan, groups ([all options](../reference/interaction.md#8-options)). Default: `DEFAULT_INTERACTION_OPTIONS`. |
| `input`           | Tools, keymap, platform, clipboard options and the connection chooser, or `false` for no input (see [interaction](../reference/interaction.md)). Default: the built-in tools and keymap. |
| `routers`         | A `RouterRegistry`: how each connection kind's path is shaped (Bezier unless you register another router; [section 9](#9-wires-routes-route-editors-and-moving-an-end)). |
| `routeEditors`    | A `RouteEditorRegistry`: the editors that let a user drag a wire's segments ([section 9](#route-editors-shaping-a-wire-segment-by-segment)). |
| `verdicts`        | Where connection verdicts come from. Default: the model's own `verdicts`, present when it was created with a `connectionValidator` ([verdicts](#verdicts-connecting-while-a-validator-decides)). |
| `initialViewport` | `{ zoom, panX, panY }`. |
| `zoomLimits`      | `{ min?, max? }`: narrows the zoom range for this view ([section 8](#8-viewport-picking-and-coordinate-conversion)). |
| `cssTheme`        | `false` turns the CSS layer of the theme off; read at mount ([design tokens](theming.md)). |
| `initialFit`      | `true` or `{ paddingPx, maxZoom }`: fit the content once when the container first has a size, or when the first nodes arrive if the model is still empty then and the user has not moved the view; skipped when `initialViewport` is given ([section 8](#8-viewport-picking-and-coordinate-conversion)). |
| `locked`          | Start with editing refused ([the view lock](#the-view-lock)). Default: unlocked. |
| `label`           | The accessible name of the editor. Default: "Node editor". |
| `frameClock`      | Test seam replacing `requestAnimationFrame`. |

Nothing touches the browser at import time, so you can import this module while
server-rendering. The DOM work starts inside `mountView()`.

The view never copies the graph. It subscribes to the model's committed changes, so undo,
redo, reloads and edits from any source repaint it with no extra code. Several views may
show one model; each owns its own viewport, selection, theme and caches.

### Accessibility

The root (`view.element`) has the role `application` (the editor handles its own keys, so
screen readers pass them through), the role description "node editor" and the accessible
name "Node editor". Pass a localized or more specific name with the `label` option
(`mountView(el, { label: "Circuit diagram" })`), and rename a mounted view with
`view.setLabel(name)`; no argument restores the default. The canvases are hidden from
assistive technology.

### Disposing

```ts
view.dispose(); // safe to call twice
```

`dispose()` removes every observer, event listener, pending frame request, model
subscription, cached bitmap and DOM node the view created. Call it when the component
that holds the view unmounts (the demos do it in their hot-reload hook). `view.disposed`
tells you whether it already happened. Nothing else frees a pending animation frame or a
`ResizeObserver`, so a view that is not disposed leaks.

## 2. Why Canvas2D, and why three canvases

This section answers how the view draws, what each [layer](../glossary.md#layer) holds,
and when each one is redrawn.

There are two broad ways to draw a node editor in a browser:

- **DOM or SVG elements, one per node and wire.** The browser does hit testing, styling
  and text layout, and it is the best fit for editable widgets. But every element is a
  retained object the browser must style, lay out and composite. Thousands of nodes with
  several ports and wires each means tens of thousands of elements, and a pan or a zoom
  touches all of them.
- **Canvas2D.** A `<canvas>` is a bitmap you paint into with calls such as `ctx.fillRect`,
  `ctx.stroke`, `ctx.drawImage` and `ctx.setTransform`. There are no objects per item, so
  the cost follows what is actually drawn, and the view draws only what is visible. The
  browser knows nothing about the items, so hit testing, text editing and accessibility
  are the library's job: picking uses the headless geometry scene, and editors and menus
  go in a DOM overlay.

This library draws the graph with Canvas2D and uses plain DOM only for the few elements
that need it.

### The three layers

The view stacks three canvases and one DOM element. Each canvas is a layer: it is cleared
and redrawn as a whole, and only when something it shows has changed.

| Layer | What it draws | Redrawn when |
| ----- | ------------- | ------------ |
| **background** (bottom) | The grid (or your background painter). | Pan, zoom, theme. |
| **scene** | Group frames, connections, nodes, port glyphs, and the selection outlines, padlocks and decorations on top. | A committed model change, pan, zoom, theme, a painter or geometry registration, an asset that became ready or failed. |
| **interaction** | Transient drawing: drag previews, the marquee, connection candidates, the resize handle, other users' presence, your own interaction painters. | A tool or presence changes, or you call `view.invalidate("interaction")`. |
| **overlay** (top, DOM) | Real HTML elements: inline editors, menus, popovers, content on a node ([section 6](#6-overlays-html-content-on-the-view)). | Repositioned once per painted frame, only when elements are attached. |

The layers are separate so that the expensive part is not redrawn when only a cheap part
changes. Dragging a connection preview or a marquee redraws the interaction canvas, not
the thousands of nodes on the scene canvas underneath; a model edit redraws the scene but
not the grid.

```mermaid
flowchart TB
  overlay["<b>overlay</b> (DOM div)<br/>inline editors, menus, popovers<br/><i>pointer-transparent except attached elements</i>"]
  interaction["<b>interaction</b> canvas<br/>drag previews, marquee, presence<br/><i>redrawn when a tool or presence invalidates it</i>"]
  scene["<b>scene</b> canvas<br/>group frames, connections, nodes, port glyphs<br/><i>redrawn on model edits, pan, zoom, theme, assets</i>"]
  background["<b>background</b> canvas<br/>grid<br/><i>redrawn on pan, zoom, theme</i>"]
  overlay ~~~ interaction ~~~ scene ~~~ background
```

The stack is a `position: relative` root `div` with three absolutely positioned canvases
and the overlay `div`. You reach them as `view.element`, `view.canvases` and
`view.overlayElement` if you need to attach listeners.

### Redrawn only when dirty, once per frame, never when idle

A browser paints on each display refresh (usually 60 times a second) and offers
`requestAnimationFrame(cb)` to run code just before the next paint. The view uses it like
this:

1. Something changes (a model edit, a pan, a theme patch) and marks one or more layers
   *dirty*.
2. The first dirty mark requests one animation frame. Further marks before that frame only
   add to the dirty set.
3. In the frame, each dirty layer is painted once, in the order background, scene,
   interaction, and the set is cleared.
4. If nothing is dirty, no frame is requested. There is no render loop, so an idle editor
   uses no CPU.

Fifty model changes in one tick therefore cost one scene repaint.

```mermaid
sequenceDiagram
  participant M as Model
  participant B as Model binding
  participant S as Frame scheduler
  participant R as requestAnimationFrame
  participant P as Layer painter
  M->>B: "change" (committed edit)
  B->>B: geometry scene updates its caches
  B->>S: markDirty("scene")
  S->>R: request one frame (only if none pending)
  Note over S,R: more marks before the frame just join the set
  R->>S: frame callback
  S->>P: paint each dirty layer once, background to interaction
  P->>P: cull to visible rect, then call node / port / connection painters
  S->>S: clear dirty set, lay out overlay elements, record stats
```

What marks which layer dirty:

| Event                                   | Dirty layers |
| --------------------------------------- | ------------ |
| Committed model change, `reset`, geometry registration change | scene |
| Pan, zoom (`viewport.set/panBy/zoomAt`) | background, scene (interaction too while presence or a resize handle is shown) |
| `setTheme`                              | background, scene |
| Painter registry change                 | scene (the background slot: background) |
| Asset became ready or failed            | scene |
| Container resized or pixel ratio changed | all three, painted at once (see below) |
| Hover moved to or from a node whose painter sets `repaintOnHover` | scene (otherwise nothing) |
| `interactionPainters.add`, `invalidate("interaction")`, `setPresence` | interaction |
| Selection change; a committed change while a resize handle may show | interaction (the handle) |
| Auto-pan frame during a drag | background, scene (the pan), interaction (the preview) |

You can force a repaint with `view.invalidate("scene")` (any of `"background"`, `"scene"`,
`"interaction"`).

### Pixel ratio and sharp lines

A canvas has two sizes: its CSS size on the page and its *backing store*, the actual grid
of pixels. On a HiDPI display the device pixel ratio (DPR) is 2 or more: one CSS pixel is a
2x2 block of physical pixels. A backing store of only the CSS size would be stretched and
look blurry. The view therefore sizes every canvas to `cssSize x dpr` and applies a device
matrix, so you draw in CSS-pixel and world units while the lines stay sharp. Where the
browser reports the exact device-pixel box of the container (Chromium), the view uses that
box, because `cssSize x dpr` rounded can land one pixel off the pixels the browser snapped
the element to, which blurs lines at ratios such as 1.25 or 1.5.

Each canvas's backing area is capped at 16 777 216 pixels (4096 x 4096), the per-canvas
limit of iOS Safari, beyond which a canvas is silently blank there; above it the effective
ratio is lowered and painting follows it. The view watches the DPR: moving the window to
another monitor, or browser zoom, resizes the backing stores and repaints.
`view.metrics()` returns the current `{ width, height, dpr }` (the effective ratio).

Resizing a canvas clears it. The view repaints all three layers inside the resize
observation, which runs after layout and before the browser paints, so a resize never
shows a blank frame. Grid lines, and the centres of grid dots and crosses, are placed on
device-pixel centres, so lines stay one device pixel wide at fractional ratios. Grid dots and
crosses are whole device pixels, so they have sharp edges.

## 3. Giving node types a look: geometry and painters

This section answers how a node type gets its shape and its look, and how to write your
own painter.

A node type needs two independent registrations, and neither requires the other to
change:

```ts
import {
  createCardGeometry,
  createGeometryRegistry,
  createImageSymbolGeometry,
} from "@paceholder/nodeeditor-js";
import {
  createCardPainter,
  createConnectionPainter,
  createImageSymbolPainter,
  createPainterRegistries,
  createPortGlyphPainter,
} from "@paceholder/nodeeditor-js/view";

const geometry = createGeometryRegistry();
geometry.register("pump", createImageSymbolGeometry());
geometry.register("controller", createCardGeometry());

const painters = createPainterRegistries();
painters.nodes.register("pump", createImageSymbolPainter());
painters.nodes.register("controller", createCardPainter());
painters.portGlyphs.register("pipe", createPortGlyphPainter());
painters.connections.replace("default", createConnectionPainter());

const view = mountView(container, { model, geometry, painters });
```

`createConnectionPainter()` draws only the line, and a connection kind without a painter looks
the same. Ports show whether they are connected, so
nothing is drawn at a wire's ends; an arrow at a wire's head is a
[decoration](#decorations-what-the-app-shows-on-nodes-and-wires), placed by the direction
the model gives each connection.

- **Geometry** (core, headless) gives the body bounds, hit shape, painted bounds and port
  anchors in node-local space. Picking and culling use it, so they work without a browser.
- **Painters** (view) only draw. There are five slots: `nodes` keyed by node type,
  `portGlyphs` keyed by the port's `type`, `connections` keyed by connection `kind`,
  the single `group` slot for group frames (see [groups](groups.md)), and the single
  `background` slot (default: the grid, `paintGrid` from
  `@paceholder/nodeeditor-js/view/advanced`).
- The default grid is drawn as lines, dots, crosses or not at all, as the theme's
  `gridPattern` says. `dots` puts a small square at each grid point and a larger one where
  two major lines would cross; `crosses` puts the same small squares at the grid points and
  a small cross where two major lines would cross. Both use the theme's `gridMarkColor`.
- The grid keeps a steady density on screen, in every pattern, at any zoom. Its levels are
  the spacing times `gridMajorEvery` to any whole power (with the defaults: … 0.8, 4, 20,
  100, 500 … world units), and it draws the finest level whose lines or marks are at least 8
  CSS pixels apart. Zooming out, every fifth line or mark stays and becomes the next level;
  zooming in, a finer level appears between them. The finer lines or marks of each level
  fade in as they open up, so the grid stays readable at any zoom.
- Lookups never fail. An unregistered node type gets the placeholder painter, an
  unregistered port type a round dot, an unregistered connection kind a plain stroked path.
- `register(key, painter)` returns a `Result` and rejects `duplicate-type`; `replace`
  overwrites. Changing a registration after mount repaints by itself (`view.painters`
  and `view.geometry` are the same objects you passed in).

Painters are *pure*: they write pixels and nothing else, keep no state between calls and
never write to the model. Any cache (such as text measurement) belongs to the painter
instance, not to a module. Painters never load images or fetch anything themselves; they
ask the `assets` drawer ([section 5](#5-assets-pictures-without-the-library-fetching-anything)).

How a connection's path is shaped is a third registration, the router registry; it is
covered with the other wire settings in
[section 9](#9-wires-routes-route-editors-and-moving-an-end).

### The image-symbol preset

An image-symbol node is a picture (SVG or raster) with ports placed anywhere on it, meant
for physical-system schematics. Three pieces work together:

1. The node type declares its ports with a `placement`: fractions of the body box, `0..1`,
   in the *unrotated* frame. `{ x: 0, y: 0.5 }` is the middle of the left edge,
   `{ x: 1, y: 0.8 }` is on the right edge near the bottom.
2. The geometry (`createImageSymbolGeometry`) turns placements into anchors. A placement
   may give an `orientation` in degrees, the way wires leave (0 right, 90 down,
   clockwise as seen on screen); without one the port faces away from the nearest edge.
3. The painter (`createImageSymbolPainter`) draws the picture to fill the node's body box.

```ts
model.registry.register({
  type: "tank",
  label: "Tank",
  defaultSize: { width: 70, height: 110 },
  ports: () => [
    { type: "pipe", name: "in", placement: { x: 0, y: 0.25 } },
    { type: "pipe", name: "out", placement: { x: 1, y: 0.8 } },
  ],
});
model.createNode("tank", { x: 130, y: 250 }, {
  title: "Feed tank",
  payload: { asset: "tank-symbol" },
});
```

The painter finds the picture through the node's payload field `asset` by default; pass
`createImageSymbolPainter({ assetOf: (node) => ... })` to read it elsewhere. The value is an
opaque reference your asset resolver understands
([section 5](#5-assets-pictures-without-the-library-fetching-anything)), never a URL the
library fetches itself. The painter draws a monochrome SVG icon in the `iconTint` colour
([section 4](#4-themes-and-overrides)).

**Rotation and mirroring.** The node's `rotation` (quarter turns) and `mirrored` flag are
model fields set by `model.rotateNodes([id], 1)` and `model.mirrorNodes([id])`. Painting,
anchors and picking all use *one* transform (mirror, then rotate, then translate), and the
painter draws in node-local space under that transform, so the picture and its ports can
never disagree. The title is the exception by design: it is drawn upright below the node's
on-screen extent whatever the rotation. The geometry reserves a band for it under the body
(`labelHeight`, 20 world units by default, 0 if your painter draws no title): the band is part
of the painted bounds (used for culling) and of a group's frame, but not of the hit shape.
The band is centred under the picture and as wide as the title, never narrower than the
picture, so a long title under a small symbol stays inside its group's frame. Core cannot
measure text, so the width is estimated from the title's length, generously for ordinary
letters (`labelFontSize`, 13 by default, should match your theme's font size). If your app
can measure titles, pass `labelWidth: (node) => width` and the estimate is not used. A
rename resizes the band and the group's frame.
`paintedMargin` adds room on every side for a shadow or a glow.

If the picture is still loading, the painter draws nothing for it. If it failed, a
placeholder with a "missing image" label is drawn over the real bounds, so the node keeps
its ports and connections.

### The card preset

A card is a rounded body with a title bar and port rows below it (or ports along the top
and bottom edges when vertical). `createCardGeometry()` and `createCardPainter()` ship as a
pair. Without other options the ports alternate between the two sides in model order. The
option `sideOf(port, index)` names the side of each port (`"left"`, `"right"`, `"top"` or
`"bottom"`), for example from its signature, and a port with its own `placement` sits at
that point of the card (see [node geometry](../reference/geometry.md#node-geometry)). The painter reads an optional secondary label from the payload field `subtitle`
(override with `secondaryOf`), fits text with a cached measurer, and hides the secondary
label at reduced detail. Keep the bar heights in agreement: the painter's `titleHeight`
option and the geometry's `titleHeight` both default to 28.

### Placeholders

`placeholderNodePainter` (a hatched, dashed box with a "?" and the title or type name) is
the fallback for node types without a painter, so a document that contains a type your app
does not know still opens and stays editable. `drawPlaceholder(...)` is exported for
painters that want the same look for their own error state. `boxNodePainter` is a plain
rounded box with a centred title, handy while prototyping. All three come from
`@paceholder/nodeeditor-js/view/advanced`.

### Writing a custom node painter

A `NodePainter` is an object with one method, `paint(ctx, input)`. The context transform
is already set to *node-local* space (origin at the body centre, one unit per world unit,
rotated and mirrored with the node), and the context is saved and restored around the
call, so you do not need to undo your changes.

```ts
import type { Payload } from "@paceholder/nodeeditor-js";
import type { NodePainter } from "@paceholder/nodeeditor-js/view";

// The payload is the app's own JSON data; read the one field this painter understands.
function levelOf(payload: Payload): number {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) return 0;
  const v = (payload as { readonly [k: string]: Payload }).level;
  return typeof v === "number" ? Math.min(1, Math.max(0, v)) : 0;
}

// A tank body with a level bar.
const levelTankPainter: NodePainter = {
  paint(ctx, { node, bounds, style, detail, unit }) {
    ctx.beginPath();
    ctx.roundRect(bounds.x, bounds.y, bounds.w, bounds.h, style.nodeRadius);
    ctx.fillStyle = style.nodeFill;
    ctx.fill();

    const h = bounds.h * levelOf(node.payload);
    ctx.fillStyle = style.connectionColor;
    ctx.fillRect(bounds.x, bounds.y + bounds.h - h, bounds.w, h);

    // Widths are in theme units: multiply by unit (world units per theme unit at this zoom).
    ctx.lineWidth = style.nodeLineWidth * unit;
    ctx.strokeStyle = style.nodeStroke;
    ctx.stroke();

    if (detail.title && node.title) {
      ctx.fillStyle = style.textColor;
      ctx.font = style.font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(node.title, 0, 0);
    }
  },
};

painters.nodes.replace("tank", levelTankPainter);
```

The input object (`NodePaintInput`) carries:

| Field      | Meaning |
| ---------- | ------- |
| `node`     | The `NodeRecord` (type, title, payload, status, ...). Read-only. |
| `bounds`   | Body box in node-local space. |
| `style`    | `ResolvedStyle`: theme tokens after type and entity overrides ([section 4](#4-themes-and-overrides)). |
| `detail`   | `DetailPolicy`: whether to draw the title and secondary labels ([section 7](#7-level-of-detail)). |
| `unit`     | Local units per CSS pixel when line widths are screen-space, else 1. Multiply pixel-sized strokes by it. |
| `assets`   | `AssetDrawer`; `assets.drawAsset(ref, rect, tint?)` returns `"drawn"`, `"pending"` or `"failed"`. |
| `state`    | `{ selected, hovered, unconfirmed, blocked }`, from the item state. |

About `state`:

- `hovered` is current whenever the scene paints. A hover change repaints the scene only
  for a painter that sets `repaintOnHover: true`, since no built-in painter draws hover.
  To show hover without a scene repaint, draw it on the interaction layer
  ([hover](#hover-which-entity-is-under-the-pointer)).
- `unconfirmed` is true while an edit of the node waits for the backend's answer (a
  [synced model](../glossary.md#synced-model)'s `unconfirmed()`). No built-in painter draws
  it; the look is yours.
- `blocked` is true while the node is selected but the current drag cannot move it. The
  scene layer draws a padlock for it (below), so a painter need not.

A node's `status` (`{ level: "error" | "warning", message? }`) is on `node`; the default
[decorations](#decorations-what-the-app-shows-on-nodes-and-wires) draw it as a border, so a
painter need not.

### Port glyph and connection painters

A port's shape, size and colour are theme values, so a square port needs no painter of its own:

```ts
theme: {
  portTypeOverrides: {
    mechanical: { portShape: "square", portRadius: 5, portFill: "#3fa34d" },
  },
}
```

The marks the view draws at a port (the outline where ports snap together, the fade and the point
of a wire being pulled off) follow the same values. They do not know what a glyph of your own
draws, so give its port type the `portShape` and `portRadius` that fit it best.

For any other shape, register a glyph with `painters.portGlyphs.register(portType, painter)`. The key
is the port's type, not the node's: the glyph is drawn on every node alike, whether that node is a
card, a symbol or your own painter. The custom ports demo (`demos/custom-ports`) shows both.

Port glyph painters run in *world* space and receive `port`, `position`, an outward unit
`normal`, `style`, `detail`, `unit`, `unconfirmed`, `connected` (the port has a wire),
`hovered` and `textDirection` (the way the node's own text runs on screen, never right to
left). The built-in glyph lays its label along `textDirection`, so on a rotated node the labels
turn with the title instead of colliding along the top or bottom edge. The built-in glyph draws a port in one colour, `portFill` (by default the node's
border colour): a solid disc when connected, a 1.5-unit ring around the node fill when free.
Both have the same outer edge, so connecting a wire moves nothing. The view grows the port
under the pointer by 1.4 about its anchor, whatever the glyph draws; a glyph that sets
`drawsHover: true` draws that state itself from `hovered` instead, as the built-in one does
to grow its mark and not its label. Glyphs are **not** wrapped in their own
`save`/`restore`: a canvas `save`/`restore` pair copies and restores the whole drawing
state (transform, clip, colours, line style, font, shadow, ...), and with tens of thousands
of ports on screen that copy is a measurable part of the frame. The scene layer sets
`fillStyle` (the port fill), `strokeStyle` (the node's border colour) and `lineWidth` (`unit`) before
every glyph and restores once after all ports. A glyph painter may change those three
freely; if it changes anything else (the transform, a clip, line dash, global alpha, a
shadow), it must restore that itself before returning, or wrap its own body in
`ctx.save()`/`ctx.restore()`.

Connection painters also run in world space, inside their own `save`/`restore`, and
receive the `connection`, its `path` (`PathGeometry`), the `route` outcome
([section 9](#routes-how-a-connections-path-is-shaped)), `style`, `detail`, `unit`,
`selected` and `unconfirmed`.

Selection outlines, the padlock and decorations are drawn by the scene layer *after* your
painter, so no painter or detail level can hide them.

### Library marks

Some marks are the library's own and look the same on every node and wire: the selection
outline, the padlock and the error state of a painter that threw. The grab cue on a wire, the point
at the loose end of a dragged wire, the outline of snapped or held ports and the joint mark of
connected ports at the same point are the library's too, in the shape of the port they belong to.
None of them are decorations and no policy changes them.

A selected node that the current drag cannot move (the view is locked, or a capability
denies the move) shows a padlock for the duration of the drag, inside the body's top-right
corner, in the `warningColor` colour. It is the same icon, at the same size and line width, as
a group frame's padlock (its box side is the group frame metric `lockSizePx`), and it turns
with a rotated node. Only the scene layer repaints for it, once when the drag starts and once
when it ends.

### Decorations: what the app shows on nodes and wires

A decoration is a mark the app chooses, by rules that apply to any node type or connection
kind, from the data: a status border, an arrow at a wire's head, a mark on a required port, a
cardinality at a wire's end. Looks that belong to one type stay in its painter, and looks
that differ by type or kind only in colour or width stay in the theme.

The view asks a **decoration policy** (`decorations` in `mountView`'s options) what each node
and connection shows. It is given the entity and its first neighbours only, and answers a
list of `{ key, anchor, data? }`:

```ts
import { arrowsAtHeads, defaultDecorations, mountView } from "@paceholder/nodeeditor-js/view";

const view = mountView(container, {
  model,
  decorations: {
    // The status border of every node with a status (the default policy) ...
    ...defaultDecorations,
    // ... and one arrow at the head of a one-way wire, one at each end of a two-way one.
    connection: arrowsAtHeads,
  },
});
```

| Asked about    | Given |
| -------------- | ----- |
| a node         | `node`, its `ports`, the `connections` on them |
| a connection   | `connection`, its two `ports` and two `nodes` in the order of its ends, and its `direction` |

The answer is kept until the entity or one of those neighbours changes. A policy that reads
app state outside the model (a progress value, a live reading) calls
`view.invalidateDecorations(ids)` when that state changes. The default policy,
`defaultDecorations`, draws a status border on every node with a `status`: solid in
`errorColor` for an error, dashed in `warningColor` for a warning, on the node's outline, at
every detail level, the overview included.

**Anchors** say where a decoration sits:

| On a node | On a connection |
| --------- | --------------- |
| a point inside the body: `"top-left"`, `"top"`, `"top-right"`, `"right"`, `"bottom-right"`, `"bottom"`, `"bottom-left"`, `"left"` (inset from the edge) | `{ end: portId }`: the end at that port |
| `"outline"`: the node's outline | `{ along: t }`: a point along the path, 0 at the first end and 1 at the second |
| `{ port: portId }`: at a port, facing inward | `"path"`: the whole path |

Several decorations at one anchor stand in a row in the policy's order: from a corner
inward, centred on an edge's middle, from a wire's end along the wire. On a node too small
for the row only the first is drawn.

**Painters** draw them, registered by key in `painters.decorations`. The status border
(`"status-border"`) and the arrow (`"arrow"`) are registered already. A decoration painter
says how far it reaches past its anchor (the view culls with that margin), how much room it
takes in a row, and which built-in element it behaves like as the zoom falls:

| `behavesLike`      | Shown while |
| ------------------ | ----------- |
| `"icon"`           | the detail level is above the overview |
| `"port"`           | ports are shown |
| `"title"`          | titles are shown |
| `"secondary-text"` | secondary labels are shown |
| `"always"`         | always, the overview included |

```ts
view.painters.decorations.register("required", {
  behavesLike: "port",
  reach: ({ px }) => 6 * px,
  span: ({ scale }) => 8 * scale.px,
  paint(ctx, { place, scale }) {
    if (place.kind !== "point") return;
    ctx.beginPath();
    ctx.arc(place.center.x, place.center.y, 3 * scale.px, 0, Math.PI * 2);
    ctx.fillStyle = scale.theme.errorColor;
    ctx.fill();
  },
});
```

A painter gets its `place` (a point with its start, centre and inward or forward direction, a
node's outline, or a wire's path; the outline is the body with the node's rounded corners when
its hit shape is the body's rectangle, and the declared hit shape otherwise), the decoration's `data`, the entity's resolved `style` and
the `scale` (`px`: units per CSS pixel; `unit`: the line-width unit; `theme`: the theme's
tokens). Like other painters, one
that throws is reported and does not stop the frame.

### Connection direction

Which way a connection runs is the model's: an option of `createGraphModel` (and of
`createSyncedModel`), not a field stored on the connection. A **connection direction policy**
is given the connection's kind and ends with its two ports and two nodes, and answers
`{ way: "one", tail, head }` (naming the ports), `{ way: "both" }`, or `undefined` for none.
The model calls it again only when the connection, its ports or their nodes change, and
`model.directionOf(id)` reads it. Keep it pure and fast: it is also asked about the wire being
drawn while the pointer moves.

```ts
import { createGraphModel } from "@paceholder/nodeeditor-js";
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";

// Data runs from an output to an input: the dataflow entry has that rule.
const flow = createGraphModel({ connectionDirection: dataflow.direction });

// A state machine of your own: from the port named "leave" to the port named "enter".
const states = createGraphModel({
  connectionDirection: ({ ports: [p, q] }) =>
    p.name === "leave" && q.name === "enter" ? { way: "one", tail: p.id, head: q.id }
    : q.name === "leave" && p.name === "enter" ? { way: "one", tail: q.id, head: p.id }
    : undefined,
});
```

Direction is not data flow: a static diagram that moves no data can still have arrows. It
drives what a decoration policy draws, arrows at the head or dashes moving one way, and is
given to the policy as `direction`. The wire being drawn has no direction over empty canvas;
on a port that accepts it, it takes the direction and decorations a finished connection
between the two ports would have. A wire whose end is being moved keeps its own from the
first frame.

### When a painter throws

A painter that throws does not break the view. The canvas state saved before the call is
restored (a clip it set is gone), the rest of the frame paints, and every layer paint starts
from a reset context. The error goes to `view.on("paint-error", ({ layer, error }) => ...)`,
once per layer per frame; with no listener it is rethrown asynchronously, so it still
reaches the console.

A decoration policy or a connection direction policy that throws is reported the same way. The
entity is drawn without decorations, and the policy is not asked about it again until the
entity or one of its first neighbours changes or the app calls `view.invalidateDecorations`.

A painter that threw is not called again for that node or connection until the entity
changes, the painter is replaced or the theme changes, so it is reported once, not on every
frame. Meanwhile the entity shows an error state: a node is drawn as a dashed outline in the
theme's `errorColor` colour, and a connection as a dashed line in that colour. A port glyph that throws loses only its own glyph, and is not called again for that
port under the same conditions.

### The coordinate chain

For each painted node the scene layer sets one matrix, `device . viewport . node`, then
calls your painter. So inside a node painter you work in node-local units; inside port and
connection painters in world units; in the background painter in CSS pixels
(`frame.viewportToDevice`). The same chain feeds picking and anchors, which is why a
rotated symbol cannot have a port drawn in one place and clickable in another. The spaces
are described in [geometry](../reference/geometry.md).

## 4. Themes and overrides

This section answers how to change colours, line widths and fonts, for the whole view, for
one kind of entity or for one entity.

A theme is plain data (`ThemeTokens`): colours, line widths, fonts, grid spacing, selection
colour, port shape, and the level-of-detail thresholds. Painters read it through `style`.
Each view owns its theme, so two views of one model can look different. You can set it in
code, as below, or from CSS custom properties ([design tokens](theming.md)).

```ts
const view = mountView(container, {
  model,
  theme: { backgroundColor: "#101418", nodeStroke: "#9fb3c8" },
});

view.theme().connectionColor;                // read the current tokens
view.setTheme({ gridSpacing: 40 });          // patch; scalars replace
```

`setTheme` repaints the background and scene layers and never touches geometry.

### Design tokens, light and dark, your own design system

A theme can also come from CSS custom properties such as `--nodeeditor-node-fill`, which the view
reads from its own element and follows when the page changes (a class, a theme attribute, the
system's light or dark setting). That is covered, with every setting, in the
[theming guide](theming.md). The rest of this section is about code.

Overrides tailor node types, port types, connection kinds or single entities, one table per
kind of key, so a port type and a connection kind of the same name never share an entry:

| Table | Keyed by | Wins over |
| ----- | -------- | --------- |
| `nodeTypeOverrides` | node `type` | the theme |
| `nodeOverrides` | node ID | its node type |
| `portTypeOverrides` | port `type` | the port's node |
| `portOverrides` | port ID | its port type |
| `connectionKindOverrides` | connection `kind` | the theme |
| `connectionOverrides` | connection ID | its kind |

A port takes its node's style first, so ports on a node type with its own border are drawn in
that border colour, and the inside of a free port is that node's fill, unless the port's own
type or the port sets them. Derived values follow all of it.

```ts
view.setTheme({
  nodeTypeOverrides: { pump: { nodeStroke: "#4caf50" } },
  portTypeOverrides: { signal: { portFill: "#ffb454" } },
  connectionKindOverrides: { signal: { connectionColor: "#ffb454" } },
  nodeOverrides: { n7: { nodeFill: "#5a2d2d" } },
});

// Override tables merge per key, so the call above did not drop anything else.
// To remove an override, set its key to undefined:
view.setTheme({ nodeTypeOverrides: { pump: undefined } });
```

A painter of your own gets its entity's resolved style in its input. Outside painting,
`resolveNodeStyle`, `resolvePortStyle` (with the port's node) and `resolveConnectionStyle`
from `@paceholder/nodeeditor-js/view/advanced` give the same values.

A connection has the kind `default` unless the policy or the command names another one, so
a wire gets a kind colour only when something sets its kind. The default policy can do it
from the port types: see `kindOf` and `kindFromSharedType` in
[the model guide](using-the-model.md#1-creating-a-model). One theme entry per kind then
colours every wire of that kind.

To state the whole theme at once, pass `{ replace: true }`: the patch is then applied to the
default theme and the CSS layer, as at mount, and earlier patches no longer count. `setInteractionOptions(patch,
{ replace: true })` likewise makes the patch the whole set of overrides. The React
component uses these two forms for its `theme` and `interaction` props.

Widths and radii (line widths, the selection width, port radii) follow the zoom like the rest
of the scene while `scaleWithZoom` is on, the default: zoom in and wires, borders and ports
grow with the nodes. Below zoom 0.5 they stop shrinking and keep half their size, so a 2-unit
wire is never thinner than 1 pixel and the overview stays readable. Set `scaleWithZoom: false`
to keep them their size in CSS pixels at every zoom. A painter receives `unit`, the world
units per theme unit at the current zoom, and multiplies widths by it.

**Icon colour.** `iconTint` is the colour of `currentColor` in a monochrome SVG icon: the
image-symbol painter passes it to `drawAsset`
([tinted icons](#5-assets-pictures-without-the-library-fetching-anything)). When it is
unset, the style's `textColor` is used. Set it in the theme, or per node type or node
through the overrides; a theme change recolours the icons without reloading them. A painter
of your own reads the same colour as `style.iconTint`.

**Dashed connections.** `connectionDash` is the dash pattern of connections: lengths of dash and
gap in world units, so the pattern scales with the zoom (and keeps scaling below zoom 0.5,
where the line width stops shrinking). Absent or empty is solid, so
`view.setTheme({ connectionDash: [6, 3] })` dashes every connection and
`view.setTheme({ connectionDash: [] })` turns it off. It follows the override tables, so
`connectionKindOverrides: { signal: { connectionDash: [2, 2] } }` dashes one connection kind. A pattern
with a negative or non-finite number is ignored by the built-in painters, and the overview
level (zoomed far out) draws connections solid; a painter of your own reads
`style.connectionDash` and checks it itself.

**Group frames** have their own tokens (`groupFill`, `groupStroke`, `groupTitleColor`,
`groupRadius`, `groupJoinColor`) and a `groupStyles` table of named styles that a group's
`style` key selects; the frame painter is the single slot `painters.group`. The frame, its
lock and pin icons and the styles are described in
[groups](groups.md#5-painting-and-styles).

## 5. Assets: pictures without the library fetching anything

This section answers how pictures reach a painter, how they are kept fast and safe, and how
to recover from a failed one.

Painters refer to pictures by an opaque *reference* string (for example `"pump-symbol"`).
Your app code decides what it means by supplying a resolver. The library never fetches a
URL on its own, so it cannot be turned into a request proxy, and your app keeps full
control over authentication, caching and storage.

```ts
const view = mountView(container, {
  model,
  assets: { resolve: resolveAsset },
});

async function resolveAsset(ref: string) {
  const url = ASSET_URLS[ref];
  if (!url) throw new Error(`unknown asset ${ref}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`asset ${ref}: HTTP ${res.status}`);
  return { kind: "svg", text: await res.text() } as const;
}
```

The resolver returns an `AssetSource`: `{ kind: "svg", text }` or `{ kind: "blob", blob }`
(PNG, WebP and so on). A URL is deliberately not a source kind. A rejected promise marks
the asset failed. Without a resolver nothing is loaded and every asset reads as failed with
`"no-resolver"`.

```mermaid
flowchart TD
  paint["painter calls assets.drawAsset(ref, rect)"] --> known{"asset known?"}
  known -- no --> resolve["your resolver(ref)<br/>async"]
  resolve -- rejected --> failed["failed<br/>(diagnostic, placeholder shown)"]
  resolve -- source --> svg{"SVG?"}
  svg -- yes --> screen{"safety screen"}
  screen -- unsafe --> failed
  screen -- ok --> decode["decode to an image"]
  svg -- "no (blob)" --> decode
  decode -- error --> failed
  decode --> ready["ready: decoded source kept"]
  ready --> bucket{"bitmap for this<br/>zoom bucket cached?"}
  bucket -- yes --> draw["drawImage from cache"]
  bucket -- no --> raster["rasterize bucket in background"]
  raster --> near["meanwhile draw nearest cached bucket, or nothing"]
  raster --> cache["store in LRU cache,<br/>repaint scene"]
```

How the asset service behaves:

- **Non-blocking.** `drawAsset` never waits. It returns `"pending"` while the request is in
  flight (the painter draws nothing or a lower-resolution bucket), and the scene repaints
  by itself when the asset becomes ready or fails.
- **SVG safety screening.** SVG is markup, and markup can carry active content. Before
  decoding, the text is parsed and rejected if it is larger than `maxSvgChars` (default
  1 MiB), declares entities, is not well-formed, or contains `script`, `foreignObject`,
  `iframe`, `object`, `embed`, `link`, `meta`, `base` and similar elements, `on*` event
  attributes, or any reference other than an in-document `#fragment` or inline
  `data:image/` (including external `url(...)` and `@import`), and `set` or `animate`
  elements that target `href`. A blob is screened as SVG when its media type starts with
  `image/svg+xml` (so `image/svg+xml;charset=utf-8` is too). A rejected asset gets code
  `"unsafe"`. The screen is a second line of defence: the real isolation is that SVG is
  decoded only through an image element, and browsers run no script and fetch nothing for
  SVG used as an image. If your app needs a different policy, sanitize inside your
  resolver. `screenSvg(text)` is exported if you want to run the same check yourself. An
  SVG's intrinsic size (its `width` and `height`, else its `viewBox`) is scaled down,
  keeping the aspect ratio, to at most 4096 on the longer side, so a declared size of
  30 000 cannot claim the budget.
- **Bitmaps.** Drawing an SVG through Canvas2D means decoding and rasterizing its vector
  data, far too slow for every node on every frame of a pan. Instead each picture is
  rasterized once into an `ImageBitmap` (a ready-to-copy pixel buffer in the browser's own
  memory), and each frame just copies it with `drawImage`.
- **Zoom buckets.** Rasterizing again at every zoom step would defeat the cache, so bitmaps
  are made only at power-of-two multiples (1/8x to 16x) of the picture's intrinsic size,
  chosen from `zoom * devicePixelRatio`, and capped at 4096 pixels on the long side for
  every source, raster pictures included. Smooth zooming reuses a handful of bitmaps. When
  zoom crosses into a new bucket the nearest cached bitmap is drawn scaled while the sharper
  one is prepared, so there is no blank flash.
- **Bounded memory.** Bitmaps live in a least-recently-used cache with a byte budget
  (`budgetBytes`, default 64 MiB). Bitmaps count `width x height x 4`; decoded sources count
  too, an SVG by its text (two bytes per character) and a raster picture by its pixels.
  Evicted bitmaps are `close()`d at once so their memory returns. What the frame being
  painted and the last painted frame drew is pinned and never evicted, so a visible set
  larger than the budget does not thrash: the cache goes over budget instead and
  `stats().overBudget` says so, with `stats().pinnedBytes` telling how much the frames need
  (raise `budgetBytes` if it stays). An asset whose last bitmap is evicted keeps its decoded
  source, so drawing it again rasterizes without calling your resolver; only assets drawn in
  neither of those frames are released whole when bitmaps alone cannot make room. App code
  that uses `createAssetService` on its own must call `endFrame()` after each frame.
- **Tinted icons.** An SVG drawn through an image cannot inherit a colour, so `currentColor`
  in it would come out black. `drawAsset(ref, rect, tint)` replaces `currentColor` with the
  tint before decoding. Each tint is cached as its own image, but your resolver is called
  once per reference, so a theme change costs your app no work. Only plain CSS colours are
  accepted (`#rgb`, `#rrggbb`, `#rrggbbaa`, and `rgb()`, `rgba()`, `hsl()`, `hsla()` with
  numbers); any other text, a colour name included, is ignored and the icon is drawn
  untinted. A raster picture ignores the tint. The image-symbol painter passes the theme's
  `iconTint` ([section 4](#4-themes-and-overrides)).
- **Failures are sticky.** A failed asset is not retried every frame. Inspect and recover
  through the handle:

```ts
view.assets.status("pump-symbol");   // "unrequested" | "resolving" | "decoding" | "ready" | "failed"
view.assets.status("pump-symbol", "#e6e9ef"); // the same for one tint
view.assets.diagnostics();           // [{ ref, code, message }], code: "no-resolver" | "resolve-failed" | "unsafe" | "decode-failed"
view.assets.retry("pump-symbol");    // forget the failure and load again (every tint)
view.assets.invalidate("pump-symbol"); // forget a ready (or failed) asset: the next draw resolves it again
view.assets.invalidate();            // the same for every asset, for a swapped symbol library
view.assets.setResolver(newResolve); // failed assets become eligible again; undefined removes the resolver
view.assets.stats();                 // { resolves, rasterizations, cacheBytes, cacheEntries, sourceBytes, pinnedBytes, overBudget }
```

## 6. Overlays: HTML content on the view

This section answers how to put real HTML elements (an inline editor, a popover, a menu,
a control on a node) over the canvas, and which of them take pointer input.

Overlay elements are DOM nodes that follow the viewport. They sit in a `div` above the
canvases that ignores pointer input, while an attached element takes it as its `pointer`
mode says (below).

```ts
const input = document.createElement("input");
const handle = view.overlay.attach(input, { kind: "node", node: pump.id });
handle.setVisible(false); // display: none, so it cannot block input
handle.setAnchor({ kind: "world", point: point<"world">(100, 40), scale: true });
handle.dispose();
```

(`point` comes from `@paceholder/nodeeditor-js`.) There are three anchors:

| Anchor | Where the element sits | `pointer` default | `minDetail` default |
| ------ | ---------------------- | ----------------- | ------------------- |
| `{ kind: "node", node, placement?, offset?, scale? }` | On the node's body bounds; hidden while the node is absent. | `"controls"` | `"full"` |
| `{ kind: "world", point, scale? }` | At a world point; it pans and zooms with the graph. | `"all"` | `"overview"` (every zoom) |
| `{ kind: "viewport", point }` | At a fixed spot of the view, ignoring pan and zoom, as a context menu wants. | `"all"` | `"overview"` (every zoom) |

By default an element keeps its size on screen; `scale: true` scales it with zoom. The
view repositions overlay elements once per painted frame, and only if any are attached.

**Placement on a node.** A node anchor sits at the top-left corner of the body by default.
`placement` puts it elsewhere: an edge (`"top"`, `"bottom"`, `"left"`, `"right"`) sits it
outside the body, centred on that edge; `"center"` sits it on the middle; a corner
(`"top-left"`, `"top-right"`, `"bottom-left"`, `"bottom-right"`) pins the element's same
corner to the node's corner. `offset` is the gap in CSS pixels for the edge placements,
constant at any zoom. A popover next to a node is therefore one call, with no measuring,
because the placement shifts the element by a share of its own size:

```ts
view.overlay.attach(popover, {
  kind: "node",
  node: pump.id,
  placement: "top", // centred above the body
  offset: 8,        // 8 CSS pixels clear of it
});
view.nodeRect(pump.id); // DOMRect-shaped, in client pixels, or undefined
```

`view.nodeRect` gives the body bounds as a plain value with `x`, `y`, `width`, `height`,
`top`, `left`, `right` and `bottom`, the shape of a `DOMRect`. A floating-UI library can use
it as a virtual reference element with no adapter:
`{ getBoundingClientRect: () => view.nodeRect(pump.id) }`. `view.portRect(node, port)` does the
same for a port; the overlay has no port anchor, so ask it again when the viewport changes.

**Pointer input.** Which parts of an element take pointer input follows its `pointer`
mode:

- `"controls"`, the default for a `node` anchor: only controls in it take a press, the wheel
  or the hover (form fields, buttons, links, editable text, and anything marked with the
  `data-nodeeditor-control` attribute, such as a custom slider). A press anywhere else acts
  on the canvas underneath, so content on a node does not stop the node from being selected
  or dragged, and the press gives the editor focus.
- `"all"`, the default for `world` and `viewport` anchors: the element keeps every press and
  the wheel, as a menu made of plain `div` items or a scrollable popover needs.

**Level of detail.** Content on a node follows the [level of detail](#7-level-of-detail)
like the painters: by default a `node` anchor shows its element at full detail only, so
zoomed out it goes away with the painters' text. `minDetail` picks another level
(`"reduced"`, `"minimal"`, or `"overview"` for every zoom), as a popover beside a node
wants. World and viewport anchors show at every zoom unless you set `minDetail`.

**Keys.** Keys pressed in overlay content (a button in your menu, a text field) run no
graph shortcut or clipboard command, in either pointer mode. So Escape or Delete in your
menu reaches only the menu; close it and call `view.element.focus()` to give the keyboard
back to the editor.

The overlay is meant for a handful of elements at a time, such as the hovered or selected
node. Node bodies themselves are painted on the canvas.

## 7. Level of detail

This section answers what the view leaves out when zoomed out, and how to tune it.

At low zoom, text is unreadable noise and costs time. The view derives a `DetailPolicy`
from the zoom and three theme thresholds: `lodReducedBelow` (default 0.6),
`lodMinimalBelow` (default 0.25) and `lodOverviewBelow` (default 0.15).

| Level      | Zoom (defaults) | `title` | `secondaryLabels` | Who draws |
| ---------- | --------------- | ------- | ----------------- | --------- |
| `full`     | >= 0.6          | yes     | yes | your painters |
| `reduced`  | 0.25 .. 0.6     | yes     | no  | your painters |
| `minimal`  | 0.15 .. 0.25    | no      | no  | your painters |
| `overview` | < 0.15          | no      | no  | the scene layer, in batches |

Painters receive the policy as `detail` and decide what to skip. Selection is typed as the
literal `true` in every level: zoom can never switch it off. Decorations follow the element
their painter behaves like, and the status border is shown at every level. Overlay content on a node follows the same levels
([section 6](#6-overlays-html-content-on-the-view)). `detailLevel(zoom, theme)` and
`detailPolicy(zoom, theme)` are exported from `@paceholder/nodeeditor-js/view/advanced` if
your own code needs the same decision.

Ports follow a fourth, separate token, `lodHidePortsBelow`. Its default equals
`lodMinimalBelow`, but the two can be set independently. The thresholds as a strip,
zooming out from left to right:

```mermaid
flowchart LR
  subgraph detail["detail level"]
    direction LR
    full["full<br/>zoom ≥ 0.6<br/>titles, secondary labels"] -- "below 0.6" --> reduced["reduced<br/>titles only"]
    reduced -- "below 0.25" --> minimal["minimal<br/>no text"]
    minimal -- "below 0.15" --> overview["overview<br/>scene layer batches,<br/>no painters"]
  end
  subgraph ports["ports (lodHidePortsBelow)"]
    direction LR
    shown["zoom ≥ 0.25<br/>painted and pickable"] -- "below 0.25" --> hidden["not painted,<br/>not picked"]
  end
  always["every level: selection, the status border,<br/>the padlock, connections"]
```

`DetailLevel` is the union `"full" | "reduced" | "minimal" | "overview"`. An exhaustive
`switch` over it (with a `never` check in the default branch) must handle all four. A
painter itself never sees `overview`, because no painter is called at that level.

### The overview level

When the whole of a large graph (say 10,000 nodes and 20,000 wires) fits on screen, every
entity is in the visible set, and even a trivial painter call per entity adds up. Below
`lodOverviewBelow` the scene layer therefore stops calling node and connection painters and
draws the graph itself:

- **Nodes** are their hit bounds (a plain rectangle), grouped by resolved fill, stroke and
  line width. Each group becomes one path that is filled once and stroked once.
- **Connections** are grouped by resolved stroke style and stroked once per group. A cubic
  only a few CSS pixels long on screen (under 3) becomes a straight line. An orthogonal
  wire is drawn with sharp corners, and one whose box is under 12 CSS pixels on screen
  becomes a straight line from its start to its end: it would otherwise stroke three to
  five segments too small to read. Paths still end at the port anchors.
- **Icon nodes** keep their icon colour (`iconTint`, or `textColor` without one), because no
  card is drawn around an icon at closer zoom: the block is outlined in it and filled with it
  at 20%, so a picture of thin lines weighs about as much as a card instead of a solid block. A node painter asks for this
  with `overviewColor: "icon"`, as the image-symbol painter does; a painter that wraps another
  keeps the value. A picture with fixed colours of its own cannot be read, so set `iconTint`
  for its type to choose the colour.
- **Decorations shown at the overview** (the status border), **selection outlines and the
  padlock** are drawn per entity after each layer's batches, so they stay visible on top.

Why batch? In Canvas2D every `fill()` or `stroke()` call is a separate rasterization
request with its own fixed cost. Adding thousands of rectangles to one path and filling it
once lets the browser rasterize them in one go, and the state (colours, line width) is set
once per group instead of once per entity. Groups keep the order in which their first
member appears in the paint order, so the output is deterministic. The price is that,
inside the overview, z-order holds between the node and connection layers but not across
style groups. At that zoom nodes are a few pixels big, so overlaps are not readable anyway.

Theme overrides still apply (a type override that changes `nodeFill` gives that type its
own group). The overview does not look like your custom painter output: icons, rounded
corners and titles are gone. Set `lodOverviewBelow` to 0 to keep your painters at every
zoom, at the cost of slower frames when everything is visible.

### Ports hidden when zoomed out

Below `lodHidePortsBelow` (default 0.25) ports disappear: no glyph is painted, and picking
skips them. A port glyph is a few CSS pixels wide, so far out it is not a usable target
anyway, and every visible port costs a painter call.

Picking follows the picture. A press on a spot where a hidden port would be does not start
a connection; the tools see what lies underneath instead: the node (the press selects and
moves it) or, outside the node's body, the empty canvas (the press pans). `view.pick` does
the same unless you pass `ports: true` ([section 8](#8-viewport-picking-and-coordinate-conversion)).
Zooming back in brings the ports back.

The pin and the padlock on a group frame are small press targets of a fixed screen size.
They hide, and stop being picked, with the port labels or with the ports, whichever goes
first ([groups guide](groups.md#5-painting-and-styles)).

Setting `lodHidePortsBelow` to 0 keeps ports painted and pickable at every zoom, for apps
whose users connect while zoomed far out. Connections stay visible at every level.

## 8. Viewport, picking and coordinate conversion

This section answers how to read and move the viewport, limit the zoom, and find what is
under a pointer position.

```ts
view.viewport.get();                                 // { zoom, panX, panY }
view.viewport.set({ zoom: 1, panX: 0, panY: 0 });
view.viewport.panBy(dx, dy);                         // CSS pixels
view.viewport.zoomAt(point<"viewport">(x, y), 1.1);  // factor, anchored at a viewport point
```

The setters return a `Result` and reject non-finite input; zoom is clamped to the supported
range. They repaint by themselves. The mapping is `viewport = world * zoom + pan`.

`view.on("viewport", handler)` tells you when the viewport changed: at most once per
animation frame, after painting, and not at all when the viewport ended the frame where it
started. That is the hook for a zoom readout or a minimap, since a pan can move the
viewport hundreds of times per second.

Two mount options shape the viewport. `zoomLimits: { min, max }` narrows the zoom range
for this view: wheel and pinch, `zoomAt`, `set` and the fit commands stay inside it, and fit
never zooms in past `max`. `view.setZoomLimits(limits)` changes the range later (no
argument restores the absolute bounds) and pulls a zoom that is now outside back inside;
`view.zoomLimits()` reads it. `initialFit: true` (or `{ paddingPx, maxZoom }`) fits the
content once, after the container is first measurable; it is skipped when you pass an
`initialViewport`.

Pointer events give you *client* coordinates (relative to the browser window). Convert them
with `clientToWorld`, which reads the container's bounding rectangle at call time, so page
scroll and nested offsets are handled correctly:

```ts
view.element.addEventListener("pointerdown", (e) => {
  const at = view.clientToWorld(e.clientX, e.clientY);
  if (!at.ok) return; // container has zero size: a Result, never NaN
  console.log(at.value.x, at.value.y);
});
```

`pick` answers "what is under this pointer position?" from the geometry scene, never by
reading pixels:

```ts
const hits = view.pick(e.clientX, e.clientY, { tolerancePx: 6 });
const top = hits[0];
if (top?.kind === "port") console.log("port", top.nodeId, top.portId);
else if (top?.kind === "node") console.log("node", top.nodeId);
else if (top?.kind === "connection") console.log("wire", top.connectionId);
```

Candidates come best first (default order: ports, then nodes, then connections; topmost
within a kind). An empty array means nothing is there, the view is not measurable, or no
model is bound. **Tolerances are CSS pixels** and are divided by the current zoom
internally, so a thin wire is as easy to hit at 10% zoom as at 400%. `tolerancePx` (default
4) is the connection hit distance; the port capture radius comes from the geometry (default
8). Pass `order` to change the priority per call. You do not pass `zoom`; the view supplies
it. Below the theme's `lodHidePortsBelow` the view also passes `ports: false`, and
below the zoom where the group icons hide `groupIcons: false`, so hidden ports and group
icons are never returned; pass `{ ports: true }`
to score ports anyway (for example, for a
tooltip that names the port under the pointer at any zoom).

## 9. Wires: routes, route editors and moving an end

This section answers how a connection's path is shaped, how a user reshapes it, and how a
user moves one of its ends to another port. The gestures themselves are listed in
[interaction](../reference/interaction.md).

### Routes: how a connection's path is shaped

The path comes from a third registration, separate from geometry and painters: a **route
registry** keyed by connection kind. It is core code, so the headless scene uses it too.
Without one, every connection is a cubic Bezier.

```ts
import {
  createOrthogonalRouter,
  createRouterRegistry,
} from "@paceholder/nodeeditor-js";

const routers = createRouterRegistry(); // unregistered kinds: Bezier
routers.register("signal", createOrthogonalRouter({ cornerRadius: 6 }));
routers.register("bus", createOrthogonalRouter({ clearance: 40 }));

const view = mountView(container, { model, geometry, painters, routes });
```

- `createOrthogonalRouter({ clearance, cornerRadius })` draws horizontal and vertical
  segments with the fewest bends. `clearance` (default 20 world units) is how far a wire
  leaves and enters each port along its facing direction before turning, counted from the
  edge of the end's body when the port lies inside it (a wire that leaves a group counts
  from the group's frame); ports facing
  each other closer than twice that meet halfway. `cornerRadius` (default 0, sharp)
  rounds the corners; a radius too large for a short segment is reduced to fit. The
  rounded path is the one that is picked and culled, not only the one that is drawn.
- `createStraightRouter()` and `createBezierRouter()` are the other built-ins. To make
  every unregistered kind orthogonal, pass
  `createRouterRegistry({ default: createOrthogonalRouter() })`.
- `view.routes` is the registry (the one you passed, or a fresh one). Switching a kind
  live recomputes only that kind's paths and repaints the scene layer. It is not an
  edit, so nothing goes into the undo history:

  ```ts
  checkbox.addEventListener("change", () => {
    view.routers.replace(
      "default",
      checkbox.checked ? createOrthogonalRouter() : createBezierRouter(),
    );
  });
  ```

- Drag previews follow the same routes: a moved or resized node's wires keep their
  kind's shape on every frame. The provisional wire of a connection drag uses
  `routers.defaultRouter`, because the kind is decided only when the connection is
  committed (sometimes by a chooser); set the default to orthogonal if all your wires
  are. The wire being drawn takes the colour of its kind (through `connectionKindOverrides`, as a
  finished wire does) as soon as the kind is known: from the first frame when a wire end
  is moved, and for a new wire once the pointer is on a port that gives a plan. Before
  that it has the general connection colour, and it stays dashed.
- An orthogonal wire keeps clear of its own two nodes (around them, or between them when
  they are far enough apart), but not of other nodes. Each path carries an outcome,
  passed to connection painters as `route` in `ConnectionPaintInput`:
  `{ status: "complete" | "provisional" | "unroutable", clearOf: "nothing" |
  "endpoint-nodes" }`. When no shape avoids both endpoint nodes (for example when they
  overlap) the best one is drawn anyway with status `unroutable`. The library draws no
  mark for it, so a custom painter can, for instance with a dash:

  ```ts
  painters.connections.replace("signal", {
    paint(ctx, input) {
      if (input.route.status === "unroutable") ctx.setLineDash([2, 2]);
      base.paint(ctx, input); // e.g. createConnectionPainter()
    },
  });
  ```

The connection painter needs no change for orthogonal wires: `tracePath` draws a
polyline with `lineTo` and `arcTo`, an arrow decoration at the head points along the last
segment and a dash runs continuously around the corners.

### Route editors: shaping a wire segment by segment

The pointer handling for reshaping a wire is a fourth registration, per connection kind,
independent of the router and the path painter. A **route editor** says which handles a
connection offers, how a press finds one, which constraints a drag produces and what a
double-click does. The library supplies one for orthogonal wires:

```ts
import {
  createOrthogonalSegmentEditor,
  createRouteEditorRegistry,
  mountView,
} from "@paceholder/nodeeditor-js/view";

const routers = createRouterRegistry();
routers.register("signal", createOrthogonalRouter({ cornerRadius: 6 }));
const routeEditors = createRouteEditorRegistry();
routeEditors.register("signal", createOrthogonalSegmentEditor());

mountView(container, { model, routers, routeEditors });
```

- Select an orthogonal wire: a small square grip appears on **every** segment, the first
  and the last included. A grip is filled when the segment is pinned and outlined when it
  is free. Hovering a segment shows the resize cursor.
- Drag a segment perpendicular to its direction. The wire is routed again live (the
  preview is on the interaction layer, like move previews); on release one history entry
  "Edit route" stores a **pinned segment** at the new coordinate. Earlier pins are kept.
  Escape cancels. A press on a handle never moves nodes or changes the selection. The
  short stub at each port stays fixed: dragging the first or last segment (or the only
  segment of a straight wire) makes the router add a step after the stub.
- A **diamond** next to a square (16 CSS pixels along the segment toward its later end)
  shows on segments at least 48 CSS pixels long on screen (`splitMinPx` in the editor
  options). Dragging it breaks the segment at the diamond into a step: the part before
  stays, a new perpendicular segment appears, the part after follows the pointer. One
  entry adds two bends; repeated breaks can build any orthogonal path between the two
  stubs. The diamond shows the move cursor.
- On release the editor drops every pin whose removal leaves the routed path unchanged,
  so dragging a step back into line removes its bends, and a drag that ends where it
  started stores nothing and adds no history entry. The editor learns about routing
  through the `reroute` callback of its context, not through the router registry.
- The orthogonal router then runs the wire through its pins in order and adapts only the
  free segments. A pin keeps its coordinate when a node moves; if that puts it behind a
  port, the wire gains bends to reach the port from its facing direction.
- Double-click a pinned segment to free it (one history entry; other pins stay). The
  second press must come within `interaction.doubleClickMs` (default 500) and the drag
  threshold of the first. Double-clicking a free segment does nothing.
- The `route.reset` command (no default key) removes every pin from the selected wires in
  one entry. It is unavailable when none of them has a pin.
- Pins follow the wire: copy, paste and duplicate shift them by the placement offset,
  and a move that carries both end nodes shifts them too (one end alone leaves them).
- On a kind without a registered editor, a press selects the wire and a drag does
  nothing. You can register your own editor for a kind (`routeEditors.replace`) and its
  router and painter stay untouched. `RouteEditor` is `handles`, `hit`, `drag`,
  `activate` and `cursor` (handles carry a `role`, `move` or `split`; `handles` and `hit`
  get the zoom, `drag` also gets `reroute`); constraints are
  `{ kind: "segment", orientation, at }` in world coordinates, ordered from the first end to the second.
- Limits: there are no waypoints and no snapping of segments, and Bezier or straight kinds
  have no editor. Pinned routes ignore the bodies of unrelated nodes, like automatic
  routing.

### Connected ports at the same point

When the two ends of a connection lie on the same point, no wire is drawn, at any zoom and whatever
the router or the connection painter (which is not called). A joint mark takes its place: the
glyphs of the two ports, drawn as connected with the colour of the connection's kind as their
`style.portFill`, so a port glyph of your own keeps its shape. It tells two
connected ports from two that only touch, and it is hidden where ports are.

The connection itself is unchanged, but a pointer finds it only at that point, not along a stored
route. It can still be selected, inspected and deleted through commands; while it is selected, an
outline in the selection colour and the ports' shape surrounds the mark at every zoom. Its
decorations are not drawn, since there is no wire to put them on. As soon as the nodes move apart,
the wire is drawn again with its stored route.

To let users join ports by dragging a node, turn on `holdToConnect`:

```ts
mountView(container, {
  model,
  interaction: { portSnapping: {}, holdToConnect: { holdMs: 400 } },
});
```

The gesture is described in [interaction](../reference/interaction.md#4e-hold-to-connect), and the
snapping demo (`demos/snapping`) shows it.

### Reconnecting a wire's end

Dragging a connection **close to one of its ends** pulls that end off, and dropping it on
another port moves it there. The connection keeps its ID, kind and route pins; only the
endpoint changes. No selection is needed. The tool is **off by default** because it gives a
drag on a connection a meaning. Turn it on with an object (an empty one takes the
defaults):

```ts
mountView(container, {
  model,
  interaction: { reconnect: { onEmptyDrop: "cancel" } },
});
```

- A connection can be grabbed only in a **grab zone** at each end: a quarter of its drawn
  length, measured along the path, and at least 24 CSS pixels. The middle is left alone: a
  press there selects the wire, with no cue.
- Coming within 12 CSS pixels of a grab zone (away from ports and nodes) shows a solid point,
  drawn like a port, on the wire nearest the pointer, and fades the wire from there to the port
  that would come loose. A dashed wire keeps its dashes; the point is always solid.
  A selected connection is a plain outline: a wider line in the selection colour under the
  wire, with no glow or shadow.
  On a wire so short that the zones meet, the exact middle takes the second end. The cursor
  does not change. A connection that the capabilities or the view lock forbid detaching shows
  nothing.
- Drag past the drag threshold. The stored wire is hidden from the scene while the gesture
  lasts, and a provisional wire runs from the end that stays to the pointer. Candidate
  ports show the same states as in the connect gesture; the policy judges each one with the
  wire being moved passed as replaced, so a port the wire already occupies is compatible
  and a duplicate check does not count it. A connection validator gets the same
  `replacing` in its proposal.
- Release on a compatible port: one `reconnect` command, one history entry, one undo.
  Releasing on the port the end came from commits nothing. Releasing on a refused port
  keeps the wire and raises `connection-rejected` with the reason.
- Release on empty space: `onEmptyDrop: "cancel"` (the default) keeps the wire;
  `"delete"` deletes it as one history entry. Escape, a lost pointer, and any committed
  change to the wire, its fixed end or that port's node cancel the gesture
  (`gesture-cancelled` names the reason), and the old wire is drawn again. A connection
  validator is waited for exactly as in the connect gesture
  ([verdicts](#verdicts-connecting-while-a-validator-decides)).
- **A press on a port depends on whether it is full.** A port with room starts a new wire
  (connect tool). A port that has reached its `limit` never starts one, since the default
  policy could only refuse the drop; the check uses the limit alone, before the policy is
  asked. If the full port holds exactly one wire, that wire's end at the port is pulled off
  (the same gesture, with the same preview and drop rules). If it holds several, or the
  `reconnect` option is off, the press starts no wire and acts on the node (a drag moves
  it); the wire to detach is then grabbed on the wire itself. A click on a full port
  selects its node. A press on a node belongs to the node. A press with Shift, Alt or the
  platform modifier is left to selection and snapping. A click without dragging selects
  the wire.
- Precedence: the reconnect tool comes after the connect tool and route editing, so a port
  wins, and the handle of a selected orthogonal wire edits the route (hovering it shows the
  route cursor and no grab cue, even inside a grab zone); any other press in a grab zone
  pulls that end off.
- Limits: one connection at a time, no keyboard version, and no chooser for a policy
  that offers several alternatives (nothing is committed and the choice cue is shown).
  Touch has no hover, so the cue is not shown there. Route pins are not reset by a
  reconnect. `reconnectTool` is exported from `@paceholder/nodeeditor-js/view/advanced` for
  app code that builds its own tool list.

## 10. Selection, the view lock and auto-pan

This section answers how to read and change the selection, how to make a view read-only,
and how to tune the panning at the view's edge during a drag. All three belong to the
view, never to the model.

### The selection: entities, not keys

`view.selection` names entities by kind and ID. `nodes()`, `connections()`, `groups()` and
`primary()` read it (`primary` is the entity selected last, as `{ kind, id }`); `state()`
returns them all as one value; `size` counts them; `has(entity)` and `isSelected(id)` ask
about one entity. `replace`, `add` and `toggle` take a list of
`{ kind: "node" | "connection" | "group", id }` and return whether the selection changed;
`clear()` empties it. Entities that leave the model drop out on their own.

```ts
view.selection.replace([{ kind: "node", id: pump.id }]);
view.selection.add([{ kind: "connection", id: pipe.id }]);
const { nodes, connections, groups, primary } = view.selection.state();
```

Every change raises the `"selection"` event with the same value as `state()`.

### The view lock

A locked view refuses editing and keeps viewing. Start locked with the `locked` mount
option, or switch at run time with `view.setLocked(value)`; `view.locked` reads it. While
locked, move, resize, connect, route editing, delete, cut, paste and duplicate do nothing,
and the matching commands are unavailable with the reason "The view is locked". Selection,
copy, fit, reset, pan, zoom and hover keep working. Locking ends a gesture in progress
without committing it; unlocking ends none, so a pan under way carries on.

The `"lock"` event, `view.on("lock", ({ locked }) => ...)`, fires on every change. The lock
belongs to the view, not the model: it never enters history or a saved document, never
loosens what the model's own permissions allow, and code that edits the model directly is
not blocked. A command you register yourself is refused while the view is locked unless it
is registered with `allowWhenLocked: true` (the built-in selection, view and copy commands
are):

```ts
view.commands.register({
  id: "app.focusNode",
  labelKey: "command.app.focusNode",
  allowWhenLocked: true, // it only looks, so a locked view may still run it
  availability: () => ({ available: true }),
  run: () => ({ ok: true, value: { changed: false } }),
});
```

### Auto-pan

Auto-pan during node, connection, marquee and resize drags is on by default. Tune it or
turn it off through the interaction options, at mount or later:

```ts
mountView(container, {
  model,
  interaction: { autoPan: { edgePx: 48, maxSpeedPxPerSecond: 900 } },
});
view.setInteractionOptions({ autoPan: false });
```

The defaults are `edgePx: 32` and `maxSpeedPxPerSecond: 600`. Auto-pan requests animation
frames through the view's frame clock only while a drag sits in an edge band, and none once
the drag ends; see [interaction](../reference/interaction.md#5a-auto-pan).

## 11. View events

This section answers what the view tells your app code, and how to react to hover, context
menus, connection choices and connection verdicts.

### One channel

Everything you can follow arrives through `view.on(type, handler)`, which returns the
unsubscribe function:

| Event | When it fires |
| ----- | ------------- |
| `"viewport"` | The viewport changed, at most once per frame ([section 8](#8-viewport-picking-and-coordinate-conversion)). |
| `"selection"` | The selection or its primary entity changed; same value as `view.selection.state()`. |
| `"hover"` | The entity under a resting pointer changed (below). |
| `"lock"` | The view lock changed. |
| `"theme"` | The theme the view paints with changed: a `setTheme` call, or the page's custom properties ([design tokens](theming.md)). |
| `"availability"` | What a command can do changed for a reason no other event reports: a command was registered or removed, the clipboard buffer was filled, or the zoom limits moved. |
| `"connection-rejected"` | A connection was refused ([verdicts](#verdicts-connecting-while-a-validator-decides)). |
| `"gesture-cancelled"` | A gesture ended because of something other than the user ([verdicts](#verdicts-connecting-while-a-validator-decides)). |
| `"paint-error"` | A painter threw ([section 3](#when-a-painter-throws)). |
| `"context-menu"` | The user asked for a context menu (below). |
| `"drop"` | Content that your app dragged in was released over the view ([drop target](#drop-target-content-dragged-in-from-outside)). |
| `"group-title-edit"` | The user asked to edit a group's title while the built-in title editor is off (see [groups](groups.md)). |

There is no other subscription style on the viewport or the selection.

### Hover: which entity is under the pointer

```ts
const off = view.on("hover", (e) => {
  if (e.target?.kind === "node") show(e.target.node, e.rect); // rect: client pixels
  else if (e.target?.kind === "port") showPin(e.target.port, e.rect); // the pickable square of the port
  else if (e.target === null) hide();                          // the leave form
});
view.hover.get(); // the current target, or null
```

The event fires when the entity under a resting mouse changes, at most once per animation
frame (moves only record a position; one pick runs per frame), never while a gesture is in
flight, and once more when a gesture ends, for whatever is then under the pointer. The
target is a node, a port (only while ports are visible at the current zoom) or a
connection, by stable ID. A node's event carries its rectangle on screen, and a port's event
carries the bounding square of the port's capture circle (the capture radius on each side of the
anchor, the same size at every zoom), so a popover can sit at a pin. The rectangle is a snapshot:
ask `view.portRect(node, port)` again to follow a pan or zoom. A hovered entity
that leaves the model raises a leave event. Delays and popover content are yours: start a
timer on enter and cancel it on leave.

The same state feeds the `hovered` flag that painters receive. Hover needs editing input:
with `input: false` nothing is tracked. The pointer over your own content in the overlay (a
popover, a controls panel) is not over the canvas: it neither hovers the node underneath
nor ends the current hover, so a popover anchored to a node can be entered without closing.

### Context menus: a hook, not a component

The library ships no menu. `view.on("context-menu", handler)` fires on a right-click, a
touch long-press and the menu key or Shift+F10, and returns an unsubscribe function. While
any listener is registered the browser's own menu is suppressed; without one nothing
changes. An unselected entity under the pointer becomes the selection first, so a menu
item is just a command run on the selection
([interaction](../reference/interaction.md#7a-context-menu) has the full rules).

```ts
view.on("context-menu", (e) => {
  // e.target: node | port | connection | canvas, by stable IDs; e.hits: every hit, topmost first
  // e.selection: { nodes, connections } after the select-on-open rule
  // e.invocation: "mouse" | "pen" | "touch" | "keyboard"; e.modifiers
  // e.client, e.viewport, e.world: where to put the menu
  const menu = document.createElement("div");
  for (const { id, labelKey } of view.commands.list()) {
    const args = id === "edit.paste" ? { at: e.world } : undefined; // "Paste here"
    const state = view.commands.availability(id, args);
    const item = document.createElement("button");
    item.textContent = myLabels[labelKey] ?? id;
    item.disabled = !state.available;
    if (!state.available) item.title = state.rejection.message; // why it is unavailable
    item.onclick = () => {
      view.commands.run(id, args); // same patch and undo step as the shortcut
      handle.dispose();
      view.element.focus();
    };
    menu.append(item);
  }
  const handle = view.overlay.attach(menu, { kind: "viewport", point: e.viewport });
});
```

`edit.paste` with `{ at }` centres the pasted fragment at that world point instead of at
the pointer, which also covers touch, where there is no hover pointer. A real menu skips
commands that need arguments it cannot supply (`nodes.nudge`, `view.reveal`) and those
without a label; `demos/first-graph/context-menu.ts` is a complete one with arrow keys,
Escape and click-away. Touch long-press waits `interaction.longPressMs` (default 500;
`false` turns it off).

### What the ports say while a wire is dragged

While a wire is drawn or moved, the ports within 80 screen pixels of the pointer answer
before the pointer reaches them. At most the nearest 32 are checked, each against the
connection policy only (a validator is never asked about them) and each pair once per
gesture. A port the policy would reject fades; the others keep their look. The nearest accepted
port grows as the pointer comes within 40 pixels, up to 1.8 times, and the wire's loose end turns from
pointing back at its source towards that port's direction by the same amount, so the curve
already has its final shape when the end snaps onto the port. All of it is drawn on the interaction
layer, so the scene is never repainted for it, and nothing is drawn below the zoom where ports
are hidden.

The port under the wire's end answers through itself, with no icons beside it: it grows when
it takes the wire, and a port that rejects it is outlined in the error colour. The point at
the wire's loose end is not drawn while the end is on a port.

Whatever needs words goes into one text-only callout with a triangle pointing at the port, in
`calloutTextColor` on `calloutFill` (by default the text colour on the background tinted with
it): "Can't connect" and the policy's reason for a rejection, "Checking…" while a validator
decides, and "Several ways to connect" when the policy offers alternatives. An accepted port
gets no callout. It opens on the side the wire does not come from and moves or flips to stay
inside the view.

### Connection choices: a chooser, not a picker

When a connection is released on a port for which the policy offers several alternatives
(see [connecting](using-the-model.md#3-connecting-and-what-a-rejection-looks-like) in the
model guide), the view asks one function of yours and waits. Without one it commits
nothing and the port's callout says "Several ways to connect". Which port was hit is never asked: the usual
nearest-first order decides
([interaction](../reference/interaction.md#4b-choosing-between-policy-alternatives)).

```ts
view.setConnectionChooser(async ({ options, world, signal }) => {
  // options: [{ key, connectionKind, label, plan }], in policy order
  const picker = buildPickerList(options);           // your DOM
  const handle = view.overlay.attach(picker, { kind: "world", point: world });
  try {
    return await new Promise<string | undefined>((resolve) => {
      picker.onpick = (key) => resolve(key);         // a key commits one connect
      signal.addEventListener("abort", () => resolve(undefined)); // Escape, a press elsewhere, dispose
    });
  } finally {
    handle.dispose();
    view.element.focus();
  }
});
view.setConnectionChooser(undefined); // remove it again (cancels a pending choice)
```

The same function can go in `input.chooseConnection` at mount. While it is pending, the
preview stays, graph shortcuts do nothing, and the chosen connection is validated again
when it is committed. A thrown error, a rejected promise, an unknown key or `undefined`
commit nothing. With a connection validator installed (next section), the chosen
alternative is judged before it connects: the target shows as pending, the connection is
created when the verdict arrives, and a refusal reaches `connection-rejected`. Escape, a
press elsewhere, locking, a reset and `dispose()` cancel that wait like they cancel the
choice, and so do the removal of a port or node of the picked connection and an external
change to one (reported as `gesture-cancelled`, as for a drag). The commit of the choice
itself does not cancel it. `demos/ports-and-rules/choice-picker.ts` is a complete picker
with a demo policy.

### Verdicts: connecting while a validator decides

When the model has a connection validator (`connectionValidator`, see
[connecting](using-the-model.md#3-connecting-and-what-a-rejection-looks-like) in the model
guide), a connect drag shows a target whose answer is not known yet as **pending**: its
callout says "Checking…". The view asks the validator once for that pair, and the port grows
or turns red with the reason as soon as the answer arrives, without the pointer moving.

- Releasing on a pending target keeps the preview where it was released and commits
  nothing. An accepted answer then makes one connection (one undo step); a refused or
  failed one commits nothing and reports the reason. No pointer is down while it waits, so
  the user can hover, pan and zoom.
- Escape, a new press, a lock, a document reset, disposal, and the removal of either port
  end the wait, abort the request and ignore a late answer. A press on another port starts
  a new connect gesture at once. Blur and a hidden tab do not end it. The tool's states are
  in [interaction](../reference/interaction.md).
- **`"connection-rejected"`** carries `{ rejection, source }`: the code (for example
  `"backend-rejected"` when the validator refused for a reason of its own), the message and the
  affected IDs, and `source: "gesture"` (a pointer gesture) or `"command"` (a view command
  such as paste, or an undo or redo the policy refuses). It fires for a verdict, for a
  policy refusal on release over a refused port, and for a commit the model refuses. Show
  it in your own UI:

  ```ts
  view.on("connection-rejected", ({ rejection }) => statusLine.show(rejection.message));
  ```

- **`"gesture-cancelled"`** carries `{ reason, ids }`: `"entity-removed"`,
  `"external-change"` or `"entity-changed"` (an entity the gesture uses was removed,
  changed by an external change, or changed by a local edit, undo or redo it did not make,
  with its ID), `"locked"` or `"reset"`. Escape and the user's own actions are not reported.
- The view reads the verdicts from `model.verdicts`. The mount option `verdicts` passes
  another verdict service, for a model that has none of its own. Several views on one model
  share a request, and disposing one aborts a request only when no other view wants it.

The ports and rules demo (`demos/ports-and-rules/rules.ts`) wires a delayed validator that can refuse
new links into the Logger.

### Drop target: content dragged in from outside

Dragging a component from your own library tree onto the canvas is your app's gesture: it owns
the drag source (pointer events or native drag and drop). The view owns the ghost, the grid
snap and the report. Feed `view.dropTarget` the pointer while the content is over the view:

```ts
const item = {
  payload: { component: "pump" },            // yours; the view never reads it
  size: { width: 120, height: 60 },          // the node's size in world units
  title: "Pump",                             // drawn below the ghost
  icon: { asset: "pump.svg", tint: "#7fb0e0" }, // the key the node painter resolves
  nodeType: "pump",                          // lets update refuse early
};

window.addEventListener("pointermove", (e) => {
  const state = view.dropTarget.update(e.clientX, e.clientY, item);
  // state.inside, state.position (centre), state.topLeft, state.rejection
});
window.addEventListener("pointerup", () => view.dropTarget.release());
window.addEventListener("keydown", (e) => e.key === "Escape" && view.dropTarget.cancel());

view.on("drop", ({ payload, position, topLeft }) => {
  // The ordinary create command: permissions, the backend's answer, placeholders and
  // history work as for any other creation.
  model.execute({ kind: "createNode", type: "pump", position });
});
```

- `update` returns where a drop would land and why it would be refused. The ghost is drawn in
  the refused state when the view is locked, when the model cannot be edited, or when the model
  does not allow creating `nodeType` (without a `nodeType` only the first two are checked).
  Outside the view `update` returns `{ inside: false }` and no ghost is drawn.
- The ghost is centred on the pointer. With a `gridStep` its top-left corner snaps to the grid,
  as a moved node's corner does, and `position` (the node's centre, what `createNode` takes)
  and `topLeft` both follow from the snapped bounds.
- `release()` raises one `"drop"` event when the last position was accepted, then clears the
  ghost; `cancel()` clears it without an event. Locking the view or disposing it ends a drag.
- The view creates nothing itself, so a backend that names nodes is asked exactly as for a
  creation from a menu.

## 12. Clipboard and your own commands

This section answers what the view's clipboard offers beyond the keyboard, and how to hand
a clipboard command to your own code.

### Clipboard: copy, cut, paste, duplicate

With an editable model the keyboard does it all (Mod+C, X, V, D; see
[interaction](../reference/interaction.md#clipboard-shortcuts-the-native-route)).
`view.clipboard` covers what your app adds around it:

```ts
// Export / import dialog: the path that works when the browser denies clipboard access.
const exported = view.clipboard.exportText();      // Result<string>: the selection as text
if (exported.ok) textarea.value = exported.value;
view.clipboard.importText(textarea.value);         // PasteOutcome, like a paste

// A toolbar Paste button: the async Clipboard API, which may prompt.
const outcome = await view.clipboard.pasteFromSystem();
if (!outcome.ok && outcome.rejection.code === "clipboard-unavailable") showImportDialog();

// Every paste and duplicate, from any route: what was created and what was left out.
// On a synced model a paste the backend has not answered yet reports `status: "pending"`;
// if the backend refuses it later, a second event carries its rejection unchanged.
view.clipboard.on("paste", (o) => {
  if (o.ok && o.value.excluded.length > 0) notify(o.value.excluded);
  if (!o.ok) notify(o.rejection.message);
});
view.clipboard.on("clipboard-error", (e) => console.warn(e.message));
```

`view.commands.run("edit.copy")` and the other clipboard commands also work from code.
Copy from code fills the view's in-app buffer at once and starts
`navigator.clipboard.writeText` on a best-effort basis; a refusal comes back through
`on("clipboard-error")`, never as an exception. `edit.paste` from code pastes the in-app
buffer. `navigator.clipboard` is read when the view mounts, never at import, and
`input.clipboard.system: false` keeps everything in-app.

Why it works this way: the only prompt-free way to read the clipboard is the browser's own
`paste` event, which fires only for a real key press, so the keyboard shortcuts use it. The
async Clipboard API is fine for writing, but reading through it prompts (Chromium) or shows
a "Paste" button (Firefox, Safari). Custom MIME types are not portable, so the fragment
travels as JSON text with a format marker
([format](../reference/format.md#9-clipboard-envelope)); that same text pastes into another
tab and serves as the export format. Each view owns its own buffer; the system clipboard is
the shared channel.

#### Routing the clipboard to the app code

The keymap decides which clipboard commands the keyboard and the browser's Edit menu run.
To turn one off, leave its chord out of `input.keymap`; its native event then does nothing.

To have your backend do the work instead, register your own command under the built-in
ID. It replaces the built-in for the shortcut, the native event and your menus, and the
library's clipboard is not touched for that command:

```ts
import { COMMAND_IDS } from "@paceholder/nodeeditor-js/view";

const remove = view.commands.register({
  id: COMMAND_IDS.duplicate,
  labelKey: "command.edit.duplicate",
  availability: (_args, ctx) =>
    ctx.selection.nodeIds().length > 0
      ? { available: true }
      : { available: false, rejection: rejectionOf("empty-fragment", "Select a node") },
  run(args, ctx) {
    // A "Paste here" menu passes { at }; a shortcut leaves the pointer in the context.
    const at = (args as { at?: Point<"world"> } | undefined)?.at ?? ctx.pointer;
    backend.duplicate(ctx.selection.nodeIds(), at); // the app code then syncs the new graph
    return { ok: true, value: { changed: false } };
  },
});
```

- `ctx.pointer` is the pointer's world position while a mouse or pen is over the view,
  and absent otherwise.
- Copy and cut receive `{ sink }` from a native event: call `sink(text)` synchronously to
  put your own text on the system clipboard. Paste receives `{ text }`.
- Return `{ changed: false }`: the change arrives later, when your app code calls
  `model.syncGraph(graph, revision)` with the backend's new graph.
- A replacement without `allowWhenLocked: true` is refused while the view is locked, like
  any command you register.
- The remover leaves the ID empty; the built-in does not come back. A remount does bring
  it back and drops your command, so register again after a remount. With React, register
  in an effect keyed on the view.

You often do not need any of this. With a synced model whose backend names new nodes
(`nodeCreation: "delegated"`, see [the synced-model guide](synced-model.md)), copy and
paste stay on the client with JSON on the system clipboard, so several clients can paste
into each other with no server-side buffer. A paste reaches the app code as one
`create-fragment` intent, and a duplicate as one `duplicate` intent that carries only IDs
and an offset, for the backend to copy in one operation.

## 13. Exporting an image

This section answers how to put a graph into a document, a report or a ticket.

`view.exportImage(options)` draws the graph into a PNG and returns it as a `Blob`. It uses the
view's painters, theme and pictures, but draws a picture of the document, not of the
session: there is no selection, hover, gesture preview or presence, and the
[level of detail](#7-level-of-detail) is full whatever the view's zoom, so titles and
ports are there even when the view is zoomed far out. The view, its viewport, the model
and the history are left as they are.

| Option       | Default     | Meaning                                                                                                    |
| ------------ | ----------- | ---------------------------------------------------------------------------------------------------------- |
| `area`       | `"content"` | `"content"`: the whole graph. `"view"`: what the view shows now. `"selection"`: the selection, see below    |
| `scale`      | `2`         | Image pixels per world unit                                                                                 |
| `padding`    | `16`        | World units of margin around the content or the selection; not used for `"view"`                          |
| `background` | `"theme"`   | `"theme"`: the theme's background colour, without the grid. `"transparent"`: nothing behind the entities    |
| `timeoutMs`  | `10000`     | How long to wait for pictures that are still loading                                                       |

For `"selection"`, the image shows the selected nodes, groups and connections, and the
connections whose two ends are both on selected nodes. Entities your item state hides stay
hidden. For the content and the selection, the image covers everything the painters draw,
also past the entities' bounds (a title wider than its symbol, a glow your painter adds):
the export measures that in a quick low-resolution pass before it draws the image.

Pictures are loaded for the export with your resolver into a cache of the export's own,
which is released at the end, so a large image never pushes the pictures on screen out of
the view's cache. The export paints, waits while a picture is still loading, and paints
again, until every picture has loaded or failed or the time is up. If the model changes
meanwhile, the image shows it as it was at the last paint.

The library starts no download and touches no clipboard; what to do with the `Blob` is
yours. Saving it as a file:

```ts
const result = await view.exportImage({ scale: 2 });
if (result.ok) {
  const url = URL.createObjectURL(result.value.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "graph.png";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
} else {
  showMessage(result.rejection.message);
}
```

Copying it to the system clipboard, from a click or a key press (browsers allow the
clipboard only then). Passing the promise rather than the `Blob` keeps Safari's permission
while the image is drawn:

```ts
const png = view.exportImage({ area: "selection" }).then((result) => {
  if (!result.ok) throw new Error(result.rejection.message);
  return result.value.blob;
});
await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
```

**What is missing.** `result.value.missing` lists what the image could not show:
`overlays`, the nodes in the area that carry [HTML content](#6-overlays-html-content-on-the-view)
(HTML is not drawn into the image); `assets`, the references of pictures that failed or
had not loaded in time; and `painters`, the entities whose painter threw, drawn with the
view's error mark instead. All three empty means the image is complete.

**Rejections.** An export that cannot give an image is rejected, never thrown and never
answered with a blank image:

| `rejection.code`    | When                                                                                                                         |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `nothing-to-export` | The area is empty: an empty graph, or nothing selected                                                                       |
| `image-too-large`   | The image is over the browser's canvas limit (16,384 pixels on a side, less on iPhone and iPad); `largestScale` is the scale that fits |
| `disposed`          | The view was disposed before or during the export                                                                            |
| `out-of-range`      | An option is not a valid number, such as a scale of 0                                                                        |

The demo `demos/icons-and-symbols` has a Save as PNG button.

## 14. Advanced: drawing on the interaction layer, and measuring

This section answers how to draw transient things of your own, show other users, and
measure what the view does.

### Interaction painters

Interaction painters draw transient things (a connection preview, a marquee, candidate
highlights). They are ordered and run in world space; set `ctx.setTransform` to
`frame.viewportToDevice` to draw in CSS pixels.

```ts
const remove = view.interactionPainters.add({
  order: 10, // lower paints first; default 0
  paint(ctx, frame) {
    ctx.strokeStyle = frame.theme.selection;
    ctx.lineWidth = 2 / frame.viewport.zoom;
    ctx.strokeRect(0, 0, 100, 60);
  },
});
view.invalidate("interaction"); // repaint just this layer after your state changed
remove();                      // adding and removing both request a repaint
```

The built-in gesture previews paint at order 10, the resize handle at 20 and presence at
100.

The third argument of `paint` is the item state the scene painters read. Its
`placeholders()` lists the pending node creations of a synced model whose backend names
new nodes (type, requested position, state); the library does not draw them. A new
placeholder, or an accepted edit that clears an `unconfirmed` flag, changes nothing in the
graph the view reads, so the view does not repaint for it by itself. If you draw them, call
`view.invalidate("scene")` or `view.invalidate("interaction")` when your app code hands over
or answers an edit.

### Presence

Presence shows other users' cursors and selections. Your app code supplies the data in
world coordinates; the view draws it on the interaction layer and never touches the model
or its history.

```ts
view.setPresence([
  { id: "u1", kind: "cursor", at: point<"world">(220, 140), color: "#e91e63", label: "Ann" },
  { id: "u2", kind: "selection", nodes: [pump.id], color: "#03a9f4" },
]);
view.setPresence([]); // clear
```

Cursor glyphs keep their size on screen; selection outlines are dashed boxes around the
nodes' bodies.

### The resize handle

The resize handle is a built-in interaction painter at order 20: above gesture previews,
below presence. It draws an 8 x 8 CSS-pixel grip inside the screen bottom-right corner of
the single selected node whose type opted in to resizing (`capabilities: { resize: true }`),
follows the preview frame while that node is being resized, and hides during a move. Its
geometry (`resizeHandleOf` in `@paceholder/nodeeditor-js/view/advanced`) is the same function
the resize tool picks with, so the `nwse-resize` hover cursor, the drawing and the press
always agree. App code that assembles its own view from building blocks adds it with
`createResizeHandlePainter(source)`, or wires selection, probe and preview in one call with
`createResizeHandles(deps)`.

### Two views of one model, and the shared scene

Two views can show one model, each with its own viewport, theme and selection. What differs
between them is the transformation and the styling; the geometry (node bounds, port positions,
wire paths and the spatial index) is the same, so it is built once. Mount the second view with
`shareSceneWith` and it reads the first view's scene instead of building its own:

```ts
const left = mountView(leftElement, { model, geometry, painters });
const right = mountView(rightElement, {
  model,
  shareSceneWith: left,   // same model; geometry, routes and z-order come from `left`
  painters,               // its own painters, theme and input
  theme: darkTheme,
});
```

Selection is view information, not model information, so each view keeps its own and the
selected nodes are drawn on top in that view only. Passing `geometry`, `routers` or `zOrder`
together with `shareSceneWith` throws, as does a different model or a view that is already
disposed. The scene lives until the last view using it is disposed. `demos/two-views`
mounts its second view this way.

### The minimap

A minimap is a small picture in a corner of the view that shows the whole document: every node
and wire, scaled by one factor into a box that has the main view's shape, with a frame that marks
the area the main view shows. It is a view option, not a second view, so it needs no registries and
builds no data of its own:

```ts
const view = mountView(el, {
  model, geometry, painters,
  minimap: { placement: "bottom-right", width: 200, inset: 12 },
});
view.minimap.setPlacement("top-left");   // or "none"
view.minimap.setVisible(false);          // keeps its corner
view.minimap.setOptions({ placement: "top-left", width: 160 }); // replaces all options; false removes it
```

It paints from the view's own scene at the overview level: plain rectangles and wires, no
titles, ports or node painters. It shows no selection or hover, and a node being dragged stays at
its old place in it until the drop. The picture holds the document's bounds and the frame with a
small margin, so the frame never leaves the box, and the box keeps its size when the document
grows (the picture scales down instead). The frame is a DOM element over the picture, so panning
inside the document moves only the frame; the nodes are painted again only when the model, the
box's size, the theme or the fitted area changes (for example while the main view looks at empty
space).

The minimap takes pointer input, on the minimap only: drag the frame to pan the main view, or press
anywhere else on the picture to centre the main view there (eased, or at once with reduced motion)
and carry on dragging. During a drag the picture holds still, so the frame stays under the pointer,
and it fits again on release. The input only moves the viewport: it never reaches the main view's
tools and never changes the model, the selection or the history, and it works while the view is
locked. The wheel over the minimap does nothing. It is a pointer shortcut for what the view offers
from the keyboard (arrow panning, zoom and fit commands), so the box stays hidden from assistive
technology; an app that wants a labelled control adds its own. Its look follows the view's theme;
`minimap.theme` overlays settings of the same kind for the minimap alone (a colour per node type,
say), and the tokens `minimapFill` and `minimapStroke` colour its box, `minimapFrameFill` and
`minimapFrameStroke` its frame. Keeping it clear of other things in the same corner is the app's
business.

### Smooth zoom and fit, and the controls panel

The commands `view.zoomIn`, `view.zoomOut`, `view.fitAll` and `view.fitSelection` take
`smooth: true`, and the viewport eases there over a few frames, zoom and centre together:

```ts
view.commands.run("view.zoomIn", { factor: 1.4, smooth: true });
view.commands.run("view.fitAll", { smooth: true });
```

Quick presses add up (three presses end at 1.4 cubed), any other change of the viewport (a
pan, the wheel, your own call) stops the movement where it is, and with reduced motion set in
the system the viewport jumps. Without `smooth` the commands jump as before.

`mountViewControls(view, options)` adds the ready-made panel of zoom in, zoom out, fit and
lock in a corner of the view. Its options are `corner` (a corner or `"none"`, default
`"bottom-left"`), `buttons` (set one to `false` to leave it out), `zoomStep` (default 1.4) and
`labels`; the handle it returns has `setOptions` and `dispose`. The buttons are plain, with
stable class names (`nodeeditor-controls__zoom-in` and so on) and inline icons, drawn in the
view's theme (node fill, border, text colour, selection colour for focus and the pressed lock);
any CSS of yours on those class names wins over that look.
Zoom and fit run the commands above, so a button is disabled with the command's reason exactly
when the command is unavailable, and they work while the view is locked; the lock button follows
the view's `"lock"` event. An app that draws its own panel uses `createControlsController`
from `view/advanced`, which holds all of this behaviour (the React `ViewControls` is a thin
renderer of it). `demos/minimap` shows the minimap and the panel together.

### Render statistics

```ts
const s = view.renderStats();
s.layers.scene.lastPaintMs;      // duration of the last paint of each layer
s.nodes;                         // { painted, culled } at the last scene paint
s.paths;                         // { painted, culled } for connections
s.scenePaints;                   // scene frames painted
s.framesPainted;                 // frames in which at least one layer painted
s.lastPaintedInputSeq;           // see noteInput
```

`renderStats()` is cheap and contains counts and timings only, never scene data.
"Culled" means in the model but outside the visible rectangle, so it shows that off-screen
nodes cost nothing to paint. To measure latency from input to pixels, tag the input you
are handling with `view.noteInput(seq)`; `lastPaintedInputSeq` reports it once a frame
that began after the call has painted. `view.geometryStats()` reports the geometry scene's
work counters (useful to check that a theme change recomputed no geometry), and
`view.invalidate(...)` plus `view.assets.stats()` complete the debugging surface.

## 15. Complete examples

This section answers where to find working code.

The demos in `demos/` are complete, runnable pages, one idea each; `npm run demo` serves
them with live reload, and the site built from `main` is at
<https://paceholder.github.io/nodeeditor-js/>. The first graph demo (`demos/first-graph`) is the
smallest: a model, a view, a context menu and the undo history. The minimap demo
(`demos/minimap`) shows the minimap and the controls panel.

Previous: [Using the model](using-the-model.md) | Next: [Dataflow](dataflow.md)
