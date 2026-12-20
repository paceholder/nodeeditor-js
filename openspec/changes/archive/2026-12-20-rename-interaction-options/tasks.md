## 1. Rename

- [x] 1.1 Move the option out of `input` and rename the types, functions and file; verify `npm run typecheck`, which fails on any use of an old name
- [x] 1.2 Keep the old names from coming back; verify `scripts/public-surface.test.ts` (names removed from each entry) and `src/view/interaction-options.browser.test.ts` (the view has no method under an old name)
- [x] 1.3 Rename the list of painters on the interaction layer to `interactionPainters`, without `invalidate`; verify `src/view/interaction-options.browser.test.ts` (the view has no `interaction` member) and `src/view/view-handle.browser.test.ts`
- [x] 1.4 Rename the routers, the item state, the free snapping mode, the kinds of scene items and the creation rejection; verify `npm run typecheck` and `scripts/public-surface.test.ts`

## 2. Behaviour

- [x] 2.1 Verify `src/view/interaction-options.browser.test.ts`: the settings given at mount with the defaults of the others, and two views of one model with settings of their own
- [x] 2.2 The React prop updates the live view and describes the whole value; verify `src/react/node-editor-options.browser.test.ts` and `src/react/mount.browser.test.ts`

## 3. Documents

- [x] 3.1 Use the new names in the demos, guides, reference, specs and changelog, and record where a setting goes in `openspec/config.yaml`; verify that no current file has an old name apart from the changelog
