# Tasks

## 1. Document bounds and the fit

- [x] 1.1 `contentBounds()` on the scene, from the scene index's existing lazily kept `extent()` united with the group frames (the index already holds that union, so no `bounds()` on the spatial index was needed). Verified by `src/core/space/scene/content-bounds.test.ts`: covers every node and group frame after inserts and moves, shrinks after the edge node is removed, undefined when empty, tree and brute force agree.
- [x] 1.2 The pure fit of the document and the main view's area into the box (replacing `mirrorViewport`): the viewport the minimap paints with, the scale, the frame rectangle in box pixels, and the mapping from a box point to a world point. Verified by `src/view/platform/minimap-fit.test.ts`: frame inside the box for every viewport, empty model, a tiny and a huge document, resize.

## 2. Picture and frame

- [x] 2.1 The minimap paints the fitted document at the overview level; the old same-area mapping and its test are removed. Verified by `src/view/minimap.browser.test.ts` (rewritten): whole document with the frame, follows model, resize and theme, hidden and shown again, placements and `none` as before.
- [x] 2.2 The frame element in the box, placed from the frame rectangle; nodes repainted only when the scene, size, theme or fitted area changes. Verified by the same test with a counting painter: a pan inside the document paints no node, idle paints nothing.
- [x] 2.3 The tokens `minimapFrameFill` and `minimapFrameStroke` in the registry, the token list and the theming reference. Verified by `scripts/theme-docs.test.ts` and a browser test that a given colour shows on the frame.

## 3. Input

- [x] 3.1 The box's pointer handler: drag the frame, press outside to centre smoothly and continue as a drag, fit frozen during a drag, cursor states, pointer capture and cancel, no wheel (the box stops every event the view's root listens to). Verified by `src/view/minimap-drag.browser.test.ts`: each scenario of the spec, including the move tool active, a locked view and reduced motion.
- [x] 3.2 Check that no event of the minimap reaches the main view's input router, selection or history. Verified by the move-tool test above and by an assertion that the history is unchanged after a drag.

## 4. Measure, React, docs

- [x] 4.1 Measure at 50,000 nodes: the first paint, a pan inside the document, a pan outside it, a drag; record the numbers in this file. Verified by the numbers written under this task (a throwaway probe, not kept).

  Numbers (Chrome, 50,000 two-port nodes, 200 px minimap, 800x500 view): first minimap paint 21 ms; a pan inside the document and a pan outside it both run at the display's frame cadence (about 17 ms per frame) with the last minimap paint at 14 to 15 ms, so the nodes are painted once per frame only while the fitted area changes (a pan outside the document) and not at all for a pan inside it (counted by the paint-count test). A drag is a pan with the fit held, so it repaints no node. The 70 ms of the first change is not reached at this size; the lower repaint rate stays on the backlog.
- [x] 4.2 The React `minimap` prop tests follow the new picture. Verified by `src/react/minimap.browser.test.ts`: placement and size through the prop without a remount, viewport and selection kept.
- [x] 4.3 Demo 12 and its gallery text show the whole-document minimap; regenerate its thumbnails. Verified by the gallery browser test and `npm run screenshots -- 12`.
- [x] 4.4 View guide (the picture, the frame, input and why it is hidden from assistive technology), react guide, theming reference, changelog with a breaking note. Verified by `scripts/docs-structure.test.ts`, `scripts/theme-docs.test.ts` and `npm run lint`.
- [x] 4.5 Archive this change: reword the minimap spec's Purpose (it describes the same-area picture and no input), and update `openspec/backlog.md` (keep the lower repaint rate). Verified by `openspec validate --specs`.
