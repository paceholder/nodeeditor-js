# Tasks

- [x] 1.1 Add `labelWidth` to the node geometry contract and centre the band, at least as wide as the body, in the scene's painted bounds. Verify: core tests named for the rule that a title wider than its symbol stays in its group's frame.
- [x] 1.2 Size the image-symbol band from the title (estimate or the app's `labelWidth`) and declare `dependsOn: ["title"]`. Verify: core tests for a rename that widens and narrows the frame, an app's measured width, and a symbol without a band.
- [x] 2.1 Update the view guide, the geometry reference, the changelog and the icons and symbols demo. Verify: lint, typecheck, `npm test`, the browser suite and `openspec validate widen-symbol-title-band --strict` pass.
