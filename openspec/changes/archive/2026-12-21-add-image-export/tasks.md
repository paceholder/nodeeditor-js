# Tasks

## 1. Pure parts

- [x] 1.1 Look up the canvas size limits of the supported browsers and fix the area limit in `design.md` D6; add the image size and largest fitting scale as pure functions in `src/view/render/export/`. Verify: a headless test named for the rule that impossible exports are rejected covers the limit on a side, the limit on area, an empty area and the suggested scale.
- [x] 1.2 Add the view state of an export: everything for the content and the visible area, only the selection and the connections between selected nodes otherwise (D3). Verify: a headless test named for the PNG export rule.

## 2. Drawing

- [x] 2.1 Paint the area into an off-screen canvas at zoom 1 with the scale as pixel ratio, with both backgrounds (D2). Verify: a browser test named for the PNG export rule reads pixels back: titles and ports while zoomed out, a transparent background, no selection marks, and an unchanged viewport.
- [x] 2.2 Wait for pictures with a temporary asset service and a time limit (D4, D5). Verify: a browser test named for the rule that exports wait for pictures: a late picture is drawn, one that never arrives is listed, the view's own cached pictures stay, and the service is disposed, also when the view is disposed meanwhile.

## 3. The view

- [x] 3.1 Let the overlay host list the nodes that carry HTML content, and collect the three lists of `missing` (D7). Verify: a browser test named for the rule that exports report what is missing, with HTML on a node inside and outside the area, a failed picture and a painter that throws.
- [x] 3.2 Add `exportImage` to the view handle and export its four types; raise the ceiling in `scripts/public-surface.test.ts` with the reason. Verify: that test, a browser test for each rejection, and `npm run typecheck`.

## 4. Docs and gates

- [x] 4.1 Add an export section to `docs/guides/view.md` with a save-as-file and a copy-to-clipboard example, an export button in a gallery demo, and the changelog entry. Verify: the docs and gallery tests pass.
- [x] 4.2 Run lint, typecheck, `npm test`, both browser suites, the build and `openspec validate add-image-export --strict`. Verify: each exits with 0.
