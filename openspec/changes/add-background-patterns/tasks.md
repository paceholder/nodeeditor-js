# Tasks

## 1. Theme tokens

- [x] 1.1 Add `GridPattern`, `gridPattern` (default `"lines"`) and `gridMarkColor` (default `#454c59`) to `ThemeTokens` and export the type from `view`; raise the `view` export ceiling in `scripts/public-surface.test.ts` with its reason; verify `npm run typecheck` and `npm test`
- [x] 1.2 Add the `gridPattern` CSS kind with `parseGridPattern`, and the `--nodeeditor-grid-pattern` and `--nodeeditor-grid-mark-color` entries; verify the parser test in `theme-layers.test.ts` and the CSS case in `src/view/css-theme.browser.test.ts` (a valid value is taken, an unknown pattern is ignored)

## 2. Levels and painters

- [x] 2.1 Move the level rule to `grid-level.ts` and make it go both ways (any whole power, at most 12 levels each way, no grid for an index too large to count exactly); verify `grid-level.test.ts` (gap within [8, 40) pixels from zoom 0.001 to 1000, finer levels when zoomed in, fade) and the lines at zoom 1000 and 0.001 in `grid.test.ts`
- [x] 2.2 Add `grid-marks.ts`: dots (squares of 1 and 2 CSS pixels) and crosses (minor dots, major crosses with arms of 4 CSS pixels) in device pixels, one path and one fill or stroke per level; verify `grid-marks.test.ts` (marks at the right points, whole device pixels and pixel centres at a ratio of 1.5, no minor marks at alpha 0)
- [x] 2.3 Make `paintGrid` choose the pattern with an exhaustive switch; verify `grid.test.ts` (the default draws lines, `none` only fills) and the pixel checks of `grid-patterns.browser.test.ts` in Chrome and Firefox
- [x] 2.4 Measure the ways to draw dots and the final patterns at the densest gap on a 3840 x 2160 canvas, and record the numbers and the choice in `design.md`

## 3. Demo and docs

- [x] 3.1 Give the demo themes and the gallery theme a mark colour, add a background setting to demo 7 and keep only its light, dark and blueprint themes; verify the gallery test in `npm run test:browser` and by looking at the demo
- [x] 3.2 Describe the patterns, the mark colour and the levels in `docs/guides/theming.md` and `docs/guides/view.md`; verify `scripts/theme-docs.test.ts`
- [x] 3.3 Add the Unreleased entries to `CHANGELOG.md` and move the idea from the backlog's ideas to its open changes; verify by reading

## 4. Checks

- [x] 4.1 Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:browser`, `npm run test:browser:firefox` and `openspec validate add-background-patterns --strict`; all pass
