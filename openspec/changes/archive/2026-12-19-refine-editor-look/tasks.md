# Tasks

## 1. Look

- [x] 1.1 New tokens and dark defaults; registry, token list, theming reference. Verified by `scripts/theme-docs.test.ts` and a theme test of the defaults.
- [x] 1.2 Selection outline on the node's own border. Verified by a decorations test.
- [x] 1.3 Card header fill, divider, title weight, label colour, hover border, soft shadow, derived when unset; row padding in the card geometry. Verified by card painter and geometry tests.
- [x] 1.4 Ports in one colour, a solid disc when connected, a ring of the same outer radius when free; `connected` and `hovered` in the port paint input. Verified by a port layer test.
- [x] 1.8 Sizes that follow the zoom down to half size, `scaleWithZoom`, screen-sized icons. Verified by a size unit test and the overview and decoration browser tests.
- [x] 1.5 Label halo for image symbols. Verified by an image-symbol painter test.
- [x] 1.6 Minimap colours derived from the scheme. Verified by a minimap browser test.
- [x] 1.7 The demos' light scheme. Verified by the gallery browser test and screenshots.

## 2. Feedback

- [x] 2.1 Hovered port scaled 1.4 about its anchor with nothing around it, the crosshair cursor. Verified by port layer and browser tests.
- [x] 2.2 Port pointer target of 24 pixels. Verified by a picking test.
- [x] 2.3 Nearby ports checked while a wire is dragged, bounded and cached; fading and growth; the port under the pointer shows only its growth, and a red outline when it rejects (no icons, no accept ring, no loose-end point). Verified by connect tool tests and a counting test.
- [x] 2.4 Pending and choice answers in the callout's words. Verified by a verdict test and connect preview tests.
- [x] 2.5 The text-only callout and the red outline of a rejecting port. Verified by connect preview tests.
- [x] 2.6 The grab cue's fade reaches the port's edge and covers a selected wire's outline. Verified by grab cue tests.

## 3. Docs

- [x] 3.1 View guide, theming reference, changelog with breaking notes; backlog. Verified by `scripts/docs-structure.test.ts` and `npm run lint`.
