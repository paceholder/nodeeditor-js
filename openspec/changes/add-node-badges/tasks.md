# Tasks

## 1. Shared icons

- [x] 1.1 Move `drawPadlock` and `drawPin` to `src/view/render/primitives/icons.ts`; draw the group frame's icons and the connect preview's "unavailable" glyph with them, export both from `view/advanced` and raise its ceiling with the reason; verify `src/view/render/primitives/icons.test.ts` named for the one shared padlock, `src/view/entry-points.test.ts`, `scripts/public-surface.test.ts`, `npm run typecheck`

## 2. Blocked state

- [ ] 2.1 Add `isBlocked` to `ViewState` and `blocked` to `NodePaintInput.state`; fill it from the move preview's `locked` list through the preview host, repainting the scene only when the set changes (D1); verify `preview-host.test.ts` named for the rule that the blocked set changes at gesture start and end only, and `move-preview.browser.test.ts` (pointer moves repaint only the interaction layer)

## 3. Badge row

- [ ] 3.1 Draw diagnostics and the padlock badge in one row from a pure layout (D2, D3) in the scene layer and the overview pass; verify `node-badges.test.ts` named for one row centred on the top-right corner with a constant on-screen size and for the contrasting icon colour, and `node-badges.browser.test.ts` for the padlock badge during a drag, its removal at the end, and a rotated node
- [ ] 3.2 Remove the dashed outline and padlock from the move preview painter and the test of its placement; verify `npm test` and `npm run test:browser`

## 4. Docs and gates

- [ ] 4.1 Update the view guide's painter section and the interaction table, and the changelog; verify by reading
- [ ] 4.2 Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:browser`, `npm run build`, `npm run demo:site`, `openspec validate add-node-badges --strict`
