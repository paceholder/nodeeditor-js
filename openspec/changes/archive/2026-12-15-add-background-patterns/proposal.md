# Proposal

## Why

The background of the view is always a grid of lines. Many editors prefer a quieter background: a
field of dots, or dots with small crosses at the coarse grid points. An app should be able to
switch the pattern with one theme value, in code or in CSS, and the pattern should stay readable
at every zoom, zoomed out as well as zoomed in.

## What Changes

- **A pattern token.** A new theme token `gridPattern` picks how the built-in background draws the
  grid: `lines` (the default, the current look), `dots`, `crosses` or `none` (the fill only). Its
  CSS custom property is `--nodeeditor-grid-pattern`; a value that is not one of the four is
  ignored.
- **Dots and crosses.** `dots` draws a small square at each grid point and a larger one at each
  major point, the point where two major lines would cross. `crosses` draws the same small squares
  at the minor points and a small cross at each major point.
- **A mark colour.** Dots and crosses take a new colour token, `gridMarkColor`
  (`--nodeeditor-grid-mark-color`). A mark covers far less of the screen than a line, so the faint
  line colours would leave marks almost invisible.
- **Levels in both directions, for every pattern.** The grid draws the finest level, the spacing
  times `gridMajorEvery` to any whole power, whose positions are at least 8 CSS pixels apart.
  Zooming out, every n-th position stays and becomes a position of the next level; zooming in, a
  finer level appears, also below the spacing, so the grid is never sparse. The minor positions of
  each level fade in as they open up. This changes the lines too: where zooming in made the
  spacing wider than 40 pixels on screen, finer lines now appear.
- **Sharp marks.** Marks are whole device pixels, centred on device pixel centres.
- **No visual change by default** at the zooms where the spacing is 8 to 40 pixels on screen.
- **Documentation and demo.** The theming and view guides describe the token and the levels; the
  themes demo gets a background setting.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `canvas-view`: adds the requirements "Background grid patterns", "Grid density at every zoom"
  and "Grid marks on device pixels". The existing requirement "Grid lines on device pixels" is
  unchanged, and "Design tokens as CSS custom properties" covers the new tokens as it stands
  (every scalar look token has a property; an invalid value is ignored).

## Out of scope

- Mark sizes as theme values (dot side, cross arm): fixed sizes in CSS pixels.
- More than one mark colour: minor and major marks share one colour and differ in size or shape.
- Other patterns (isometric grids, hatching, images) and a pattern per area of the canvas.

## Impact

- `src/view/render/theme`: the two tokens, their defaults, a CSS kind and parser for the pattern.
- `src/view/render/primitives`: the level rule in its own module, going both ways; the line
  painter; a new painter for dots and crosses; `paintGrid` picks by the token.
- Public API: two new theme keys with defaults (`gridPattern: "lines"`,
  `gridMarkColor: "#454c59"`) and the exported type `GridPattern`. Not breaking.
- Demo 7 (themes) and the gallery theme set a mark colour; demo 7 gets a background setting and
  keeps three CSS themes (light, dark, blueprint), dropping the other choices to stay simple.
- Docs: `docs/guides/theming.md`, `docs/guides/view.md`, `CHANGELOG.md`, `openspec/backlog.md`.
