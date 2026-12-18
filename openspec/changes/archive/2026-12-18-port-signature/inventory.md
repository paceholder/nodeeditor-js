# Where the port direction is read today

An inventory of the places that name a port direction (taken from the earlier, role-based proposal on this
topic; the rows were not all checked again against the current code). Words like `direction: "undo" | "redo"` in `edit/commands`,
the marquee direction and the zoom direction are not port direction and stay. The last column names the
task in `tasks.md` that handles the row.

| File | What it does with direction | Task |
| --- | --- | --- |
| `src/core/data/model/records.ts` | `PortDirection` type; `PortRecord.direction` is required; the `ConnectionRecord` comment says order carries no meaning "when the connection is undirected" | 1.2 |
| `src/core/data/model/validate-records.ts` | Rejects a port whose direction is not one of the three words (`malformed-record`) | 1.2 |
| `src/core/data/patch/apply-ops.ts` | `direction` is an updatable port field | 1.2 |
| `src/core/data/node-types/definition.ts` | `PortSpec.direction` required; `defaultLimit(direction)` gives inputs 1, others unlimited | 1.2 |
| `src/core/edit/commands/create-node.ts` | `portRecord` copies direction and fills the limit by direction | 1.2 |
| `src/core/edit/commands/set-ports.ts` | `direction` is one of the diffed port keys; a direction change revalidates attached connections | 1.2 |
| `src/core/edit/policy/default-policy.ts` | Undirected meets undirected; output meets input and is turned round so `from` is the output; anything else is `direction-mismatch`; duplicates are ordered when directed and unordered when undirected; messages say `input "in" of Mixer` | 2.1 |
| `src/core/edit/policy/validator.ts` | Revalidates connections on a port whose type or direction changed; a stored connection not in the policy's orientation is refused as `direction-mismatch` | 2.1 |
| `src/core/edit/policy/verdict-key.ts`, `validated-policy.ts` | Comments only ("an undirected pair has one key in either order", "direction, capacity, types") | 2.1 |
| `src/core/edit/intents/delegated-types.ts` | `FragmentPortIntent.direction` in the create-fragment intent a backend receives | 1.2 |
| `src/core/io/fragment/plan-delegated.ts` | Copies direction into the intent | 1.2 |
| `src/core/io/snapshot/snapshot-types.ts`, `records.ts`, `parse-entries.ts`, `parse-fields.ts` | `PortSnapshot.direction` required; parse rejects other words ("direction must be input, output or undirected"); write copies it | 1.2 |
| `src/core/io/snapshot/diff.ts` | `direction` is a compared port field for `syncGraph` | 3.1 |
| `src/core/space/geometry/port-layout.ts` | `assignSides` puts inputs on the first side, outputs on the second, undirected ports alternate | 1.1, 1.3 |
| `src/core/space/geometry/presets/card-geometry.ts` | Sides come only from `assignSides`; per-port `placement` is ignored | 1.1, 1.3 |
| `src/core/space/geometry/presets/image-symbol-geometry.ts` | Unplaced ports are spread "along the sides implied by direction" | 1.1, 1.3 |
| `src/core/space/scene/scene-update.ts` | A change of `direction` rebuilds the node's geometry (`PORT_GEOMETRY_FIELDS`) | 1.1, 1.3 |
| `src/core/space/routing/escape.ts`, `orthogonal-router.ts` | Comments: "port direction is never read"; undirected end order | 1.1, 1.3 |
| `src/core/data/model/indexes.ts` | Comment on finding undirected connections from either side | 3.1 |
| `src/core/base/result.ts` | Rejection code `direction-mismatch` | 2.1 |
| `src/core/index.ts` | Exports `PortDirection`; the policy doc comment describes output-to-input and "inputs default to 1" | 2.1 |
| `src/view/interact/commands/rejection-events.ts` | `direction-mismatch` in the set of policy codes | 2.1 |
| Test support: `core/io/snapshot/test-kit.ts`, `io/sync/test-kit.ts`, `edit/commands/test-kit.ts`, `edit/intents/test-kit.ts`, `data/model/test-helpers.ts`, `test-support/host-store/convert.ts` | Fixtures with `direction` | 3.1 |
| About 40 test files under `src/` | Fixtures and rule names that say direction, input, output | 4.4 |
| `demos/` (15 files, about 40 mentions), `bench/fixtures/generate-fixture.ts` | Port specs with `direction`; `demos/04-ports-and-rules/rules.ts` explains `direction-mismatch` | 4.4 |
| `README.md` | The first example declares `direction: "input"` and `"output"` | 4.4 |
| `docs/glossary.md`, `format.md`, `geometry.md`, `guide-core-model.md`, `guide-host-authority.md`, `architecture.md` | Port has a direction (glossary, record table); format table and example list `direction`; "inputs left, outputs right"; the code table lists the duplicate rule "in either order for an undirected kind" | 1.1, 1.3 |
| `openspec/specs/ports`, `connection-policy`, `packaging` | Direction in the port requirement, the two default presets, the examples | 1.2 |
