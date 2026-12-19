# Guide: theming

Audience: application developers who want the editor to look like their application. You do not
need to be a CSS expert.

This page answers how to give the editor your colours, your font and your light and dark modes.
It covers what a [theme](../glossary.md#theme) is, three ways to install one, how light and dark
work, every setting you can change, and what to do when a change does not show. It assumes you
have [a view](view.md) on the screen.

## 1. What a theme is

A theme is a list of named values: the colour of a node, the width of a connection, the font, and
so on. Each value is a [design token](../glossary.md#design-token). Every view has its own theme,
so two views of one model can look different.

You can set a token in two places, and they combine in layers. A later layer replaces the tokens
it sets:

| Layer | Where it comes from | Wins over |
| ----- | ------------------- | --------- |
| 1. Built-in default | The library: a dark look. | nothing |
| 2. The page's CSS | Custom properties (see below) that the page or your stylesheet sets. | the default |
| 3. Your code | The `theme` option of `mountView` and `view.setTheme(...)`. | the default and the CSS |

If you set nothing, you get the built-in dark look. There is no built-in light theme: you write
one in CSS or code, and [section 3](#3-light-and-dark) shows how.

A few words you will see:

- **Custom property** (also called a CSS variable): a name that starts with two dashes, such as
  `--nodeeditor-node-fill`. A stylesheet gives it a value, and every element below inherits it.
- **Token key**: the same setting as it is named in code, here `nodeFill`.
- **Resolved colour**: the plain colour that the browser works out for a value like
  `light-dark(white, black)` or `color-mix(...)`.

Every token has a custom property named `--nodeeditor-` followed by its key in lower case with
dashes: `nodeFill` is `--nodeeditor-node-fill`, `connectionWidth` is
`--nodeeditor-connection-width`. The view reads them from its own element and from the elements
above it, so you can put them on the container you mount the view into, or on any ancestor.

## 2. Three ways to install a theme

### With a CSS class (no code)

Use this when the look is a stylesheet. Write the properties in a class, then put the class on the
container:

```css
.blueprint {
  --nodeeditor-background-color: #173a63;
  --nodeeditor-node-fill: #1b406c;
  --nodeeditor-node-stroke: #d6e6fa;
  --nodeeditor-text-color: #f2f7ff;
  --nodeeditor-connection-color: #f2f7ff;
  --nodeeditor-selection-color: #ffd75e;
  --nodeeditor-icon-tint: #ffd75e;
}
```

```ts
container.classList.add("blueprint"); // the view takes it, and follows a later change
```

Nothing in the library has to be called. Remove the class and the view goes back to the default.

### From your own design system

Use this when your application already has colour variables, for example `--background`, `--card`
and `--primary`. Point the editor's tokens at them once. The browser keeps them in step, so when
your page changes `--card` the editor follows:

```css
/* names as shadcn/ui uses them */
.editor {
  --nodeeditor-background-color: var(--background);
  --nodeeditor-node-fill: var(--card);
  --nodeeditor-node-stroke: var(--border);
  --nodeeditor-text-color: var(--foreground);
  --nodeeditor-connection-color: var(--primary);
  --nodeeditor-selection-color: var(--primary);
  --nodeeditor-error-color: var(--destructive);
}

/* names as Bootstrap 5.3 uses them */
.editor {
  --nodeeditor-background-color: var(--bs-body-bg);
  --nodeeditor-node-fill: var(--bs-tertiary-bg);
  --nodeeditor-node-stroke: var(--bs-border-color);
  --nodeeditor-text-color: var(--bs-body-color);
  --nodeeditor-connection-color: var(--bs-primary);
  --nodeeditor-selection-color: var(--bs-warning);
}
```

These blocks are starting points: use the names your own design system has. Without a stylesheet,
set the same from code: `container.style.setProperty("--nodeeditor-node-fill", "var(--card)")`.

### In code

Use this when the look comes from data, for example a theme the user picks in a menu:

```ts
const blueprint = {
  backgroundColor: "#173a63",
  nodeFill: "#1b406c",
  nodeStroke: "#d6e6fa",
  textColor: "#f2f7ff",
  connectionColor: "#f2f7ff",
  selectionColor: "#ffd75e",
  iconTint: "#ffd75e",
};

const view = mountView(container, { model, theme: blueprint }); // at mount
view.setTheme(blueprint);                                        // or later
view.setTheme({ connectionWidth: 3 });                           // change one token
```

The CSS class and the object above are the same theme, and they paint the same pixels.

## 3. Light and dark

The library has no light/dark setting. Your page decides which one it is in, and the view
follows. There are two usual ways to write it.

**One block that holds both values**, with the CSS function `light-dark(light-value, dark-value)`.
It needs `color-scheme: light dark` on the element, which tells the browser to use the user's
system setting:

```css
.editor {
  color-scheme: light dark;
  --nodeeditor-background-color: light-dark(#f7f7f8, #1e2024);
  --nodeeditor-node-fill: light-dark(#ffffff, #2f3540);
  --nodeeditor-text-color: light-dark(#1f1f24, #e6e9ef);
}
```

**A class or attribute that your page already switches**, such as `data-theme="dark"` on the
document:

```css
[data-theme="dark"] .editor { --nodeeditor-background-color: #1e2024; }
[data-theme="light"] .editor { --nodeeditor-background-color: #f7f7f8; }
```

The view reads the properties again, and repaints only if a token changed, when:

- the system's colour scheme, contrast preference or forced-colours setting changes;
- a `class`, the inline `style`, or one of the attributes `data-theme`, `data-color-mode`,
  `data-bs-theme`, `data-mantine-color-scheme` or `data-mode` changes on any ancestor of the
  view's element (a view inside a shadow root follows its host);
- the container first gets a size, which matters for an element that was detached when you
  mounted the view.

Several changes in one turn cause one read. After a read that changed the theme, the view raises a
`"theme"` event (`view.on("theme", (theme) => ...)`), so code that keeps colours of its own can
follow too.

To force one scheme on one editor, put `color-scheme: light` or `color-scheme: dark` on its
container, for example through a class. The React demo does this.

### A Light, Dark and Auto switch

With `light-dark()` colours, a switch only has to set `color-scheme`; every colour, the page's
and the canvas's, follows from it. The demo gallery works this way:

```css
:root { color-scheme: light dark; } /* Auto until the visitor picks */
.editor { --nodeeditor-background-color: light-dark(#f7f7f8, #1e2024); }
```

```ts
function setScheme(scheme: "light" | "dark" | "auto"): void {
  // Auto: "light dark", so the system decides.
  document.documentElement.style.colorScheme =
    scheme === "auto" ? "light dark" : scheme;
}
```

The view watches the inline `style` of its ancestors, so it reads the colours again at once.
If your switch sets `color-scheme` through some other attribute (`data-scheme="dark"` with a CSS
rule), use one the view watches (listed above), or call `view.refreshTheme()` after the switch.
Keep the choice in `localStorage` if it should survive a reload.

### Keep `light-dark()` in your build

A bundler that targets older browsers rewrites `light-dark()` into a fallback that follows only
the system setting (`prefers-color-scheme`) and ignores `color-scheme`. In development the CSS
is not rewritten, so the switch works there and does nothing in the built site; only Auto still
changes the colours. Set the CSS target to browsers that support `light-dark()` (Chrome and
Edge 123, Firefox 120, Safari 17.5). With Vite:

```ts
export default defineConfig({
  build: { cssTarget: ["chrome123", "edge123", "firefox120", "safari17.5"] },
});
```

With Lightning CSS, esbuild or PostCSS, set the same browsers as their targets (or in your
`browserslist`). To check, search the built CSS: `light-dark(` must still be there.

## 4. What you can set

### Colours

A colour can be written in any way CSS allows: `#1e2024`, `rgb(30 32 36)`, `hsl(...)`,
`oklch(...)`, `light-dark(...)`, `color-mix(...)`, or `var(--your-colour)`. The browser works out
the colour, and the view converts it to the plain sRGB colour that the canvas uses. It understands
`rgb`, `hsl`, `lab`, `lch`, `oklab`, `oklch` and `color()` in `srgb`, `srgb-linear`,
`display-p3` and the `xyz` spaces; a colour outside the sRGB range is clipped to the nearest one.

A property is ignored, and the token keeps the value from the layer below, when it is not
defined, is not a colour, or depends on `currentColor`.

### Numbers and units

Numbers take a plain number or a length in pixels (`2` or `2px`). Other units such as `em` are
not understood and are ignored, as are values outside the allowed range (see the reference). A
width or radius follows the zoom while `scaleWithZoom` is on (the default), down to half its size
below zoom 0.5, and is in CSS pixels at every zoom when it is off.

### The connection dash and the port shape

`--nodeeditor-connection-dash: 6 3` draws connections as dashes of 6 units with gaps of 3, in world
units, so the pattern zooms with the graph; `none` draws a solid line.
`--nodeeditor-port-shape` is `circle` or `square`.

### The grid pattern

`--nodeeditor-grid-pattern` picks how the background grid is drawn:

| Value | What you see |
| ----- | ------------ |
| `lines` (default) | Thin lines, with every n-th line stronger. |
| `dots` | A small square dot at each grid point, a larger one where two strong lines would cross. |
| `crosses` | The same small dots, with a small cross where two strong lines would cross. |
| `none` | Only the background colour. |

The grid has levels. `--nodeeditor-grid-spacing` is the gap at zoom 1, and
`--nodeeditor-grid-major-every` (n) says which lines or points are strong and is also the step from
one level to the next. The view draws the finest level whose lines or points are at least 8 CSS
pixels apart. When you zoom out, every n-th line or point stays and the rest fade away; when you
zoom in, a finer level fades in between them. So the grid looks about as dense at every zoom.

Dots and crosses have their own colour, `--nodeeditor-grid-mark-color`, for every size. A mark
covers much less of the screen than a line, so it needs more contrast than the line colours. The
default is made for the dark background, so a light theme should set it:

```css
.editor {
  --nodeeditor-grid-pattern: crosses;
  --nodeeditor-background-color: #f7f7f8;
  --nodeeditor-grid-mark-color: #b8b8c0;
}
```

The same in code: `view.setTheme({ gridPattern: "crosses", gridMarkColor: "#b8b8c0" })`.

### The font

`--nodeeditor-font` is a font shorthand with the size first: `13px system-ui, sans-serif`. The size
is in world units, so text scales with the zoom. You can use your own variable:
`--nodeeditor-font: 13px var(--app-font)`.

A web font that only the editor uses is never loaded by the browser on its own. The view asks for
the theme's font, repaints when it is ready, and measures text again, so you do not need a trick
such as a hidden text element.

### Icons

A monochrome SVG icon, one that draws with `currentColor`, takes `--nodeeditor-icon-tint`, or the
text colour when no tint is set. When the tint changes, the icon stays on screen in its old tint
until the new one is ready, so it does not blink. PNG and JPEG pictures keep their own colours.

### Tying tokens together

A theme sets a few core values, and the finer ones follow from them unless it sets those too:

| Token | Unset, it is |
| ----- | ------------ |
| `nodeHeaderFill` | the text colour laid over the node fill at 5% |
| `nodeHoverStroke` | the text colour laid over the node border at 45% |
| `nodeDividerColor` | the node border at 50% |
| `secondaryTextColor` | the text colour at 72% |
| `secondaryFont` | the font at 90% of its size, a whole pixel (12 px for 13) |
| `portFill`, `groupStroke` | the node border |
| `groupTitleColor` | the text colour at 80% |
| `iconTint`, `calloutTextColor` | the text colour |
| `calloutFill` | the text colour laid over the background at 20% |
| `alignmentGuideColor`, `groupJoinColor` | the selection colour, the one accent |

So a theme that sets only the background, node, text and selection colours is complete. The
derived values follow the overrides too: a node type that sets its own `nodeFill` gets a header
tinted from that fill. A painter of your own reads them finished from its `style` (or
`frame.theme`) and mixes nothing; `resolveNodeStyle`, `resolvePortStyle`, `resolveConnectionStyle` and `resolveTheme` in
`@paceholder/nodeeditor-js/view/advanced` give them outside painting.

The grid colours are not derived. Tie them to the others with `color-mix()` if you like:

```css
.editor {
  --nodeeditor-grid-minor-color: color-mix(in srgb, var(--nodeeditor-background-color), var(--nodeeditor-text-color) 6%);
  --nodeeditor-grid-major-color: color-mix(in srgb, var(--nodeeditor-background-color), var(--nodeeditor-text-color) 12%);
  --nodeeditor-grid-mark-color: color-mix(in srgb, var(--nodeeditor-background-color), var(--nodeeditor-text-color) 22%);
}
```

### What stays in code

The override tables (by node type, port type, connection kind and by ID) and the named group
styles (`groupStyles`) and the settings that tune behaviour (`scaleWithZoom` and the `lod*` zoom
thresholds) are set in code only. A custom property cannot say "for pump nodes". See
[themes and overrides](view.md#4-themes-and-overrides).

## 5. The layers in detail

- **The `theme` option and `setTheme`.** The option is the first code patch; every `setTheme` adds
  one. They combine: a later value for a token replaces an earlier one, and the override tables
  merge by key.
- **`setTheme(patch, { replace: true })`** drops all earlier code patches, the option's too, and
  starts again from the default plus the page's CSS. It replaces what your code said, not what the
  page says. The React component sends its whole `theme` prop this way each time.
- **`undefined` takes a value away.** `setTheme({ selectionColor: undefined })` removes your value for
  that token, so the page's value, or the default, applies again.
- **`cssTheme: false`** at mount turns the page's custom properties off: the view then uses only
  the default and your code. It is read at mount, like the other initial options.
- **No custom property defined** means the view paints exactly as the built-in default.

## 6. Token reference

"derived" in the Default column means the token follows from the core ones when unset; the table
in [tying tokens together](#tying-tokens-together) says how.

| CSS property | Token | Kind | Default | What it paints, and limits |
| ------------ | ----- | ---- | ------- | -------------------------- |
| `--nodeeditor-background-color` | `backgroundColor` | color | `#1c1f25` | The canvas behind everything. |
| `--nodeeditor-grid-pattern` | `gridPattern` | grid pattern | `lines` | `lines`, `dots`, `crosses` or `none`. |
| `--nodeeditor-grid-minor-color` | `gridMinorColor` | color | `#23272e` | The thin grid lines. |
| `--nodeeditor-grid-major-color` | `gridMajorColor` | color | `#2e333c` | The stronger grid lines. |
| `--nodeeditor-grid-mark-color` | `gridMarkColor` | color | `#454c59` | Grid dots and crosses. |
| `--nodeeditor-grid-spacing` | `gridSpacing` | number | `20` | World units between lines or points of the base level; the other levels are this times n, n², … or divided by n, n², … Above 0. |
| `--nodeeditor-grid-major-every` | `gridMajorEvery` | number | `5` | Every n-th line is a major one, and the step from one grid level to the next; a whole number, 1 or more. |
| `--nodeeditor-node-fill` | `nodeFill` | color | `#2b3039` | The body of a node. |
| `--nodeeditor-node-stroke` | `nodeStroke` | color | `#67707f` | The outline of a node. |
| `--nodeeditor-node-hover-stroke` | `nodeHoverStroke` | color | derived | The outline of the node under the pointer. |
| `--nodeeditor-node-shadow-color` | `nodeShadowColor` | color | `rgba(0, 0, 0, 0.5)` | The soft shadow under a node; `transparent` for none. |
| `--nodeeditor-node-header-fill` | `nodeHeaderFill` | color | derived | The header of a card. |
| `--nodeeditor-node-divider-color` | `nodeDividerColor` | color | derived | The 1 px line under a card's header. |
| `--nodeeditor-node-line-width` | `nodeLineWidth` | number | `1.5` | Outline width; 0 or more; follows the zoom (see `scaleWithZoom`). |
| `--nodeeditor-node-radius` | `nodeRadius` | number | `6` | Corner radius of a node; 0 or more, world units. |
| `--nodeeditor-text-color` | `textColor` | color | `#e6e9ef` | Titles and labels. |
| `--nodeeditor-secondary-text-color` | `secondaryTextColor` | color | derived | Quieter text: port labels and a card's secondary label. |
| `--nodeeditor-icon-tint` | `iconTint` | color | derived | Monochrome SVG icons. |
| `--nodeeditor-font` | `font` | font | `13px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` | A canvas font shorthand; size in world units. Titles use it semibold; the callout and presence labels use its family. |
| `--nodeeditor-secondary-font` | `secondaryFont` | font | derived | Smaller text: port labels and a card's secondary label. |
| `--nodeeditor-port-fill` | `portFill` | color | derived | The port's colour: a connected port is a solid disc of it, a free port a ring of it around the node fill. |
| `--nodeeditor-port-shape` | `portShape` | port shape | `circle` | `circle` or `square`. |
| `--nodeeditor-port-radius` | `portRadius` | number | `4` | 0 or more; follows the zoom like the line width. |
| `--nodeeditor-connection-color` | `connectionColor` | color | `#7a8396` | Plain connections: a neutral grey, so port-type colours and the selection stand out. |
| `--nodeeditor-connection-width` | `connectionWidth` | number | `2` | 0 or more; follows the zoom like the line width. |
| `--nodeeditor-connection-dash` | `connectionDash` | dash pattern | solid | Numbers in world units, for example `6 3`; `none` is solid. |
| `--nodeeditor-selection-color` | `selectionColor` | color | `#4ea1f3` | The editor's one accent: a selected node's border, a selected wire, the marquee and focus. |
| `--nodeeditor-selection-width` | `selectionWidth` | number | `2` | 0 or more; follows the zoom like the line width. |
| `--nodeeditor-alignment-guide-color` | `alignmentGuideColor` | color | derived | The guide lines between ports that a dragged node levels with other nodes' ports (alignment mode). |
| `--nodeeditor-minimap-fill` | `minimapFill` | color | the background colour | The background of the minimap's box. |
| `--nodeeditor-minimap-stroke` | `minimapStroke` | color | the node outline colour | The border of the minimap's box. |
| `--nodeeditor-minimap-frame-fill` | `minimapFrameFill` | color | the selection colour, faint | The fill of the minimap's frame, the area the main view shows. |
| `--nodeeditor-minimap-frame-stroke` | `minimapFrameStroke` | color | the selection colour | The border of the minimap's frame. |
| `--nodeeditor-callout-fill` | `calloutFill` | color | derived | The callout that answers at a port, with no border. |
| `--nodeeditor-callout-text-color` | `calloutTextColor` | color | derived | The text of that callout. |
| `--nodeeditor-error-color` | `errorColor` | color | `#ef5350` | Error states and the error status border. |
| `--nodeeditor-warning-color` | `warningColor` | color | `#f2b84b` | Warning states, the warning status border and the padlock. |
| `--nodeeditor-group-fill` | `groupFill` | color | `rgba(138, 148, 166, 0.08)` | The inside of a group frame. |
| `--nodeeditor-group-stroke` | `groupStroke` | color | derived | The outline of a group frame. |
| `--nodeeditor-group-title-color` | `groupTitleColor` | color | derived | A group's title. |
| `--nodeeditor-group-radius` | `groupRadius` | number | `10` | Corner radius of a group frame; 0 or more. |
| `--nodeeditor-group-join-color` | `groupJoinColor` | color | derived | The outline of a group that a dragged node is about to join. |

## 7. When a change does not show

| What you see | Likely reason | What to do |
| ------------ | ------------- | ---------- |
| A property has no effect. | The value is not a colour, is a number out of range, or uses an unsupported unit. | Check it in the browser's developer tools: a valid value shows resolved. Use a plain number or `px`. |
| A property has no effect on one editor. | It is set on an element that is not above the view's element. | Put it on the container you mount into, or on an ancestor. |
| It works but ignores your dark mode. | The page's `color-scheme` is not `light dark`, or your switch is not a class or attribute that the view watches. | Add `color-scheme: light dark`, or call `view.refreshTheme()` after your switch. |
| Light and Dark work in development but not in the built site; only Auto does. | The build rewrote `light-dark()` into a fallback that follows only the system setting. | Set the CSS target to browsers that support `light-dark()`, see [keep `light-dark()` in your build](#keep-light-dark-in-your-build). |
| You swapped a stylesheet and nothing changed. | A stylesheet swap cannot be noticed. | Call `view.refreshTheme()`, or in React change the `themeKey` prop of `NodeEditor`. |
| The code value wins over your CSS. | Code is the top layer. | Remove the value from code, or set it to `undefined`. |
| A custom font looks wrong for a moment. | The font was still loading. | Nothing: the view repaints when it is ready. |
| You see no change after `setTheme({})`. | An empty patch changes nothing. | Pass the tokens you want, or `{ replace: true }` to start again. |

## 8. How it works, and which browsers

The view reads the custom properties with one hidden element inside its own element. It resolves
each colour on that element under two different inherited colours and keeps it only when both
answers agree, which drops a missing or invalid property and `currentColor`. The result is
converted to sRGB by arithmetic. Reading is cheap: the raw property texts and the colour-scheme
state are compared with the last read first, and nothing else happens when they are equal.

The CSS layer itself needs nothing newer than custom properties; `light-dark()` in your own CSS
needs Chrome and Edge 123, Firefox 120 or Safari 17.5. The browser tests, the CSS layer's
included, run in Chrome and in Firefox on every change. Safari
is not tested yet, so treat the CSS layer there as unverified. The design of the layers is in
[the architecture page](../concepts/architecture.md#2-design-principles).

## 9. Upgrading

### From 0.8 to 0.9

The override tables are split by the kind of key, so a port type and a connection kind of the
same name no longer share an entry:

| Before | Now |
| ------ | --- |
| `typeOverrides` keyed by a node type | `nodeTypeOverrides` |
| `typeOverrides` keyed by a port type | `portTypeOverrides` |
| `typeOverrides` keyed by a connection kind | `connectionKindOverrides` |
| `entityOverrides` keyed by a node, port or connection ID | `nodeOverrides`, `portOverrides`, `connectionOverrides` |
| `resolveStyle(theme, { type, id })` | `resolveNodeStyle(theme, node)`, `resolvePortStyle(theme, port, node)`, `resolveConnectionStyle(theme, connection)` |
| `iconTintOf(style)` | `style.iconTint` |

A port now takes its node's style before its own, so ports on a node type that sets its own
`nodeStroke` are drawn in that colour; set `portFill` in `portTypeOverrides` to keep the old
look. The default colours changed, and finer values (header, divider, hover border, secondary
text, callout, group border and title) are derived from the core ones unless you set them; a
theme that set only a few colours may look different. Wires, borders and ports now follow the
zoom; `scaleWithZoom: false` keeps them a fixed number of screen pixels.

### From 0.5 to 0.6

Seven theme keys got a `Color` suffix, so that the CSS names are even. Code that sets them in
`theme` or `setTheme`, or reads them from `view.theme()`, must use the new names:

| Before | Now |
| ------ | --- |
| `background` | `backgroundColor` |
| `gridMinor` | `gridMinorColor` |
| `gridMajor` | `gridMajorColor` |
| `selection` | `selectionColor` |
| `error` | `errorColor` |
| `warning` | `warningColor` |
| `groupJoin` | `groupJoinColor` |

Two behaviours are sharper: `setTheme({}, { replace: true })` returns to the default plus the page's
custom properties, and a token set to `undefined` in a patch takes your value away instead of
setting the token to `undefined`.

Previous: [Dataflow](dataflow.md) | Next: [React](react.md)
