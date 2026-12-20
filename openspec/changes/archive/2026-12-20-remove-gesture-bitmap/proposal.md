# Proposal

## Why

The gesture bitmap is an opt-in mount option that, while the user pans or zooms a large view,
draws the last scene frame stretched instead of repainting it. It blurs the view during every
gesture, and the only cost it hid, a slow zoomed-out overview, is now fixed (10,000 nodes
fully in view: about 14 ms a frame without it). It is a second painting path to keep correct
for no remaining gain, and React never needed it: there it was only an option passed through.

## What Changes

- **BREAKING** The view's mount option `gestureBitmap` and its type `GestureBitmapOptions` are
  removed; a view always repaints the scene exactly.
- **BREAKING** The React editor loses the `gestureBitmap` prop (it only passed the option on).
- **BREAKING** Render statistics: `scenePaints` becomes the number of scene frames painted,
  in place of `{ exact, reused }`, since no frame is reused any more.
- The canvas-view requirement "Gesture bitmap reuse (SHOULD)" is removed.
- The performance requirement "Overview navigation target" no longer says the measure is taken
  "with gesture bitmap reuse off"; its scenario about exact frames now says only that every
  measured frame is a full repaint.
- Both performance pages (the gallery's and the benchmark page) lose the "Gesture bitmap"
  checkbox, the `?bitmap=1` address option and the "exact / reused" statistic; the gallery's
  "Try this" step about the bitmap goes.
- The view and React guides, the architecture page and the benchmark notes drop the option.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `canvas-view`: the requirement "Gesture bitmap reuse (SHOULD)" is removed.
- `performance`: the requirement "Overview navigation target" and its "Exact frames are
  measured" scenario lose the wording about gesture bitmap reuse.

## Impact

- Code: `src/view/render/paint/gesture-bitmap.ts` and its two test files are deleted;
  `src/view/mount-view.ts`, `src/view/view-types.ts`, `src/view/index.ts`,
  `src/view/platform/render-stats.ts` and `src/react/node-editor-props.ts` change.
- Public API: `gestureBitmap`, `GestureBitmapOptions` and `scenePaints.reused` are gone
  (breaking, allowed before the first release).
- Demos and benchmarks: `demos/performance/` and `bench/perf-page/`.
- Docs: `docs/guides/view.md`, `docs/guides/react.md`, `docs/concepts/architecture.md`,
  `bench/README.md`, and a changelog entry.

Out of scope: other speed work on very large graphs (for example 50,000 nodes, where the
frames just before the overview level are slow), and making the overview benchmark fail the
build instead of being a labelled target.
