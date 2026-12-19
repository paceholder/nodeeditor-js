# Tasks

## 1. Remove the option from the view

- [ ] 1.1 Delete `src/view/render/paint/gesture-bitmap.ts`, `gesture-bitmap.test.ts` and `gesture-bitmap.browser.test.ts`; in `src/view/mount-view.ts` remove the bitmap's creation, its `invalidate`, `reuse`, `captured`, `viewportChanged` and `dispose` calls and the comments about it, so the scene layer always paints exactly. Verify: `npm run typecheck`, and `npm run test:browser` passes.
- [ ] 1.2 Remove `gestureBitmap` from the mount options in `src/view/view-types.ts` and the `GestureBitmapOptions` export from `src/view/index.ts`. Verify: `npx vitest run scripts/public-surface.test.ts` passes after its expected list is updated, and no `GestureBitmap` name remains in `src/` (`git grep -i gesturebitmap -- src`).
- [ ] 1.3 Make `scenePaints` in `src/view/platform/render-stats.ts` a plain count of painted scene frames and drop `sceneReused`; update `src/view/css-theme.browser.test.ts` and `src/view/hover.browser.test.ts`, which read `scenePaints.exact`. Verify: those two browser tests pass.

## 2. Remove the React prop

- [ ] 2.1 Remove `gestureBitmap` from the prop table in `src/react/node-editor-props.ts`. Verify: `npm run typecheck` and `npm test` pass (the React prop tests check that every mount option has an entry).

## 3. Demos and benchmarks

- [ ] 3.1 Gallery performance demo: remove the "Gesture bitmap" checkbox and `onBitmap` from `demos/performance/settings.ts`, the bitmap mount option and the "Try this" step that mentions it from `demos/performance/example.ts`, and show `scenePaints` as "Scene frames" in `demos/performance/stats-markup.ts`. Verify: the page loads in `npm run demo`, and `demos/gallery.browser.test.ts` passes.
- [ ] 3.2 Benchmark page: remove the checkbox, `?bitmap=1` and the remount on change from `bench/perf-page/main.ts` and `index.html`, and show `scenePaints` as one number in `stats-panel.ts` and `index.html`. Verify: `npm run demo:perf` loads F-LARGE and the statistics fill in; `npm run typecheck` passes.
- [ ] 3.3 In `bench/README.md`, drop the notes that the bitmap stays off during measurement and the checkbox paragraph, keeping the before and after table it introduces if still meaningful. Verify: `git grep -i "gesture bitmap" -- bench` finds nothing outside dated baseline files.

## 4. Docs and changelog

- [ ] 4.1 Remove the option from `docs/guides/view.md` (options table, the section explaining it, the `scenePaints` line), `docs/guides/react.md` (remount list) and `docs/concepts/architecture.md` (the paragraph and the module list entry). Verify: `npx vitest run scripts/docs-structure.test.ts scripts/readme.test.ts` passes and `git grep -i "gesture.\?bitmap" -- docs ':!docs/archive'` finds nothing.
- [ ] 4.2 Add a "Removed (breaking)" changelog entry: `gestureBitmap` and `GestureBitmapOptions` are gone, every scene frame is exact, and `scenePaints` is a number. Verify: entry present under Unreleased in `CHANGELOG.md`.

## 5. Final check

- [ ] 5.1 Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:browser` and `npm run build`; `git grep -i "gesture.\?bitmap"` finds only `openspec/changes`, `openspec/specs` history and dated benchmark baselines. Verify: all commands pass.

## Workflow follow-up

- Archive the change with `/opsx:archive` once it is merged, which removes the requirement from `openspec/specs/canvas-view/spec.md` and rewords the performance requirement.
- Update `openspec/backlog.md` when the change is proposed and when it is archived.
