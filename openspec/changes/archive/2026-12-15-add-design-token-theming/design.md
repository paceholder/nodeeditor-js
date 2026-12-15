# Design

## Context

See the proposal for why. A theme is a flat set of tokens (`ThemeTokens`) with three override
tables, merged with `mergeTheme`. The canvas cannot use CSS directly: it needs resolved colour
strings, and it must be told to repaint when the look changes.

Prior art, from documentation and sources that were read (agent reports on it are unreviewed):

- **React Flow** 13 moved light/dark detection out of JavaScript into CSS (`color-scheme` and
  `light-dark()`) after the JavaScript detection of version 12 caused hydration mismatches.
- **Obsidian** makes CSS variables the theme API: a theme is a CSS file, light and dark are scoped
  by class, shades are `var()` chains written in CSS.
- **VS Code** names every colour once and documents them; a theme is a data file.
- **Mermaid** derives colours from a few inputs in JavaScript, which works only for formats it can
  parse. **tldraw** keeps a theme object and a CSS variable that can drift apart.

## Goals / Non-Goals

**Goals:**
- An app themes the editor with its own design tokens or a CSS file, and installs a theme in one
  step, in CSS or in code.
- One source of truth per layer, with the order stated.
- A view follows the page's light/dark and class changes without a call from the app.

**Non-Goals:**
- No light/dark option, theme registry or theme files of our own: the page decides the kind.
- No colour arithmetic and no links between tokens in the library.
- No per-type or per-entity values in CSS; they stay in code until documents can carry a style key.
- No high-contrast handling of its own: system colours work when the app's CSS uses them, because
  colours are read after the browser resolved them.

## Decisions

1. **Names by rule.** The prefix `--nodeeditor-`, which matches the package and is unlikely to clash with another tool's names, and the token key in kebab-case. A registry of (key, CSS name,
   kind, range) is the one place that knows them; the guide's table and a test are checked against
   it, and every scalar token is either in it or on a code-only list, so a new token forces a
   decision. Colour keys end in `Color` except fill, stroke and tint. Alternative: dotted names like
   VS Code. Rejected: the set is about thirty flat tokens.
2. **Reading, cheaply.** First the raw text of every property, the computed `color-scheme` and the
   state of the media that decide the colour scheme are compared with the last read; only when
   something differs does the probe run. Colours go through one hidden probe element that lives as
   long as the reader: `color: var(--x)` gives the browser-resolved colour. A colour is valid when it
   does not depend on the colour the probe inherits: it is resolved under two different inherited
   colours and the answers must agree, which drops an undefined or invalid property and
   `currentColor` without a sentinel colour that a theme could hit. The resolved string is converted
   to sRGB by plain arithmetic (`colour.ts`: `rgb()`, `hsl()`, `lab()`, `lch()`, `oklab()`,
   `oklch()` and `color()` in `srgb`, `srgb-linear`, `display-p3` and the `xyz` spaces; out-of-gamut
   colours are clipped) into `#rrggbb` or `rgba()`. Nothing is read back from a canvas: privacy
   features of some browsers add noise to that, and a translucent colour would not survive it
   exactly. sRGB is the one form that the canvas and the asset service accept everywhere (an
   icon's tint is written into SVG markup). Numbers, the dash pattern and the port shape are
   parsed from the text and checked against the token's range; a font is checked by assigning it
   to the probe's `font`.
3. **Layers.** `composeTheme(css, code)`: default, then CSS, then code. The code layer is an
   accumulated patch (`mergePatches`) whose first patch is the mount's `theme` option; a scalar set
   to `undefined` removes its code value, like the override tables do. `setTheme(patch, { replace:
   true })` drops all earlier code patches and keeps the CSS layer. React sends the whole prop with
   `replace` each time.
4. **Independent tokens.** Each token has its own built-in default. Ties between tokens are written
   in CSS with `var()`; the guide shows the few useful ones (a port's fill from the text colour).
   Alternative: a fallback table in the library, as VS Code has. Rejected: hidden links change what
   an app that sets one token in code gets, and CSS can say the same openly.
5. **No `colorScheme` option.** The page decides, as in React Flow 13; the view only notices:
   `matchMedia` for colour scheme, contrast and forced colours, one `MutationObserver` on the
   ancestors of the view's element for `class`, `style` and the attributes `data-theme`,
   `data-color-mode`, `data-bs-theme`, `data-mantine-color-scheme` and `data-mode`, and
   `refreshTheme()` for the rest (a stylesheet swap, late CSS, a reparented container). The chain is
   collected again on every read and crosses from a shadow root to its host. The view's own element
   is left out: the view writes its cursor to it. All signals in one turn make one read, so the
   repaint is in the same frame as the change. The first read happens in the mount, before the first
   frame, when the element is attached, and again when the container first has a size.
6. **A `"theme"` event** is raised when the effective theme changed, so an app that keeps per-type
   colours in code can follow a light/dark switch.
7. **Fonts.** `--nodeeditor-font` is the canvas font shorthand (size in world units, then the family). A font
   that only the canvas uses is never fetched by the browser, so the view calls
   `document.fonts.load` and repaints when it resolves. Text measure caches are keyed by the font
   string, which does not change when the font arrives, so they include a per-document font epoch
   that grows on each `loadingdone`. This is an interim: the end state is one text measurer per view
   passed to painters (backlog).
8. **Icon tints do not blink.** A tint is part of an icon's cache key, so a new tint is prepared
   asynchronously. While it is pending, the asset service draws the variant of the same reference
   that was drawn last, without preparing anything new for it, and releases it at the end of a frame
   once the budget needs the room (stale-while-revalidate). A failed tint is not covered.
9. **No mapping option.** An app points the editor's tokens at its own variables in CSS; the
   browser keeps them in step. `cssTheme` is a plain switch read at mount.
10. **Example themes are CSS first.** They live in the guide and the gallery, as CSS and as an object;
    a browser test checks that the two forms paint the same pixels. The library exports no theme.
11. **Surface.** One option (`cssTheme`), one method (`refreshTheme`), one event (`"theme"`) and no
    new exported name.

## Risks / Trade-offs

- Only Chrome is tested. The probe relies on the computed `color` of a custom property reference;
  Firefox and Safari are unverified, and the docs say so until a browser job in CI checks them.
- A stylesheet swap without `refreshTheme()` is not noticed.
- Per-type styling stays in code; CSS per node type waits for style keys in documents.
- Renaming seven keys breaks code that sets them (pre-1.0, no aliases).
- The tint stand-in is per reference, not per place where an icon is drawn: with several tints of
  one icon in use, a pending tint may briefly show another tint of the same icon.
