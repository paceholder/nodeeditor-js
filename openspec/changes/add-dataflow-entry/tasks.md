# Tasks

## 1. Entry point

- [x] 1.1 `src/dataflow/` with the signature reader `flowOf`, the port helpers `inputPort` and `outputPort`, the rule `compatible` and `policy`, `card`, and the readers `outputOf`, `inputOf`, `inputsOf`, `outputsOf`, in small files; verify `src/dataflow/*.test.ts` with tests named after the scenarios of the `dataflow` spec
- [x] 1.2 Package export `./dataflow`, the build entry in `tsup.config.ts`, and the source aliases for tests, demos and benchmarks; verify `npm run build` writes `dist/dataflow/index.js` and `.d.ts`, and `npm run typecheck`
- [x] 1.3 A layer row for `src/dataflow/` in `src/architecture.test.ts`: it reaches core only through `src/core/index.ts`, and core, view and react never import it; verify a test named "core, view and react never import the dataflow entry"
- [x] 1.4 The entry-point checks list the new entry: one import path per name (`src/view/entry-points.test.ts`), the export ceilings with their reason (`scripts/public-surface.test.ts`), the built output, the install check and the bundle-size report; verify `npm test`
- [x] 1.5 The old behaviours on a small model: inputs left and outputs right, a second wire into an input refused as `capacity-exhausted`, an output joins an input drawn from either end and two outputs are refused as `incompatible`, a port without a flow does not join a port with one; verify the tests in `src/dataflow/behaviours.test.ts` ("inputs sit left and outputs right on a card", "a second wire into an input is refused as capacity-exhausted", "an output joins an input from either end, and two outputs are refused as incompatible", "a port without a flow joins only another without")
- [x] 1.6 The built core entry holds no dataflow code; verify a test named after "Built core has no dataflow code"

## 2. Demos and docs

- [x] 2.1 The demos import the entry point instead of `demos/shared/dataflow-ports.ts`, which is deleted; `demos/04-ports-and-rules` is rebuilt on it and its backend validator treats both ends alike; verify `npm run typecheck` and the demo gallery browser test
- [x] 2.2 The README example uses the entry; verify `scripts/readme.test.ts`
- [x] 2.3 The five concept pages of `port-signature` move to `docs/concepts/`, true for the library as built, with Previous and Next lines and a place in `docs/index.md`; verify `scripts/docs-structure.test.ts`
- [x] 2.4 A dataflow guide `docs/guides/dataflow.md`, the glossary (dataflow layer, signature, flow), the entry points in `docs/concepts/architecture.md` and `AGENTS.md`, and an Unreleased changelog line; verify the docs checks in `npm test`

## 3. Audit fixes

- [x] 3.1 The dataflow guide says how image symbols place pins (their own placement, or `typePlacement` with `flowOf`) and that the intended style is a namespace import; no new library option; verify the docs checks in `npm test`
- [x] 3.2 Test titles of the old behaviours name the rules in words, not the old editor; verify `src/dataflow/behaviours.test.ts`

## 4. Finish

- [ ] 4.1 Backlog row updated, lint, typecheck, `npm test` and the Chrome browser suite exit with 0; archive after `port-signature`
