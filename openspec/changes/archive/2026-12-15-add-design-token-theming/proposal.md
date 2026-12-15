# Proposal

## Why

The library has a dark default theme and no way for an app to bring its own design system. An app
that already has colour tokens, a light and a dark mode, or a brand theme must copy the values into
code and keep them in step by hand. Widely used tools (React Flow, VS Code, Obsidian, tldraw) take
their look from named design tokens that the app sets, and installing a theme is one step for the
app. The editor should work the same way, and the way to use it should be documented clearly for
people who are not web experts.

## What Changes

- **Design tokens as CSS custom properties.** Every scalar look token has one CSS custom property:
  the prefix `--nodeeditor-` and the token's key in kebab-case (`nodeFill` is `--nodeeditor-node-fill`). The view reads them
  from its own element or any ancestor, so two editors on one page can have different themes, and
  an app's own tokens flow in with `.editor { --nodeeditor-node-fill: var(--card) }`. Any CSS colour works
  (`var()`, `color-mix()`, `light-dark()`, modern colour spaces); the view converts it to sRGB.
- **Light and dark belong to the page.** There is no light/dark option: the page decides, with
  `light-dark()`, `color-scheme`, a class or a theme attribute, and the view follows.
- **Layers.** The theme a view paints with is the built-in default, then the CSS custom properties,
  then what the app sets in code (the `theme` option and `setTheme`), which wins. A scalar set to
  `undefined` in code takes the code value away. `cssTheme: false` turns the CSS layer off.
- **Following the page.** The view re-reads when the system colour scheme, contrast preference or
  forced colours change, when a class, the inline style or a theme attribute changes on an
  ancestor of its element, when the container first has a size, and on `view.refreshTheme()` for
  anything else, such as a stylesheet swap. A `"theme"` view event reports a change of the
  effective theme.
- **Independent tokens.** Each token has its own value and its own default. A theme that wants one
  colour to follow another says so in CSS with `var()`; shades are written with `color-mix()`. The
  library does no colour arithmetic and has no hidden links between tokens.
- **Fonts.** The font is a token. The view asks the browser to load it, repaints when it is ready,
  and measures text again.
- **Icons.** A monochrome SVG icon takes `--nodeeditor-icon-tint`. When the tint changes, the icon keeps
  its previous tint on screen until the new one is ready, so it does not blink.
- **Even names.** Seven colour keys get a `Color` suffix so that the CSS names are even:
  `backgroundColor`, `gridMinorColor`, `gridMajorColor`, `selectionColor`, `errorColor`,
  `warningColor`, `groupJoinColor`.
- **Documentation.** A dedicated Theming page, in plain words: what a theme is, three ways to
  install one, light and dark, the token reference (kept in step with the library by a test),
  fonts and icons, when to call `refreshTheme()`, troubleshooting, upgrade notes and glossary
  entries.
- **Gallery.** Every demo follows the system's light or dark setting through one shared block of
  CSS tokens. Demo 7 becomes the design-tokens demo: CSS themes, the page's own tokens and the
  same look as an object.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `canvas-view`: the theme gains the CSS layer, the page-following rules, the font token and the
  icon tint rule.

## Impact

- `src/view/render/theme`: the token registry, layer composition, reading the page, watching the
  page, the colour conversion and the theme controller.
- `src/view/render/assets`: the tint stand-in. `src/view/render/presets/text-measure.ts` and
  `primitives/font-epoch.ts`: text caches that know when a font loaded.
- `src/view/mount-view.ts`, `view-types.ts`, `src/react`: the `cssTheme` option, `refreshTheme`, the
  `"theme"` event.
- `demos`: shared CSS tokens, demo 7, the React demo's scheme switch.
- Docs: the Theming page, glossary, architecture page, view and React guides, changelog.
- Breaking for code that sets the seven renamed keys (pre-1.0, no aliases). With no custom
  property defined, a view paints exactly as before.
