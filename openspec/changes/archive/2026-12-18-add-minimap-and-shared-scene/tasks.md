# Tasks

## 1. Share one geometry scene between views

- [x] 1.1 Spike: list every read of `raised` in the scene, picking and painting, and say which results are cached per entry; write the finding into this file. Verified by a short note under this task, no code.
  - Finding: `raised` is read only at query time (`queryRect` re-orders each answer, `pick` and `portCovered` ask per call); the scene's own doc says nothing is stored, and no cache holds a raised-dependent result. So the index and every entry can be shared, and `GeometryScene.withRaised` gives each view its own order over them.
- [x] 1.2 Give each view its own selection order over the scene (`withRaised`, a view of the scene) instead of one stored in it; a view without sharing behaves as before. Verified by the existing scene, picking and paint tests passing unchanged (`npm test`) and a test that two selections in two views order differently over one scene.
- [x] 1.3 Reference-counted scene in `model-binding`; `shareSceneWith` on `mountView`; mismatching registrations rejected. Verified by `src/view/shared-scene.browser.test.ts`: one build for two views, own selection, one view disposed first, last view releases subscriptions, mismatch rejected.
- [x] 1.4 Per-view render settings of one kind for views, shared-scene views and the minimap (D9). Verified by a browser test that two views on one scene keep different themes.
- [x] 1.5 Mount the second view of the themes demo on the first view's scene. Verified by the gallery browser test and by `renderStats` showing one scene build.

## 2. Minimap

- [x] 2.1 The viewport mapping (zoom and pan times the scale, shape of the main view) as a pure function. Verified by `src/view/platform/minimap-viewport.test.ts`: same area corner to corner, resize, extreme scales.
- [x] 2.2 The minimap canvas and frame layer painting the overview level from the view's scene with an empty view state; dragged nodes stay at rest until commit; no input. Verified by `src/view/minimap.browser.test.ts`: follows pan, zoom, resize and model changes, draws no titles or ports, input passes through, idle paints nothing.
- [x] 2.3 Placement, inset, width, `setPlacement`, `setVisible`; `none` stops painting. Verified in the same browser test: four corners, none, shown again shows the current area.
- [x] 2.4 Theme: border, shadow and background tokens with CSS custom properties; per-type fills show in the minimap. Verified by `scripts/theme-docs.test.ts` for the new tokens `minimapFill` and `minimapStroke`, and a browser test of a colour given to the minimap.
- [x] 2.5 Measure the minimap and the second view on the performance page at 50,000 nodes, with and without sharing; record the numbers in the performance spec if a budget is needed. Verified by the numbers written into this file.

  Measured once at 50,000 nodes and 50,000 connections (quick run, Chrome, with a throwaway probe that is not kept in the repository):

  | Extra piece | Mount | Heap added | Geometry computed | Pan paint, scene layer | Pan paint, minimap |
  | --- | --- | --- | --- | --- | --- |
  | none | - | - | - | 80 ms | - |
  | minimap | none | about 20 MB | none | 79 ms | 73 ms |
  | second view, own scene | 830 ms | about 165 MB | 100,000 entries | 79 ms | - |
  | second view, shared scene | 78 ms | about 16 MB | none | 76 ms | - |

  A shared second view mounts ten times faster and adds a tenth of the memory; the minimap builds no geometry. At this size the minimap's own paint of every node on each pan frame costs about as much as the scene layer does (both draw 50,000 batched rectangles), so a pan on a graph this large takes roughly twice as long with the minimap on. Left as is for now: typical graphs are far below this, and a lower repaint rate for the minimap on very large graphs is a follow-up if wanted.

## 3. Smooth view changes and the controls, written once

- [x] 3.1 The viewport animator on the frame scheduler; make the fit computation callable without applying it; `smooth` on zoom in, zoom out and fit: adds presses, stops at the limits, cancelled by any viewport change, skipped under reduced motion. Verified by `src/view/platform/viewport-animator.test.ts` and `src/view/interact/commands/smooth-view.test.ts` with the frame clock test seam (including fit ending on the fit viewport).
- [x] 3.2 The controls controller: buttons, labels, availability with reasons, lock state from the lock event, zoom step 1.4, corner. Verified by `src/view/view-controls.test.ts` against a view with the lock and zoom limits changing.
- [x] 3.3 The plain-DOM mount `mountViewControls` (inline icons, stable class names, no stylesheet, presses and wheel stay on the panel, keyboard and names). Verified by `src/view/view-controls.browser.test.ts`.
- [x] 3.4 The react `ViewControls` as a thin renderer of the controller; props, class names, icons and children unchanged; the behaviour code removed from it. Verified by `src/react/controls.browser.test.ts` (existing cases pass unchanged, plus "same behaviour as the plain panel" and a replaced icon) and a check that the component holds no command or lock logic.
- [x] 3.5 A demo shows the controls on the plain view and in React. Verified by the gallery browser test.

## 4. React and docs

- [x] 4.1 `minimap` prop on the mounting component. Verified by `src/react/minimap.browser.test.ts`: placement through the prop without remount, off, Strict Mode.
- [x] 4.2 Move the minimap demo to the built-in minimap and regenerate its thumbnails. Verified by the gallery browser test and `npm run screenshots -- 12`.
- [x] 4.3 View guide (shared scene, minimap, smooth zoom and fit, the controls), react guide (`minimap`, controls step), theming reference (new tokens), changelog. Verified by `scripts/docs-structure.test.ts`, `scripts/theme-docs.test.ts` and `npm run lint`.
- [x] 4.4 Archive this change and update `openspec/backlog.md` (drop the minimap idea or reword it to the whole-graph kind). Verified by `openspec validate --specs`.
