# Proposal

## Why

A host's monochrome icons are SVGs drawn with `currentColor`. A canvas image cannot inherit a
colour: the browser draws `currentColor` as black in an image. Today the host rewrites the
markup per colour and keeps its own cache key (content hash plus colour), so a theme change
means rebuilding and re-registering every asset. Any icon set of monochrome glyphs has this
need, and a dark and a light theme need it twice (host proposal P2).

## What Changes

- **A tint is part of an asset's identity in the library's cache.** The drawer takes an optional
  tint colour with the asset reference: `drawAsset(ref, rect, tint?)`. The image is cached by
  the pair (reference, tint) and the zoom bucket. The resolver is still called once per
  reference; tinted variants are made from the same resolved and screened SVG text.
- **What a tint does.** In an SVG, `currentColor` takes the tint colour. Without a tint, the
  image is drawn as it is. A raster image ignores the tint (documented).
- **Where the colour comes from.** The built-in image-symbol painter passes a new optional theme
  token on the node style (`iconTint`), also settable per node type or per node through the
  theme's overrides, so a theme change swaps colours and nothing else. Custom painters pass any colour they like.
- **Safe colours.** A tint is a plain CSS colour (`#rgb`, `#rrggbb`, `#rrggbbaa`, or a simple
  `rgb()`, `rgba()`, `hsl()` or `hsla()` form). Anything else is ignored, so a tint can never
  inject markup.
- **Housekeeping.** `invalidate(ref)` drops every tint of the reference; the bitmap cache
  evicts unused tints by the same budget as other bitmaps.

Requirements implemented: a new requirement in `canvas-view` (tinted monochrome icons), next
to the asset service requirement.

## Impact

- `view`: `AssetDrawer.drawAsset` gains an optional argument, the node style tokens gain an
  optional field. No new public names expected (to be checked against the surface ceilings).
- Docs: the asset guide section and the theme token table.
- Existing hosts: no change; without a tint nothing is different.
