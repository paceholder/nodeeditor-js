# Tasks

## 1. Frame geometry and painter

- [x] 1.1 Frame grows the members by the padding on every side; title strip, lock and pin boxes centred on the top edge; painted bounds include the strip's outer half. Verified by `src/core/space/geometry/group-frame.test.ts` and `src/core/space/scene/group-frames.test.ts`.
- [x] 1.2 The default painter draws the title and the icons on the border line in gaps of the border, in every state, in a legend pass above the connections with a halo. Verified by the title-on-the-border test in `src/view/render/paint/group-layer.test.ts` and the title editor's position in `src/view/groups.browser.test.ts`.

## 2. Routing

- [x] 2.1 The escape segment from a port inside its body runs to the body's edge before the clearance. Verified by `src/core/space/routing/orthogonal-router.test.ts`; existing routing tests unchanged.
- [x] 2.2 The route end's `frame` field, filled from `exitFrame` by the scene, the move preview and the connect preview, and read only by the orthogonal router. Verified by `src/core/space/scene/exit-frame.test.ts` and `src/core/space/scene/group-exit-routes.test.ts`.
- [x] 2.4 Frames hold the wires between their members (scene order: inner wires, frames, leaving wires; the same in the move preview); routing without the frame when it cannot be cleared. Verified by `src/core/space/scene/group-exit-routes.test.ts` and `src/core/space/routing/orthogonal-around.test.ts`.
- [x] 2.3 Frames before routes; rerouting of wires that cross a changed frame and of a node that changes group. Verified by `src/core/space/scene/group-exit-routes.test.ts`.

## 3. Docs and demo

- [x] 3.1 Groups demo, view guide, changelog. Verified by `npm run lint`, `scripts/docs-structure.test.ts` and the gallery browser test.
- [x] 3.2 Archive this change and update `openspec/backlog.md`. Verified by `openspec validate --specs`.
