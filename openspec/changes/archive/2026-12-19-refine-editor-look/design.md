# Design

## Colour roles

Three editor hues, each with one meaning:
- accent blue for selection, marquee and focus;
- red for errors;
- amber for warnings.

Everything else is neutral, so the app's port-type colours stand out. The dark defaults move to a slightly cooler, darker canvas (`#1c1f25`, node fill `#2b3039`). The demos give the light values through the CSS custom properties, as before.

| Token | Dark default | Light (demos) |
| --- | --- | --- |
| selectionColor | #4ea1f3 | #2f6fbd |
| nodeStroke | #67707f | #afafba |
| connectionColor | #7a8396 | #8a8a96 |

A theme sets only its core values. The finer ones are optional and derived when unset, in one module of the theme layer (`derive.ts`). A colour is laid over another as painting it partly transparent would look; the result is one colour, worked out from the parsed sRGB values, or a CSS `color-mix` for a colour that is not understood:

| Token | Derived from |
| --- | --- |
| nodeHeaderFill | the text colour over the node fill at 5% |
| nodeDividerColor | the border colour at 50% |
| nodeHoverStroke | the text colour over the border at 45% |
| secondaryTextColor | the text colour at 72% |
| secondaryFont | the font at 90% of its size, a whole pixel |
| calloutFill | the text colour over the background at 20% |
| calloutTextColor, iconTint | the text colour |
| portFill, groupStroke | the node border colour |
| groupTitleColor | the text colour at 80% |
| alignmentGuideColor, groupJoinColor | the selection colour |

This makes an existing pattern the rule: an unset icon tint was already the text colour, and the minimap's colours already followed the scheme when unset, while the "Tokens are independent" requirement said no token follows another. That requirement goes. A value the app sets always wins, so a derived value only fills a gap, and a theme no longer needs a dozen values to look consistent. `view.theme()` still returns the tokens as set, so patching a theme from it never turns a derived value into a fixed one.

The paint frame carries the resolved theme, and `resolveStyle` derives from the values after the overrides, cached per theme and override entry, so painters, built-in and custom, read finished values and nothing is mixed twice. Titles are the font made semibold; the callout and presence labels use the font's family at a fixed screen size, and a presence label's text is black or white, whichever contrasts with the person's colour.

## Selection

`drawNodeSelection` strokes the node's own outline (no gap) at `selectionWidth`. The painter's border lies under it, so a custom painter's shape still gets the outline of its body box.

## Sizes and the zoom

Theme widths and radii are multiplied by one unit, `sizeUnit(theme, zoom)`:
- with `scaleWithZoom` (the default) it is one world unit, so wires, borders and ports scale with the nodes, but never less than half a CSS pixel per unit: below zoom 0.5 sizes stop shrinking, so a 2-unit wire is at least 1 pixel and a zoomed-out scene neither loses its wires nor clutters;
- without it, one CSS pixel at every zoom.

Icons (padlock, pin), the callout and pointer targets are screen-sized at every zoom.

## Ports

`PortGlyphInput` gains `connected` (the port has a connection) and `hovered`. The port layer reads `connected` from the reader's per-port index; it allocates nothing per port.

The built-in glyph is drawn in one colour, `portFill`, which defaults to the node border colour: a connected port is a solid disc of it, a free port a 1.5-unit ring of it around the node fill. The ring is traced at `r - lineWidth / 2`, so the outer edge is the same in both states and size never encodes state.

Hover is applied by the port layer, not the glyph: it scales the context by 1.4 about the anchor before calling the glyph, so any glyph, including an app's, grows. Nothing is drawn around it: the growth is the cue.

## Card

A card casts a soft shadow in `nodeShadowColor` (blur 5, 1.5 down, at full detail only), as in the review's samples; `transparent` turns it off.

The header is filled with its own tint and closed by a 1-unit divider, instead of the border colour at 0.28 alpha.

| Element | Style |
| --- | --- |
| Title | weight 600 of the theme font |
| Port labels | 12 units in the label colour |
| Secondary label | 11 px |

Card geometry places the first row centre 18 below the header and keeps 18 below the last row centre. A hovered node's border is lifted towards the text colour.

## Nearby ports while a wire is dragged

The connect tool already has the pointer, the source and the local policy check.

**Finding ports.** On each move it queries the scene's spatial index for ports within 80 screen pixels of the pointer (a world rectangle, then a distance check). It keeps the nearest 32 and checks each with the local rules only.

**Cache.** The result is cached per port for the gesture; the cache is cleared when the gesture ends or the model changes.

**Drawing.** The preview gets a list of `{ endpoint, distancePx, passes }`:
- failing ports are faded by a translucent background-colour disc drawn on the interaction layer (nothing in the scene is repainted);
- the nearest passing port is scaled by `1 + 0.8 * (1 - d / 40px)`, from 1 at 40 px to 1.8 on the port; these ranges are close to the predecessor's (40 to grow, 80 to react to a refusal), so ports react only to an end that is clearly heading for them;
- the wire's loose end is routed with a direction blended, by the same closeness `1 - d / 40px`, from pointing back at the source to the port's own outward direction, so on arrival the curve already has the shape it keeps and nothing jumps.

Nothing of this is drawn below `lodHidePortsBelow`.

**The port under the pointer.** The port the wire would join answers through the port itself: it grows when it takes the wire, and a port that rejects it is outlined in the error colour. Anything more is said in words in the callout, never with icons by the port. The old accept ring is gone, and the point at the wire's loose end is not drawn while the end is on a port, so nothing stacks on the port.

**Backend.** The backend verdict driver is unchanged: it asks only about the port under the pointer. While that answer is pending, the callout says "Checking…".

## Callout

`drawReason` becomes a callout, text only:
- a rounded rectangle (radius 6) in `calloutFill`, with a soft shadow;
- a 6 px triangle pointing at the port;
- for a rejection, "Can't connect" in semibold and the reason under it; "Checking…" while the backend decides; "Several ways to connect" when a choice is needed; nothing for an accepted port. The words keep these states apart without relying on colour.

It opens below the port when the wire comes from above, above it otherwise, starting just left of the port, and flips or moves sideways to stay inside the view.

## Grab cue

The cue is drawn on the interaction layer, so hovering a wire never repaints the scene. It lays the background colour, partly transparent, over the wire from the grab point to its port: from inside the port, clipped to everything but the port's disc, so the fade meets the port's edge without dimming the port, and wide enough to cover a selected wire's outline.

## Label halo

The image-symbol label is stroked first in the background colour (4 px, round joins), then filled.

## Minimap

`minimapFill`, `minimapStroke` and `minimapFrameStroke` default to derived values when the theme does not set them:
- fill: the background colour;
- border: `nodeStroke`;
- frame: `selectionColor`.
