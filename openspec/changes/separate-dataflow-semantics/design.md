# Design

## Context

The core describes a port with `direction: "input" | "output" | "undirected"`
(`src/core/data/model/records.ts`). The word is read in three unrelated places: the default
connection policy (which ports may meet and which end becomes `from`), the node type defaults
(how many connections a new port takes) and the geometry presets (which side a port sits on).
Each of these is a separate extension contract, yet all three depend on one dataflow word. The
snapshot format, the rejection codes, the demos and the docs repeat it.

The library never moves data. A general editor needs ports that are just attachment points
with a type key, a limit and a place on the node; a dataflow app needs a few extra rules on
top. This document lists where the dataflow meaning enters today, compares four ways to
separate it, recommends one and plans the migration.

## Goals / Non-Goals

**Goals:** a core whose records, policy, geometry and format carry no dataflow meaning; the
current dataflow behaviour available unchanged to apps that want it, in a few lines; the
boundary enforced by a repository check, not by care; extension contracts that stay
independent.

**Non-Goals:** computing or moving values; composite ports; connection end markers; a
compatibility layer for the old names (pre-release, no consumers).

## 1. Current coupling inventory

Mentions of port direction outside tests. Words like `direction: "undo" | "redo"` in
`edit/commands/plan.ts`, `types.ts` and `api.ts`, the marquee direction and the zoom direction
are not port direction and stay.

| File | What it does with direction | After the recommended option |
| --- | --- | --- |
| `src/core/data/model/records.ts` | `PortDirection` type; `PortRecord.direction` is required; the `ConnectionRecord` comment says order carries no meaning "when the connection is undirected" | `role?: string`; `PortDirection` removed; the comment says order carries no meaning unless the policy orients the connection |
| `src/core/data/model/validate-records.ts` | Rejects a port whose direction is not one of the three words (`malformed-record`) | Checks that `role`, when present, is a non-empty string of bounded length; checks the side form of `placement` |
| `src/core/data/patch/apply-ops.ts` | `direction` is an updatable port field | `role` replaces it |
| `src/core/data/node-types/definition.ts` | `PortSpec.direction` required; `defaultLimit(direction)` gives inputs 1, others unlimited | `PortSpec.role?`; `defaultLimit` removed; the default is `"unlimited"` |
| `src/core/edit/commands/create-node.ts` | `portRecord` copies direction and fills the limit by direction | Copies `role` when present; limit `spec.limit ?? "unlimited"` |
| `src/core/edit/commands/set-ports.ts` | `direction` is one of the diffed port keys; a direction change revalidates attached connections | `role` replaces it with the same revalidation |
| `src/core/edit/policy/default-policy.ts` | Undirected meets undirected; output meets input and is turned round so `from` is the output; anything else is `direction-mismatch`; duplicates are ordered when directed and unordered when undirected; messages say `input "in" of Mixer` | Generic checks plus optional role rules (`role-mismatch`); duplicates always in either order; messages put the role word in front only when the port has one |
| `src/core/edit/policy/validator.ts` | Revalidates connections on a port whose type or direction changed; a stored connection not in the policy's orientation is refused as `direction-mismatch` | Revalidates on a type or role change; the orientation refusal becomes `role-mismatch` |
| `src/core/edit/policy/verdict-key.ts`, `validated-policy.ts` | Comments only ("an undirected pair has one key in either order", "direction, capacity, types") | Comments reworded; the key is already order-free |
| `src/core/edit/intents/delegated-types.ts` | `FragmentPortIntent.direction` in the create-fragment intent a backend receives | `role?` |
| `src/core/io/fragment/plan-delegated.ts` | Copies direction into the intent | Copies `role` |
| `src/core/io/snapshot/snapshot-types.ts`, `records.ts`, `parse-entries.ts`, `parse-fields.ts` | `PortSnapshot.direction` required; parse rejects other words ("direction must be input, output or undirected"); write copies it | `role` optional; `direction` is an unknown key; format version 2 |
| `src/core/io/snapshot/diff.ts` | `direction` is a compared port field for `syncGraph` | `role` |
| `src/core/space/geometry/port-layout.ts` | `assignSides` puts inputs on the first side, outputs on the second, undirected ports alternate | Ports with a side placement go to that side; ports without a placement alternate in model order; the role is never read |
| `src/core/space/geometry/presets/card-geometry.ts` | Sides come only from `assignSides`; per-port `placement` is ignored | Honours side placements; points still ignored on cards (as today) |
| `src/core/space/geometry/presets/image-symbol-geometry.ts` | Unplaced ports are spread "along the sides implied by direction" | Point and side placements; unplaced ports alternate |
| `src/core/space/scene/scene-update.ts` | A change of `direction` rebuilds the node's geometry (`PORT_GEOMETRY_FIELDS`) | Only `placement` (and the port list) rebuilds geometry; a role change does not move anchors |
| `src/core/space/routing/escape.ts`, `orthogonal-router.ts` | Comments: "port direction is never read"; undirected end order | Already independent; comments reworded |
| `src/core/data/model/indexes.ts` | Comment on finding undirected connections from either side | Comment reworded |
| `src/core/base/result.ts` | Rejection code `direction-mismatch` | `role-mismatch` |
| `src/core/index.ts` | Exports `PortDirection`; the policy doc comment describes output-to-input and "inputs default to 1" | Exports role rule types; comment describes the generic rules |
| `src/view/interact/commands/rejection-events.ts` | `direction-mismatch` in the set of policy codes | `role-mismatch` |
| Test support: `core/io/snapshot/test-kit.ts`, `io/sync/test-kit.ts`, `edit/commands/test-kit.ts`, `edit/intents/test-kit.ts`, `data/model/test-helpers.ts`, `test-support/host-store/convert.ts` | Fixtures with `direction` | `role` or no role |
| About 40 test files under `src/` | Fixtures and rule names that say direction, input, output | Same rules, new words; directed rules move to the dataflow tests |
| `demos/` (15 files, about 40 mentions), `bench/fixtures/generate-fixture.ts` | Port specs with `direction`; `demos/04-ports-and-rules/rules.ts` explains `direction-mismatch` | Port helpers from the dataflow entry, or plain ports for the diagram demos |
| `README.md` | The first example declares `direction: "input"` and `"output"` | Uses `inputPort` and `outputPort`, or a plain port |
| `docs/glossary.md`, `format.md`, `geometry.md`, `guide-core-model.md`, `guide-host-authority.md`, `architecture.md` | Port has a direction (glossary, record table); format table and example list `direction`; "inputs left, outputs right"; the code table lists the duplicate rule "in either order for an undirected kind" | Role, side placement, generic duplicate rule, a dataflow section |
| `openspec/specs/ports`, `connection-policy`, `packaging` | Direction in the port requirement, the two default presets, the examples | This change's deltas |

Two observations from the inventory:

- The "one connection per input" rule is not in the policy. It comes from `defaultLimit` at
  node creation. A port loaded from a snapshot without `limit` is unlimited even if it is an
  input, so the policy spec ("allow one attachment per input") and the code differ today.
- The card geometry ignores `placement`, so on a card the side of a port follows its
  direction only. The ports spec calls "graphical side" an independent property; for cards
  that is not true today.

## 2. Options

### A. Rename the enum, move nothing else

```ts
export type PortDirection = "source" | "target" | "undirected";
export interface PortRecord { readonly direction: PortDirection; /* unchanged otherwise */ }
// default policy: source meets target, from = source; limits: target 1; geometry: source right
```

- Effort: a mechanical rename (about 100 places in `src`, demos, docs) and a format bump.
- Pros: cheapest; no new concepts; no new entry point.
- Cons: separates nothing. Limits, geometry and the policy still read the same enum, and
  "source/target" are still flow words. A wiring diagram still has to pick a direction.
- Free placement on any side: unchanged (default sides still follow the enum).
- Format: breaking (values change) with no gain in meaning.
- Public surface: unchanged.
- Extension independence: unchanged; geometry still depends on a policy concept.

### B. Open role key read by the policy; presets as exports

```ts
export interface PortRecord {
  readonly id: PortId;
  readonly node: NodeId;
  /** An open key a connection policy may read; the model never interprets it. */
  readonly role?: string;
  readonly typeKey: string;
  readonly limit: AttachmentLimit; // "unlimited" unless the spec gives one
  readonly label?: string;
  readonly placement?: PortPlacement;
}

export type PortPlacement =
  | { readonly x: number; readonly y: number; readonly normal?: Vec2 } // a point, as today
  | { readonly side: Side }; // shares that side evenly with the other ports there

export interface RoleRules {
  /** Pairs that may meet. A proposal drawn the other way round is turned round. */
  readonly pairs: readonly { readonly from: string; readonly to: string }[];
}
export interface DefaultPolicyOptions {
  readonly selfLoops?: boolean;
  readonly parallel?: boolean;
  /** Absent: roles are ignored. Present: ports without a role meet only each other. */
  readonly roles?: RoleRules;
}

// presets, exported from core in B alone:
const directed = createDefaultConnectionPolicy({
  roles: { pairs: [{ from: "output", to: "input" }] },
});
```

- Effort: moderate. Every place in the inventory changes once; the policy gains a small rule
  table and loses the ordered duplicate branch (see below).
- Pros: the model and format carry a meaningless key, as they do for `typeKey`; any app can
  invent roles (`"in"`/`"out"`, `"plug"`/`"socket"`, `"bus"`); geometry is free of it.
- Cons: role words are free text, so a typo is not caught by the type checker; the directed
  limit (one per input) is no longer a policy default and must come from the node type.
- Free placement: better than today; a side is a first-class placement, and nothing assigns
  sides by meaning.
- Format: breaking (version 2).
- Public surface: core loses `PortDirection` and gains `RoleRules` (net zero or one name).
- Extension independence: improved. Policy reads `role` and `typeKey`; geometry reads
  `placement`; painters and routers read neither. Changing a policy never moves an anchor.

The duplicate rule simplifies safely: when role rules orient a pair, the only stored
connection between two such ports is the oriented one (commit revalidation refuses the other
order), so checking "either order" gives the same answer as checking "this order".

### C. No direction or role in the record

```ts
export interface PortRecord { id; node; typeKey; limit; label?; placement? } // nothing else
const policy = createDirectedPolicy({
  roleOf: (port: PortRecord, graph: GraphReader) => "input" | "output" | undefined,
});
```

The policy keeps its own table, or derives the role from app data (node payload, node type).

- Effort: like B in core, more in every app (each must keep the table).
- Pros: the smallest record; the core has no word for it at all.
- Cons: the table lives outside the graph. It must follow `setPorts`, paste and duplicate
  (new port IDs), undo, and graphs synced from the backend. Files lose the information
  unless the app puts it in payloads. The verdict cache treats a verdict as current until a
  change touches the proposal's ports or nodes; a table change outside the graph would leave
  stale verdicts. Deriving the role from `typeKey` (`"signal:in"`) is a hack.
- Free placement: as B.
- Format: breaking; information moves into payloads.
- Public surface: smallest in core; the policy option grows.
- Extension independence: weaker. The policy depends on app data the model does not version.

### D. A separate optional entry point for the dataflow layer

```ts
// @paceholder/nodeeditor-js/dataflow
export interface DataflowPolicyOptions { readonly selfLoops?: boolean; readonly parallel?: boolean }
export function createDataflowPolicy(options?: DataflowPolicyOptions): ConnectionPolicy;
export interface DataflowPortOptions {
  readonly label?: string;
  readonly limit?: AttachmentLimit;
  readonly placement?: PortPlacement;
}
export function inputPort(typeKey: string, options?: DataflowPortOptions): PortSpec;  // role "input", limit 1, side "left"
export function outputPort(typeKey: string, options?: DataflowPortOptions): PortSpec; // role "output", unlimited, side "right"
```

D is not complete on its own: something in the core must still carry what the preset reads
(A's enum, B's role or C's table). Cost of a fifth entry point, against the rules in
`AGENTS.md` and the packaging spec:

- Each public name keeps exactly one entry point: the dataflow names exist only there. The
  check in `src/view/entry-points.test.ts` and `scripts/public-surface.test.ts` gains a fifth
  entry with its own ceiling (about five names, three values).
- Tree-shaking gives no byte saving: core is `sideEffects: false` and an unused preset is
  already dropped. The value is the boundary: a new layer `src/dataflow/` in
  `src/architecture.test.ts`, reaching core only through `src/core/index.ts`, and never
  imported by core, view or react. That check is what keeps dataflow words out of the core
  later.
- Packaging work: `package.json` exports, `tsup.config.ts`, the built-output, tree-shake,
  package-contents and install checks, bundle budgets, the packaging spec and `AGENTS.md`.
- No side effects at import time and no DOM: the entry is pure functions over core types.

### Combinations

| | Placement on any side | Format | Public surface | Contract independence | Effort |
| --- | --- | --- | --- | --- | --- |
| A | Defaults still by enum | Breaks, no gain | Same | Unchanged | Small |
| B | Side is a placement; no meaning-based sides | Breaks (v2) | Core about the same | Policy, geometry, limits separate | Medium |
| C | As B | Breaks; data moves to payloads | Smallest core | Policy depends on outside data | Medium, plus every app |
| B+D | As B | Breaks (v2) | Core about the same; new small entry | As B, and checked by the layer table | Medium plus packaging |
| A+D | Defaults by enum unless moved | Breaks | New small entry | Core still has the enum | Small plus packaging |
| C+D | As C | As C | As C plus entry | As C | Largest |

### Recommendation: B with D

Core gets an open `role` key, side placements, a generic default policy with optional role
rules, and the unlimited default; the dataflow entry point holds the output-to-input preset
and the port helpers. Reasons:

1. It is the only combination where the core carries no dataflow meaning and the dataflow
   behaviour stays one import away, which is what was asked.
2. Each contract reads only its own field: policy the role and type key, geometry the
   placement, limits the record. Today one word drives all three.
3. The layer check makes the separation permanent at almost no runtime cost.
4. The record keeps everything the policy reads, so verdicts, revalidation, sync diffs and
   files work as today.

What would change it:

- If a fifth entry point is not acceptable: B alone, with `createDataflowPolicy`,
  `inputPort` and `outputPort` exported from core under the same names.
- If most expected apps are dataflow editors and the change is judged not worth the churn:
  A, or nothing.
- If ports must stay free of any app key (for example a backend that cannot store one): C,
  accepting the table and staleness costs.

## 3. Rules that must stay true

- An app using the dataflow preset sees today's behaviour: output to input with equal type
  keys, the connection turned round so `from` is the output, one connection per input made
  with `inputPort`, many per output, self-loops and duplicates refused unless enabled, cycles
  through different nodes allowed, ports without a role joining only each other.
- Drawing order does not change the meaning or identity of a connection the policy does not
  orient; such connections are equivalent for duplicate detection in either order.
- One completed gesture is one history entry; a refused or cancelled gesture leaves the model
  unchanged and keeps the old connection on a failed reconnect.
- Deterministic ordering: side placements are spread in model port order; role rules are
  checked in the order given; no map iteration order decides anything.
- Stable IDs: a role or placement change keeps the port's ID and its attachments.
- The policy verdict flow is unchanged: `evaluate` stays synchronous; an async validator's
  verdicts are cached under the plan's order-free key; evaluation never calls the validator;
  commit revalidation reads only the cache; undo and redo are not refused for a missing
  verdict; every input route (gesture, command, paste, duplicate, `setPorts`) uses the same
  policy.
- The connect preview keeps its target states (unavailable, disabled, occupied, compatible,
  incompatible, pending) and shows the refusal reason in words.
- Neither role nor direction is ever taken from position, and position is never taken from
  role by the library's geometry.
- Routing never reads the role and gives the same route for either stored end order.
- `connection-rejected` events keep their shape; only one code is renamed.

## 4. Migration plan

Stages, each buildable and tested on its own (one commit each, tests with the code):

1. **Side placement (additive).** `PortPlacement` gains the side form; validation, snapshot
   parse and write, card and image-symbol geometry honour it. Nothing breaks yet; geometry
   tests name the side rule.
2. **Role replaces direction in core and view.** Record, validation, patches, `PortSpec`,
   commands, the default policy with role rules and `role-mismatch`, commit revalidation,
   delegated intents, snapshot format version 2, diff, scene updates, geometry defaults by
   model order, exports, the view's code list. Demos, bench fixtures and README move to
   `createDefaultConnectionPolicy({ roles: ... })` and explicit limits and sides, so
   `npm run typecheck` stays green. CHANGELOG entry. A retired-names check for
   `PortDirection` and `direction-mismatch` (with this change's folder added to the history
   exemptions).
3. **Dataflow entry point.** `src/dataflow/` with the preset and helpers, its layer row, the
   package export, build entry, public-surface ceiling and the entry-point checks. Its tests
   carry the old directed scenarios. Demos and README switch to it where they model flow;
   the diagram demos keep plain ports.
4. **Docs.** Glossary, `format.md`, `geometry.md`, the model and synced-model guides, a short
   dataflow section, `architecture.md` record table; `AGENTS.md` entry table.
5. **Archive** the change; backlog.

What breaks for an app:

- `direction` on port specs and records: use `inputPort`/`outputPort`, or `role`, or nothing.
- The default policy no longer joins output to input by direction: install
  `createDataflowPolicy()` as `connectionPolicy`.
- New ports without a limit are unlimited: `inputPort` sets 1, or pass `limit: 1`.
- Ports without a placement no longer go left or right by meaning: the helpers set a side,
  or pass `placement: { side: "left" }`.
- `direction-mismatch` is `role-mismatch`.
- Saved files of format version 1 do not load without a migration from the app (a few lines:
  rename `direction` to `role`, drop `"undirected"`, add sides if wanted).

CHANGELOG wording (draft):

> Changed (breaking): ports no longer have a direction. A port may carry an open `role` key
> that only a connection policy reads; the model and the geometry never interpret it.
> `PortDirection` is gone and the rejection code `direction-mismatch` is `role-mismatch`. The
> default connection policy joins ports with equal type keys in any order; pass `roles` to it,
> or use `createDataflowPolicy()` from the new entry `@paceholder/nodeeditor-js/dataflow`,
> for output-to-input rules. A new port without a limit is unlimited (`inputPort` sets 1). A
> placement may name a side (`{ side: "left" }`); ports without a placement are spread in model
> order, no longer by input or output. Snapshot format version 2: port entries have `role`
> instead of `direction`; version 1 files need a migration. No old names are kept.

Effect on `rework-documentation`:

- Its concept part is done (index, glossary, diagrams, architecture page) and describes ports
  with a direction in two places: the glossary's port entry and the record table in
  `architecture.md`. Stage 4 here edits those two lines.
- Should wait for the decision and stage 2: 3.1 (model, synced-model and installing guides,
  which show port specs), 3.3 (`format.md` and `geometry.md`, which document `direction` and
  "inputs left, outputs right") and 4.2 (reading the pages in order). Writing them now would
  mean writing them twice.
- Can go ahead: 1.1, 3.2 (view and React guides; their "facing direction" is the anchor
  normal, not port direction), 3.3a, 3.3b, 3.4 and 4.1.

## 5. Open questions for the owner

1. **The word.** `role` reads well but the composite-ports spec already uses "roles" for
   required and provided members (not built yet). Alternatives: `end`, `polarity`, `flow`.
   Keep `role` and rename the composite wording later, or pick another word now?
2. **The default policy.** Is the generic policy (roles ignored, any order) the default of
   `createGraphModel`, or must an app always choose one?
3. **A fifth entry point.** Is `@paceholder/nodeeditor-js/dataflow` acceptable, and is
   `dataflow` the right name, given that the entry only orients connections and moves no
   data (`directed` is the alternative)?
4. **`from` and `to` for connections the policy does not orient.** Keep the drawn order
   (stored, but without meaning; route constraints are stored in that walk order), or store a
   canonical order (for example by port ID), which would need route constraints reversed?
5. **Version 1 files.** Ship a migration in the dataflow entry, or leave it to apps
   (recommended: leave it, there are no consumers)?

## Risks / Trade-offs

- Free-text roles hide typos; mitigated by the helpers and by the policy refusing unknown
  roles with a message that names both.
- An app that writes `role: "input"` by hand gets an unlimited port; the helper and the guide
  say so.
- Churn across about 60 files and the demos; the type checker and the retired-names check
  find what is left.
