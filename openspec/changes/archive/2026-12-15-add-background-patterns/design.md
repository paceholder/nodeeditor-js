# Design

## Context

The background layer is painted by the background slot of the painter registries; its default is
`paintGrid` in `src/view/render/primitives/grid.ts`. Before this change that file held the level
rule (`gridLevel`: the base spacing times `gridMajorEvery` to a power of zero or more, so the
on-screen gap stays at least 8 CSS pixels, and a minor alpha that fades from 8 to 16 pixels), the
device-pixel snapping and the line drawing. The level only climbed, so at a high zoom the spacing
stayed and the grid got sparse. The grid tokens (`gridMinorColor`, `gridMajorColor`,
`gridSpacing`, `gridMajorEvery`) live in `ThemeTokens`, and `token-registry.ts` maps each scalar
token to its CSS custom property and a kind that says how to parse it.

## Goals / Non-Goals

**Goals:**

- One rule for the level and the fade, shared by every pattern, in both zoom directions.
- Each pattern drawn with few canvas calls: one path and one fill or stroke per level.
- No change to the lines where the spacing is 8 to 40 pixels on screen.

**Non-Goals:**

- Mark sizes or more mark colours as tokens (see the proposal's out of scope).
- Caching the background between frames.

## Decisions

### The pattern token

`gridPattern: GridPattern` with `type GridPattern = "lines" | "dots" | "crosses" | "none"`, default
`"lines"`, in `ThemeTokens`. The CSS kind is a new `gridPattern` kind with `parseGridPattern`, next
to `portShape` and `parsePortShape`. The painter switches on the value with an exhaustive `switch`.
A name next to the other grid tokens (`grid*`) keeps them together in code and in the CSS names.

Alternative: a separate background painter per pattern that the app registers in the background
slot. Rejected: it makes a look choice a code choice, and it cannot be set from CSS.

### The mark colour

Marks take one colour token, `gridMarkColor` (`--nodeeditor-grid-mark-color`). Minor and major
marks differ in size or shape, not colour. The line colours stay as they are.

Contrast (WCAG ratio against the background) of the line colours:

| Theme | Background | Minor line | Major line |
| ----- | ---------- | ---------- | ---------- |
| Default dark | `#1e2024` | `#272b32`, 1.15 | `#323843`, 1.38 |
| Gallery light | `#f7f7f8` | `#ececef`, 1.10 | `#dcdce1`, 1.28 |

A line is long, so 1.1 to 1.4 reads as a quiet grid. A mark of a few pixels in the same colours
is almost invisible (screenshots compared side by side, both themes). Making the line colours
stronger would change the lines. So marks get their own colour: `#454c59` in the default dark
theme (1.89) and `#b8b8c0` in the gallery's light theme (1.84), visible but quiet.

Alternatives: marks in the major line colour (1.28 to 1.38, too faint); a minor and a major mark
colour (one more token for a difference that size and shape already show); a strength that
lightens or darkens the line colours (the library does no colour arithmetic). The default is made
for the dark default; a light theme sets the token, as the theming guide says.

### Where each rule lives

- `grid-level.ts` (new): `gridLevel`, the device pixel centre rule (`devicePixelCentre`, and
  `onDevicePixel` in CSS pixels), and the index range of visible grid positions for one axis. Pure
  math, tested in Node.
- `grid.ts`: `paintGrid` fills the background, asks for the level and hands it to the pattern's
  painter; it also holds the line painter.
- `grid-marks.ts` (new): dots and crosses, with a table of the mark at minor and major points for
  each pattern. A grid point is major when both of its indexes are multiples of `majorEvery`, the
  point where two major lines cross.

`paintGrid` keeps its name and its export from `view/advanced`; the background slot does not change.

### Levels in both directions

The drawn level is `spacing * n^k` for any whole `k`, negative too: the finest level whose gap on
screen is at least 8 CSS pixels (`n` is `gridMajorEvery`, or 2 when that is 1). The rule first
steps down while the next finer level is still 8 pixels apart, then up until the level is. So the
gap always lies in [8, 8n) pixels, the positions of the next coarser level are exactly the major
positions, and the fade (minor alpha 0 at 8 pixels, 1 from 16) makes each new finer level fade in.
Where the spacing is already 8 to 8n pixels on screen nothing changes; only views zoomed in past
that see finer lines or marks than before. The rule is the same for every pattern.

Bounds: at most 12 levels each way. Past them, zooming out draws no grid and zooming in keeps the
finest level, sparser. The number of drawn positions per axis is at most the screen size over 8
pixels plus two at any zoom. Positions are `index * step * zoom + pan`, snapped to a device pixel
centre; with the view zoom limited to 0.001 to 1000 the index and the product stay well inside
exact float range (a test paints at zoom 1000 and 0.001, 12,000 units from the origin, and finds
the lines evenly spaced within one device pixel and on pixel centres). An index too large to count
exactly (a view panned around 10^15 units away) draws no grid instead of looping.

Alternative: keep the spacing as the finest level. Rejected: the grid gets sparse when zoomed in.

### Drawing dots and crosses

Marks are drawn in device pixels (the matrix is the identity), so every size and position is a
whole number of device pixels and nothing is antialiased. Each mark's centre is the device pixel
centre of its grid position, by the same rule as the lines, so marks look the same everywhere and
do not shimmer during a pan.

| Pattern | Minor point | Major point |
| ------- | ----------- | ----------- |
| `dots` | square, 1 CSS pixel | square, 2 CSS pixels |
| `crosses` | square, 1 CSS pixel (the same dot) | cross, arms of 4 CSS pixels |

- A square of `px` CSS pixels is `max(1, round(px * dpr))` device pixels. Its left and top edge is
  `round(centre - side / 2)`, so a square of an even side reaches one pixel further right and down.
  The squares of a level are `rect`s in one path with one `fill`.
- A cross is two segments one device pixel wide; each arm is the arm length in whole device
  pixels plus the half pixel to the pixel edge, so it covers whole pixels. The crosses of a level
  are one path with one `stroke`.

Only grid points within the visible world rectangle are drawn, from the position at or before its
start to the one at or after its end.

Measured on one machine, a view of 1920 x 1080 CSS pixels at a pixel ratio of 2 (a 3840 x 2160
canvas), time per background repaint including the background fill, final sizes:

| Pattern | Gap 9 px at zoom 0.45, Chrome / Firefox | Gap 9 px at zoom 2.25 (a finer level), Chrome / Firefox |
| ------- | ---- | ---- |
| Lines | 0.9 / 2.3 ms | 2.7 / 2.3 ms |
| Dots | 5.2 / 5.7 ms | 5.2 / 5.6 ms |
| Crosses (minor dots, major crosses) | 5.3 / 5.7 ms | 5.1 / 5.7 ms |

At a 9-pixel gap there are about 26,000 points. At normal gaps (16 pixels and more) every pattern
costs about 1 to 2.5 ms.

Ways to draw the dots, measured at the same 9-pixel gap with squares of 2 and 3 pixels (Chrome /
Firefox): `rect`s in one path 6.0 / 6.2 ms; one `fillRect` per dot 6.7 / 5.6 ms; a cached tile of
one major cell filled as a pattern over the canvas 4.6 / 3.8 ms, or 3.9 / 3.0 ms with the
background inside the tile; round dots with `arc` about 26 ms in Chrome. At a 16-pixel gap the
path took 2.2 / 2.3 ms and the tile 4.7 / 3.6 ms.

The path of `rect`s is chosen. A pattern fill over a 4K canvas costs 3 to 4 ms however few marks
there are, so the tile wins only at the densest level and loses at normal gaps. It also needs state
per view (a tile per level, rebuilt when the level, the pixel ratio, the colour or the minor alpha
change), and its period must be a whole number of device pixels, which the gap rarely is (at a
zoom of 0.47 the gap is 18.8 device pixels), so the path would still be needed as a fallback.
`fillRect` per dot costs about the same as the path. Round dots are four times slower and
antialiased.

## Risks / Trade-offs

- [Many marks at the densest level: with gaps just over 8 pixels, a 4K canvas has about 26,000
  points] → about 5 to 6 ms per background repaint for dots and crosses, against 1 to 3 ms for
  lines; the minor marks are nearly transparent at that density. At normal gaps all patterns cost
  about the same.
- [An app with a light theme that sets the line colours but not the mark colour gets the dark
  default for marks, which is strong on a light background] → the theming guide says that a light
  theme sets `--nodeeditor-grid-mark-color`, and its block of tied tokens derives it with
  `color-mix()`.
- [Finer levels change the lines of an app that zooms in past twice the spacing] → listed as a
  change in the changelog; the default zoom range keeps the old look.
