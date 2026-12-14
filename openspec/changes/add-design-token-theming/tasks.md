# Tasks

## 1. Tokens and layers

- [x] 1.1 Token registry: CSS names by rule, kinds, ranges, the code-only list; a test that every scalar token is in one of them
- [x] 1.2 `mergePatches` and `composeTheme`; tests for the order, replace, the mount option as the first patch and an undefined scalar
- [x] 1.3 Parsers and range checks for numbers, dash patterns and port shapes, and the font check, with tests
- [x] 1.4 Rename the seven colour keys; fix every use and the CSS names

## 2. Reading the page

- [x] 2.1 `readCssTheme`: the cheap comparison first, colours through one persistent probe resolved under two inherited colours
- [x] 2.2 Colour conversion to sRGB by arithmetic, with reference-value tests
- [x] 2.3 The watcher: colour scheme, contrast and forced colours, the listed attributes on the ancestors (through shadow roots), one read per turn
- [x] 2.4 Browser tests: plain colours, `var()` chains, `light-dark()` under `color-scheme` and under the system scheme, `color-mix()`, undefined and invalid values, `currentColor`, numbers out of range, the font, the dash, two views, a detached container, class and attribute switches, one event for several changes, contrast media, a stylesheet swap with `refreshTheme`, a shadow root, an icon tinted from a `color-mix()` property

## 3. The view

- [x] 3.1 `cssTheme`, the layers in the mount through a theme controller, `view.refreshTheme()` and the `"theme"` event; the first read before the first frame
- [x] 3.2 Load the theme's font, and a font epoch for the text measure caches
- [x] 3.3 React: `cssTheme` read at mount; `refreshTheme` and the event reach the handle; test it
- [x] 3.4 Icon tints: stale-while-revalidate in the asset service, with tests

## 4. Docs and demos

- [x] 4.1 A test that the guide's token reference matches the registry
- [x] 4.2 The dedicated Theming page (see the proposal), in the reading order, with the CSS block that ties colours together, the browser notes and upgrade notes; glossary and architecture entries; the view guide points to it
- [x] 4.3 Demos: shared CSS tokens for every demo, demo 7 as the design-tokens demo, the React demo's scheme switch; a browser test that CSS and object forms paint the same pixels; thumbnails
- [x] 4.4 Changelog

## 5. Close

- [ ] 5.1 Update `openspec/backlog.md` and archive the change
