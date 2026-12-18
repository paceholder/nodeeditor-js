# Tasks

## 0. Rename

- [x] 0.1 The port field `typeKey` is renamed `type` in the records, specs, patches, intents, snapshots, fixtures, demos, benchmarks and docs; verify typecheck, lint, `npm test` and the Chrome browser suite exit with 0 (the file format version is bumped once, with the other format changes, in task 3.1)

## 1. Ports

- [x] 1.1 Placement orientation: a stored placement carries `orientation` in degrees instead of `normal`; ports without a placement alternate left and right in model order; a `sideOf(port, index)` option on the card with fixed row pitch (the image-symbol preset already has `typePlacement`); verify geometry tests named "orientation set by the app", "rotated node", "default anchors come from model order", "sides chosen from signatures" and "stretching keeps spacing"
- [x] 1.1b Port snapping compares orientations in degrees: the option `minAngle` (default 45) replaces `directions`; the anchor carries its orientation; verify the snapping tests named "same way by default", "diagonal ports", "orientations are normalized" and "the set is changed", and the docs of the option in `docs/reference/interaction.md` and the snapping demo, and the Unreleased changelog entry of the snapping option
- [x] 1.2 `name` and `signature` replace `direction` in port records, specs, patch fields, `setPorts`, delegated intents, fragments and node types; `PortDirection` and `defaultLimit` go; limits default to unlimited; a node rejects a duplicate name and `findPort` finds a port by name; verify model and command tests named "a port without a limit is unlimited", "two ports of one node cannot share a name", "find a pin by name" and "a signature change does not move an anchor when no rule reads it"
- [x] 1.3 The scene rebuilds a node when a port's `signature` changes; verify a test named "a signature change re-places the port"
- [x] 1.4 A signature change re-checks the port's connections at commit with the connection policy (and its `compatible` option) like a type change, and the preview lists them; verify tests named "a signature change rechecks connections" and "a signature change keeps the backend's verdict". Narrowed by decision: a backend verdict is the backend's judgement, so it is not asked for again when a signature changes locally; the backend is the authority, as for a pushed snapshot. Done: the re-check, the preview, and a missing verdict no longer refuses an existing wire whose port changed type or signature (`revalidateKept`; before, the used-up verdict made such a change fail as pending). Not built: dropping cached verdicts before the commit check, or keying verdicts by signature

## 2. Connections

- [x] 2.1 Generic default policy with `compatible(first, second)`, the `incompatible` code (added to the rejection code list, `direction-mismatch` removed), no signature reading, no turning round; the view's code list follows; verify policy tests named after "Generic default policy" and "App compatibility function", and a connect-gesture test with a large signature
- [x] 2.3 The connection API drops `from` and `to` in names too: `ConnectionProposal`, `ConnectionPlan`, `connect(first, second)`, `reconnect` (which end moves), fragment connection intents, previews and the grab zone, and the backend validator's request (`ends`); the validator must answer the same for both orders; verify that no connection type or parameter of the API is named `from` or `to` (`npm run typecheck`, the connect, reconnect, paste and preview tests). Renaming the titles of existing tests is not required
- [x] 2.4 `setPorts` takes the whole port (an omitted `limit`, `name` or `signature` is reset), and the delegated and fragment port intents carry `name`, `signature` and `limit`; verify the docs say so and a test names it
- [x] 2.2 Connections store `ends` instead of `from` and `to` through records, patches, commands, routing, scene, view tools and copies; verify the existing connection tests renamed to the rule, and routing tests for the order of route constraints

## 3. Format

- [x] 3.1 Snapshot version 2: port entries with `signature` and `placement` (a point with an orientation), connection `ends`, limits on depth and size, rejected old keys, no migration shipped; verify serialization tests named after "Ports and connection ends in format version 2" and a round trip
- [x] 3.2 The clipboard format gets its own new version for `ends` and `signature`, and the placement fractions are checked between 0 and 1 on load and creation; verify the fragment and validation tests
- [x] 3.3 Retired-names check gains `PortDirection`, `direction-mismatch` and the old connection fields; verify `scripts/retired-names.test.ts`

## 4. Docs and demos

- [x] 4.1 Demos, bench fixtures and README move to signatures, explicit limits and placements; verify `npm run typecheck` and the demo gallery browser test
- [x] 4.2 Glossary (the port entry; the record table in `architecture.md` and the entry table in `AGENTS.md` follow), `format.md`, `geometry.md`, the model guides and `architecture.md`; verify the docs checks in `npm test`
- [x] 4.2b Move the five drafts in `docs/` of this change to `docs/concepts/` once the dataflow entry exists (the pages describe the library as it is), add the Previous and Next lines that `docs-structure.test.ts` requires, and link them from `docs/index.md` (layers, ports and connections, applying it, the rules of an app, design choices); verify the docs checks in `npm test`

- [x] 4.3 Update the settled decision in `openspec/config.yaml` and the scenarios of other specs that name input, output or a normal (card preset, port levelling and snapping, routing, duplicate); verify `openspec validate --specs --strict`
- [x] 4.4 Rebuild the demo `04-ports-and-rules` (its backend validator reads `proposal.to`, its rule joins undirected ports, its edits drop fields) and the snapping demo on signatures; keep the random calls of the benchmark fixture generator in the same order, so graphs stay comparable with the baseline; they are the check that the new terms are short and clear

## 5. Finish

- [x] 5.1 Changelog entry, backlog, archive; verify lint, typecheck, `npm test` and both browser suites exit with 0
