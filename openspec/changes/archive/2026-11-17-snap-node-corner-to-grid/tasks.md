# Tasks

## 1. Move math

- [x] 1.1 Change `dragOffset` and the move tool's anchor record so that the anchor's displayed top-left, read from the scene at the press, snaps to `gridStep` instead of the centre (D1, D2, D3), with the centre as fallback when the scene has no entry; verify `move-offset.test.ts` named for the rule of snapping the node's corner: the corner of a 60 by 40 node lands on the grid, a quarter-turn-rotated non-square node lands its displayed top-left on a grid point, a mirrored node likewise, others follow by the same offset, Alt and a missing grid step turn it off, and update the existing centre-snapping tests

## 2. Tool and view

- [x] 2.1 Wire it through `select-move-tool.ts` (drag and the group drag that shares the offset); verify `select-move-tool.test.ts` additions named for the rule of snapping the node's corner that three selected nodes keep their relative positions and one `moveNodes` command commits, and `npm run typecheck`
- [x] 2.2 Browser test in Chrome named for the rule of snapping the node's corner: drag a node of odd width in cells and assert that its displayed top-left lies on a grid point after release

## 3. Docs and gates

- [x] 3.1 Update `docs/interaction.md` next to `gridStep` (what snaps, the rotation case, that the far edges are off the grid unless the size is a multiple of the step, that nudging keeps alignment) and add a `CHANGELOG.md` line that moves now snap the corner instead of the centre
- [x] 3.2 Run `npm run typecheck`, `npm test`, `npm run test:browser`, `npm run lint`, `openspec validate snap-node-corner-to-grid --strict`
