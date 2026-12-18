# Tasks

## 1. Document bounds and the fit

- [ ] 1.1 `bounds()` on the spatial index (tree: from the root; brute force: by a pass) and `contentBounds()` on the scene. Verified by the index and scene tests: covers every entry after inserts, moves, shrinks and removals, never smaller than the tight union, undefined when empty, both implementations agree within the margin.
- [ ] 1.2 The pure fit of the document and the main view's area into the box (replacing `mirrorViewport`): the viewport the minimap paints with, the scale, the frame rectangle in box pixels, and the mapping from a box point to a world point. Verified by `src/view/platform/minimap-fit.test.ts`: frame inside the box for every viewport, empty model, a tiny and a huge document, resize.

## 2. Picture and frame

- [ ] 2.1 The minimap paints the fitted document at the overview level; the old same-area mapping and its test are removed. Verified by `src/view/minimap.browser.test.ts` (rewritten): whole document with the frame, follows model, resize and theme, hidden and shown again, placements and `none` as before.
- [ ] 2.2 The frame element in the box, placed from the frame rectangle; nodes repainted only when the scene, size, theme or fitted area changes. Verified by the same test with a counting painter: a pan inside the document paints no node, idle paints nothing.
- [ ] 2.3 The tokens `minimapFrameFill` and `minimapFrameStroke` in the registry, the token list and the theming reference. Verified by `scripts/theme-docs.test.ts` and a browser test that a given colour shows on the frame.

## 3. Input

- [ ] 3.1 The box's pointer handler: drag the frame, press outside to centre smoothly and continue as a drag, fit frozen during a drag, cursor states, pointer capture and cancel, no wheel (the box stops every event the view's root listens to). Verified by `src/view/minimap-drag.browser.test.ts`: each scenario of the spec, including the move tool active, a locked view and reduced motion.
- [ ] 3.2 Check that no event of the minimap reaches the main view's input router, selection or history. Verified by the move-tool test above and by an assertion that the history is unchanged after a drag.

## 4. Measure, React, docs

- [ ] 4.1 Measure at 50,000 nodes: the first paint, a pan inside the document, a pan outside it, a drag; record the numbers in this file. Verified by the numbers written under this task (a throwaway probe, not kept).
- [ ] 4.2 The React `minimap` prop tests follow the new picture. Verified by `src/react/minimap.browser.test.ts`: placement and size through the prop without a remount, viewport and selection kept.
- [ ] 4.3 Demo 12 and its gallery text show the whole-document minimap; regenerate its thumbnails. Verified by the gallery browser test and `npm run screenshots -- 12`.
- [ ] 4.4 View guide (the picture, the frame, input and why it is hidden from assistive technology), react guide, theming reference, changelog with a breaking note. Verified by `scripts/docs-structure.test.ts`, `scripts/theme-docs.test.ts` and `npm run lint`.
- [ ] 4.5 Archive this change: reword the minimap spec's Purpose (it describes the same-area picture and no input), and update `openspec/backlog.md` (keep the lower repaint rate). Verified by `openspec validate --specs`.
