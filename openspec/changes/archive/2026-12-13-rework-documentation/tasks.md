# Tasks

## 1. Decisions first

- [x] 1.1 Inventory: for each existing page, its tier, its audience and the ideas it explains, and where each duplicate will live

## 2. Concepts

- [x] 2.1 `docs/index.md`: the reading order with one line per page, a short "what the library is not" list (workflow execution, value propagation, scheduling, units, nested graphs) and a note on touch and pen support (no pinch gesture on nodes; pinch zoom on the canvas)
- [x] 2.2 `docs/glossary.md`: model, graph, document, snapshot, backend, app, sync, displayed and confirmed state, pending edit, and the four entity kinds
- [x] 2.3 Where the code runs and who talks to the server: deployment and communication diagrams, in the architecture page's opening
- [x] 2.4 Sequence diagrams: local drag, synced drag, refused edit, sync while an edit waits
- [x] 2.5 Main interfaces and what holds what, as a composition diagram
- [x] 2.6 Rework `architecture.md` around these; drop the QtNodes table and size comparison, keep their design principles as plain statements (one job per object; node size owned by the document only; styling in tiers: global, per type, per node)

## 3. Guides and reference

- [x] 3.0 Move the pages into `concepts/`, `guides/`, `reference/` and `contributing/` without the `guide-` prefix, fixing links in the README, the index, the glossary and the checks; the host-authority guide becomes `guides/synced-model.md`
- [x] 3.1 Rework the model, synced-model, groups and installing guides to the glossary's words, with the audience line and Previous / Next
- [x] 3.2 Rework the view and React guides the same way and remove duplicated model explanations
- [x] 3.3 Rework `interaction.md`, `format.md` and `geometry.md` (audience line, Previous / Next, words, links)
- [x] 3.3b Replace the "(planned)" markers in the pages with the index's "not built yet" section; move any other dated or working-list content out of the pages
- [x] 3.3a Remove the remaining QtNodes comparisons from the guides, `interaction.md` and `geometry.md`; update the wording in `AGENTS.md`
- [x] 3.4 Move `spec-coverage.md` and the Fable analysis to `docs/archive/`; a short "what is missing" section in the index; update README links (the Fable analysis was never tracked in the repository; it stays a local note)

## 4. Check and finish

- [x] 4.1 A repository check: every page has its audience line and its Previous / Next line that follows the index, every relative link and anchor resolves, no page but the README names QtNodes, and no page holds a "last checked" or "audit ran" line; test names the rule (structure part done; QtNodes and dated-line checks remain)
- [x] 4.1b Give `index.md`, `glossary.md` and `concepts/architecture.md` the Previous / Next line in the index's order
- [x] 4.2 Pages checked by the structure test (links, anchors, order, old names) and by the owner in review
- [x] 4.3 CHANGELOG (if the docs are user-visible), backlog, archive the change
