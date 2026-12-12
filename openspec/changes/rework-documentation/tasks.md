# Tasks

## 1. Decisions first

- [ ] 1.1 Inventory: for each existing page, its tier, its audience and the ideas it explains, and where each duplicate will live

## 2. Concepts

- [ ] 2.1 `docs/index.md`: the reading order with one line per page, a short "what the library is not" list (workflow execution, value propagation, scheduling, units, nested graphs) and a note on touch and pen support (no pinch gesture on nodes; pinch zoom on the canvas)
- [ ] 2.2 `docs/glossary.md`: model, graph, document, snapshot, backend, app, sync, displayed and confirmed state, pending edit, and the four entity kinds
- [ ] 2.3 Where the code runs and who talks to the server: deployment and communication diagrams, in the architecture page's opening
- [ ] 2.4 Sequence diagrams: local drag, synced drag, refused edit, sync while an edit waits
- [ ] 2.5 Main interfaces and what holds what, as a composition diagram
- [ ] 2.6 Rework `architecture.md` around these; drop the QtNodes table and size comparison, keep their design principles as plain statements (one job per object; node size owned by the document only; styling in tiers: global, per type, per node)

## 3. Guides and reference

- [ ] 3.1 Rework the model, synced-model, groups and installing guides to the glossary's words, with headers and links
- [ ] 3.2 Rework the view and React guides the same way and remove duplicated model explanations
- [ ] 3.3 Rework `interaction.md`, `format.md` and `geometry.md` (headers, words, links)
- [ ] 3.3b Replace the "(planned)" markers in the pages with the index's "not built yet" section; move any other dated or working-list content out of the pages
- [ ] 3.3a Remove the remaining QtNodes comparisons from the guides, `interaction.md` and `geometry.md`; update the wording in `AGENTS.md`
- [ ] 3.4 Move `spec-coverage.md` and the Fable analysis to `docs/archive/`; a short "what is missing" section in the index; update README links

## 4. Check and finish

- [ ] 4.1 A repository check: every page has its header lines, every relative link and anchor resolves, no page but the README names QtNodes, and no page holds a "last checked" or "audit ran" line; test names the rule
- [ ] 4.2 Read the pages in order once, fixing any undefined word
- [ ] 4.3 CHANGELOG (if the docs are user-visible), backlog, archive the change
