# AGENTS.md

This file provides guidance to coding agents when working with code in this repository.

## Project status

Early bootstrap, spec-driven with OpenSpec. Requirements live in `openspec/specs/`
(one capability per directory); planned work lives in `openspec/changes/`. Settled
product decisions and code conventions are in the `context` of `openspec/config.yaml` —
read it before designing anything. `docs/index.md` gives the reading order,
`docs/concepts/architecture.md` explains the design and the pages in `docs/guides/` walk
through implemented code; update them when a change alters what they describe. `docs/archive/` holds the original AI-drafted baseline and research
notes: history only, not authoritative.

Requirements have plain-English titles and are written to stand alone: define every term in
the spec itself and never rely on `docs/archive` or another document the reader would have
to open. Tests name the rule they prove in words. The short letters-and-number requirement
codes of the archived requirements document are gone from the specs, code, tests, docs and
history; only `docs/archive/` still has them. Never add one: `scripts/requirement-codes.test.ts`
fails on a code in any tracked file outside `docs/archive/` or in the built package.
`docs/archive/` and the archived requirements
document are history, not a source to follow. Every MUST needs linked evidence (a test
that names the rule).

A very trivial change gets no OpenSpec change and no backlog row: a rename, a typo, a CI or
tooling tweak, or a small fix or adjustment in one place that adds no requirement and
contradicts none. Its test, docs and changelog entry are enough. When in doubt, ask.

A changelog entry goes under its group in `Unreleased` (Breaking, Added, Changed, Fixed) and
says in one or two sentences what changed for the user; a breaking entry also names the old
and new names or the one thing to change. Options, defaults, edge cases and how it works go in
the docs, and the entry links the section.

`openspec/backlog.md` is the ranked list of open changes and queued ideas. Update it whenever a
change is proposed, reprioritized, finished or archived.
Nothing in the backlog is numbered, neither the queued ideas (plain bullets) nor the rows of the
open-changes table (no number column): the position ranks them, and numbers make every reorder
a large diff. Refer to an item by its words, not by a number.

When a pull request is reported merged, clean up that feature at once: remove its worktree,
delete its local branch and its remote branch, and drop it from the backlog's open changes.
Check the pull request's state first and never say one is waiting without checking.

Delivery slices A–E proceed in order (Slice A: headless model, patches/history, commands
and policy, graph snapshot, geometry and spatial index, minimal Canvas2D view and basic
tools, performance baseline). Use `/opsx:apply <change>` to implement a change and
`/opsx:archive` when it is done. Don't silently change a requirement or settle a decision
that isn't recorded — ask.

Library files stay application-neutral: no product names or app-specific backend
details; examples use generic wording ("physical-system schematic", "image-symbol node").

The sibling directory `../nodeeditor` is the C++/Qt predecessor (QtNodes) and is useful
as a behavioral reference (model/view split, `AbstractGraphModel`, geometry/painter
abstractions, undo commands). Do not port its design wholesale: the spec explicitly
rejects role-based variant lookups (`NodeRole`/`QVariant`-style APIs), index-based port
addressing, and a model base class every app's model must inherit.

## Commands

```bash
npm install
npm run build        # tsup → dist/{core,view,react}/index.js + .d.ts (ESM only)
npm run typecheck    # whole project + core-only pass with no DOM lib + demos + bench, scripts and tool configs
npm test             # vitest, Node project (headless tests)
npm run test:browser # vitest browser mode in the installed Google Chrome (*.browser.test.ts)
npm run test:browser:firefox # the same tests in Playwright's Firefox (`npx playwright install firefox` once)
npm run demo         # Vite dev server for the demos in demos/ (demo:site: static build)
npm run demo:perf    # the performance stress page, bench/perf-page
npx vitest run src/core/index.test.ts   # single file
npx vitest run -t "pattern"             # by test name
npm run lint         # biome check
npm run format       # biome check --write
```

Node 20+ is the baseline for headless tests.

TypeScript is pinned to 6.x on purpose: TypeScript 7 (native compiler) has no JS
compiler API, which tsup's declaration build needs. Biome ignores `*.md` so it never
reformats the spec.

## Architecture

Single ESM package (no monorepo split required) with five entry points, layered
strictly downward:

| Entry                          | Source                 | May depend on                                 |
| ------------------------------ | ---------------------- | --------------------------------------------- |
| `@paceholder/nodeeditor-js`                | `src/core/index.ts`    | nothing browser- or React-specific            |
| `@paceholder/nodeeditor-js/view`           | `src/view/index.ts`    | core + DOM/Canvas (only after explicit mount) |
| `@paceholder/nodeeditor-js/view/advanced`  | `src/view/advanced.ts` | same as view                                  |
| `@paceholder/nodeeditor-js/react`          | `src/react`            | view + React (peer dependency)                |
| `@paceholder/nodeeditor-js/dataflow`       | `src/dataflow`         | core only (optional; no other entry imports it) |

`view` exports what app code needs to mount and customize an editor; `view/advanced`
exports the building blocks (frame scheduler, DOM input, tool router, layer painters,
fallbacks). `dataflow` gives the words input and output a meaning (port helpers, a policy,
a card, readers) from public core names only. Each public name has exactly one entry point,
and neither `view` nor `dataflow` re-exports core (checked by `src/view/entry-points.test.ts`).

Inside each entry the folders are layers, lowest first. A module imports from its own
layer or a lower one, never from above:

| Layer (rank)          | Path                                                            |
| --------------------- | --------------------------------------------------------------- |
| core/base (0)         | `src/core/base/`: result, ids                                   |
| core/data (1)         | `src/core/data/`: model, node-types, patch                      |
| core/edit (2)         | `src/core/edit/`: policy, capabilities, commands, history, adapter, events, intents |
| core/space, core/io (3) | `src/core/space/`: geometry, spatial-index, scene; `src/core/io/`: snapshot, fragment, `sync/` (the snapshot adapter) (siblings, never import each other) |
| core/facade (4)       | `src/core/graph-model.ts`, `src/core/synced-model.ts`, `src/core/index.ts` |
| view/platform (5)     | `src/view/platform/`: dom, frame scheduler, viewport, model binding, render stats |
| view/render (6)       | `src/view/render/`: primitives, theme, assets, registries, presets, decorations, paint |
| view/interact (7)     | `src/view/interact/`: selection, tools, input, commands, overlay |
| view/mount (8)        | `src/view/{view-types,view-editing,mount-view,index,advanced}.ts` |
| react (9)             | `src/react/`                                                    |
| dataflow (5)          | `src/dataflow/`: signature, ports, rule, policy, card, readers (reaches core only through `src/core/index.ts`; core, view and react never import it) |

`src/architecture.test.ts` holds this table and fails on a wrong-way import, a runtime
import cycle between files, view, react or dataflow reaching core other than through
`src/core/index.ts`, an import of dataflow from core, view or react, or a file that
matches no layer. Test-support files (fixtures,
harnesses) are listed there and may reach anywhere. A new folder must be added to the
table deliberately.

Layering rules that are release gates in the spec:

- **Core is headless**: no DOM types, browser globals,
  Canvas/Path2D, or React imports. `tsconfig.core.json` typechecks `src/core` and `src/dataflow` with
  `lib: ["ES2022"]` and no `@types`, so a DOM reference there fails `npm run typecheck`.
- **No side effects at import time**: view/react modules must be
  importable during SSR; browser setup happens on mount. `sideEffects: false`.
- **Model adapter owns state and history**: the local in-memory
  document is one adapter; an app with a backend plugs in its own. Views never keep a
  second authoritative graph — the scene is a derived projection plus indexes/caches.
- **Patches are the core primitive**: a command (intent) is planned into
  a patch (`+` add / `-` remove / `~` update with old and new values), submitted with an
  operation ID and base revision, and applied atomically by the adapter → `{ ok: true }`
  or `{ ok: false, rejection }`. Undo applies the inverse patch. Previews live in the
  pending layer and are never serialized. One completed gesture = one history entry.
- **Independent extension contracts**: node painter, port glyph,
  geometry, routing, path painter/picker, connection policy, and tools are separate
  registrations; changing one must not require touching another.
- **Stable identity**: entities are addressed by opaque stable IDs,
  never by array index, label, or position; deleted IDs are never reused.
- **Deterministic ordering**: no incidental `Map`/object iteration order in
  painting, selection tie-breaks, or serialization.

## Code conventions

- Files stay small (100–300 lines): one node type, tool, or painter per file.
- Narrow interfaces, exhaustive discriminated unions, no `any` in public APIs or hot paths.
- No metaprogramming and no class inheritance hierarchies — composition and registries.
- No module-level singletons; every instance owns its state and `dispose()`.
- Interaction tools are hand-rolled state machines: discriminated-union states plus a pure
  transition function, testable headlessly.
- Failures that callers can expect (policy rejection, invalid input) return Result objects;
  throw only for programmer misuse.
- Tests name the rule they prove in words in `describe`/`it` titles.
