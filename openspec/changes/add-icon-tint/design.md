# Design

## Context

- `createAssetService` (`src/view/render/assets/asset-service.ts`) keeps one `Entry` per
  reference. `load` calls the resolver, `decodeAsset` screens SVG text (`screenSvg`) and loads
  it through an `<img>` object URL, and bitmaps are cached per reference and zoom bucket.
- An SVG shown through an `<img>` cannot inherit CSS: `currentColor` is black there. So the
  colour has to be in the markup before the image is decoded.
- Painters reach assets through `AssetDrawer.drawAsset(ref, rect)`; the image-symbol painter
  reads the node's asset reference and `style` (the resolved node style tokens).

## Decisions

### D1. The tint is part of the cache identity

The host asked whether a tint is identity or a painter concern after loading. Identity:
a post-load tint would need a second raster pass per frame or a second canvas, and it could
not recolour only the strokes that use `currentColor`. The cache key becomes reference,
tint and bucket. Unused tints leave through the existing least-recently-drawn eviction.

### D2. Resolve and screen once per reference; one decoded entry per tint

The resolved SVG text is screened once and kept (it is counted in `sourceBytes` like today's
decoded source). Each tint is a new decoded entry made from that text with `currentColor`
replaced by the tint. The resolver is never called again for a new tint, so a theme change
costs no host work.

`status(ref)` stays as it is and reports the untinted state of the reference; a second
optional argument, `status(ref, tint)`, reports a variant. `retry(ref)` and `invalidate(ref)`
apply to every variant of the reference.

### D3. Colours are checked, not escaped

The tint is inserted into SVG markup, so only a strict grammar is accepted (`#rgb`,
`#rrggbb`, `#rrggbbaa`, and `rgb()`, `rgba()`, `hsl()`, `hsla()` with digits, dots, commas,
percent signs, spaces and slashes only). Anything else is ignored: the asset is drawn
untinted. Screening runs on the original text, before the substitution; the substituted
colour cannot add an element or an attribute.

### D4. The theme provides the default tint

A new optional node style token `iconTint` (no default, so today's look is unchanged). The
image-symbol painter passes `style.iconTint` to `drawAsset`. A host with one icon colour per
theme sets one token per theme; a host with colours per node type or per node sets the token
in the theme's type or entity overrides. A custom painter may pass any colour.

### D5. Raster assets ignore the tint

A PNG has no `currentColor`. Recolouring pixels would be a different feature (a mask). The
guide says so.

## Risks

- A custom painter that calls `drawAsset` with two arguments keeps working.
- An SVG that does not use `currentColor` looks the same with any tint, and the tinted
  variant is then a wasted copy. The service does not look for `currentColor` in the text
  and just draws the variant; the cost is one extra decode per tint, bounded by the budget.
