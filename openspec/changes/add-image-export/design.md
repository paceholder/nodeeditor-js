# Design

## Context

- `paintScene` already draws one scene into any 2D context from a frame, a theme and a view state;
  the minimap uses it that way, with a size, viewport and state of its own.
- `paintScene` skips entities that the view state reports as hidden.
- A painter's `drawAsset` answers `pending` while a picture loads or while only a less sharp one is
  ready, and `failed` when there is none.
- HTML on nodes lives in the overlay host, which knows the node each element is anchored to.

## Decisions

### D1. One method on the view
`exportImage(options?): Promise<Result<ImageExport, Rejection>>`, with options `area`
(`"content"`, `"view"` or `"selection"`, default `"content"`), `scale` (image pixels per world unit,
default 2), `padding` (world units, default 16, not used for `"view"`), `background` (`"theme"` or
`"transparent"`) and `timeoutMs` (default 10,000). It answers `{ blob, width, height, missing }`.
It belongs to the view because the painters, theme and pictures do.

### D2. Full detail at any zoom
The frame is built at zoom 1 with `scale` in the place of the device pixel ratio. Level of detail
depends on the zoom alone, so a graph viewed from far out still exports with titles and ports.

### D3. A picture of the document, not of the session
The view state passed in reports no selection, hover or edits. For `"selection"` it reports
everything else as hidden: what is drawn is the selected nodes, groups and connections, and the
connections whose two ends are both on selected nodes.

Entities the app's own item state hides stay hidden; the view's drag previews hide nothing, so a
node being dragged is drawn where the document has it.

### D4. Pictures from a separate asset service
The export makes a temporary asset service with the view's current resolver and disposes it at the
end. Sharing the view's would let an export at scale 4 push the pictures on screen out of the
cache. The cost is asking the resolver once more per picture. The export paints, waits while any
picture is pending, and paints again until none is or the time is up.

### D5. One moment of the model
Edits can commit while pictures load. Each pass paints from the current model, and the area is
measured again before it, so the image is always one consistent state: the one at the last pass.

### D6. Size limit
Browsers limit canvas size, and some return a blank image instead of an error. The published
figures disagree and vary with the version and the device's memory: desktop Chromium and Safari
allow 16,384 pixels on a side and 16,384 x 16,384 in area, Firefox more, and Safari on iPhone and
iPad 4,096 x 4,096 in area (the view's own canvases are already capped there). So the limits are
16,384 on a side and 268,435,456 in area, and the export also probes the canvas it made: it draws
one pixel in the far corner and reads it back. A canvas the probe finds blank is treated as over
the small limit (16,777,216 in area). An image over the limit is rejected as `image-too-large`
with the largest scale that fits, rounded down to three significant digits. An empty area is
rejected as `nothing-to-export`, and a disposed view with the existing `disposed` code. The two
new codes join the library's rejection codes, so the result is the usual `Result` with a
`Rejection` that also carries `largestScale` (`ImageExportRejection`).

### D7. What is missing
`missing` is `{ overlays, assets, painters }`: the nodes in the area with a visible HTML element
anchored to them (the overlay host lists them), the references of pictures that failed or were
still loading at the last pass, and the entities whose painter threw (drawn with the view's error
mark). To name those, the painter error callback of the scene layer now also gets the ID of the
node, port, connection or group being painted; existing callers ignore it. All empty means the
image is complete.

### D8. SVG export is postponed
The owner chose PNG now and SVG later; the "Image export (SHOULD)" requirement stays implemented in
part. What an SVG export would meet, found while deciding:

- **How it would work.** Painters get a stand-in context that records Canvas2D calls and writes SVG.
  It needs no canvas, so it would also give an export without a browser.
- **Exact.** Every call the library's painters make: path building (`moveTo`, `lineTo`,
  `bezierCurveTo`, `arcTo`, `arc`, `ellipse`, `rect`, `roundRect`), fills and strokes with width,
  caps, joins and dashes, `globalAlpha`, transforms, `save`/`restore` and clips. Gradients too.
- **Close, not identical.** The card painter's shadow becomes an SVG drop-shadow filter.
- **Pictures.** The painter draws a bitmap the asset service already made, so the SVG source is gone
  by then. A vector picture needs a way through the asset service to the screened, tinted SVG text;
  without one, each picture is embedded as a PNG.
- **Text.** It stays text, set in the theme's system-font stack, so the program that opens the file
  picks the font. Widths then differ from what canvas measured: titles shortened with an ellipsis can
  overflow or leave a gap, and `top`, `bottom` and `middle` baselines sit differently between
  programs. Turning text into outlines needs glyph shapes, which canvas cannot give, so a font
  library.
- **Lost, and listed as missing.** An app painter's `Path2D` (its shape cannot be read back), pixel
  work (`getImageData`, `putImageData`), `filter`, composite modes such as `destination-out` or
  `xor`, and HTML on nodes. A drawn canvas or video goes in as a raster picture. A painter that asks
  the real canvas (`isPointInPath`, `getTransform`) may draw differently.

The PNG export's area, waiting for pictures and report of what is missing are written to be reused.

### D9. The area covers what painters draw
A node's painted bounds cover what its geometry knows, and painters may draw past them: the title
under an image symbol is centred and as wide as its text, while the band the geometry reserves
for it is only as wide as the picture. An area made of painted bounds alone cut such titles at
the image's left and right edges. So for the content and the selection the export first paints
the area, grown by 200 world units, once at a low resolution (at most a million pixels, at most
half a pixel per unit) on a transparent canvas without pictures, finds the box of the pixels
drawn, rounds it outward by one measuring pixel, adds it to the area, and only then pads. The
visible area is taken as it is. The title band's width in the geometry would fix the same gap for
group frames and culling as well; it needs the view's fonts in a scene that views with different
themes can share, so it is left to a change of its own.

## Risks / Trade-offs

- App painters that read the page or keep state between frames may draw differently off screen.
- The temporary asset service has no shared budget, so many large pictures at a high scale use a
  lot of memory for the length of the export.
- Painters run twice per pass, once to measure what they draw (D9) and once for the image, so a
  painter that keeps state between calls sees an extra call.
