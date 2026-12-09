# Tasks

## 1. Drag from the interior

- [x] 1.1 A press on a frame's empty interior selects, a drag moves the group; modifiers still marquee; verified by `group-tools.test.ts` and `groups.browser.test.ts`

## 2. Join by drop, leave with the modifier

- [x] 2.1 A free node dropped on a frame joins; a member leaves only while the modifier is held, by the node's centre; live preview of leaving on key press and release; verified by `group-tools.test.ts` and `groups.browser.test.ts`

## 3. Pin

- [x] 3.1 `pinned` in the document and snapshot, command `setGroupPinned`; verified by core group tests
- [x] 3.2 Pin icon, toggle, panning and no movement by drag or keyboard; verified by view group tests

## 4. Docs

- [x] 4.1 Guide, interaction notes, changelog and demo help
